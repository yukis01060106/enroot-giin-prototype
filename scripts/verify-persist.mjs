/**
 * 業務データの永続化とアカウント削除の検証スクリプト。
 *
 * このアプリは長らく「profile以外はアプリを開くたびにseedDataで作り直す」
 * 設計だった。議員が入力した名刺・相談メモ・経費・ToDo・投稿下書きは
 * リロードした瞬間に消え、逆に削除したはずのサンプル（田中太郎さん）は
 * 何度でも復活する。実際に使った議員が最初の10分で必ず踏む壊れ方なので、
 * 「入力 → 再読み込み → 残っている」までをブラウザで通して確認する。
 *
 * 検査するのは3点：
 *   1. 5種類の業務データが再読み込み後も残る
 *   2. サンプルデータを消したら再読み込み後も復活しない
 *   3. アカウント削除の後は、サンプルも含めて何も無い状態から始まる
 *
 * 3が効くのは「初回のみseedする」設計にしたため。削除でストレージを空に
 * しただけだと『初回扱い』に戻ってサンプルが復活し、元のバグが再発する。
 *
 * 使い方:
 *   npm run build && npm run verify:persist
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

const STORAGE_KEY = "enroot-app-storage";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const candidates = urlPath.endsWith("/")
    ? [path.join(outDir, urlPath, "index.html")]
    : [path.join(outDir, urlPath), path.join(outDir, `${urlPath}.html`), path.join(outDir, urlPath, "index.html")];
  for (const file of candidates) {
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": mime[path.extname(file)] ?? "application/octet-stream" });
      res.end(body);
      return;
    } catch {
      // 次の候補へ
    }
  }
  res.writeHead(404).end("not found");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.log(`  ✗ ${msg}`);
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

console.log(`\n業務データの永続化とアカウント削除の検証 (${origin})\n`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 900 } });

/*
 * オンボーディングを飛ばして本編から始める。
 *
 * addInitScriptは再読み込みのたびに走るため、無条件に書くと保存した内容を
 * リロード直前に上書きしてしまい「保存されていない」と誤検出する。別キーの
 * 目印を立てて初回だけ書く（verify-profile.mjs と同じ手口）。
 *
 * ここでは onboardingComplete しか書かない。業務データも初回seed判定フラグも
 * 意図的に書かないことで、「まっさらな端末で初めて開いた」状態を再現する。
 */
await context.addInitScript(
  ({ storageKey }) => {
    if (window.localStorage.getItem("enroot-verify-seeded")) return;
    window.localStorage.setItem("enroot-verify-seeded", "1");
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        state: {
          onboardingComplete: true,
          hasOpenedHome: true,
          // ログインが要るようになったので、認証済みの状態から始める
          isAuthenticated: true,
          sessionStartedAt: new Date().toISOString(),
          privacyNoticeAcknowledged: true,
          profile: {
            displayName: "山田太郎",
            honorific: "先生",
            councilName: "大牟田市議会",
            termYears: 3,
            briefingTime: "07:30",
            briefingEnabled: true,
            notifyReminder: true,
            notifyTodoDue: true,
            notifyNekko: true,
            reminderDays: 30,
          },
        },
        version: 1,
      })
    );
  },
  { storageKey: STORAGE_KEY }
);

const page = await context.newPage();
page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));

/** localStorageに実際に書かれている業務データを読む。 */
const readStored = () =>
  page.evaluate((storageKey) => {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const s = JSON.parse(raw)?.state ?? {};
    const list = (v) => (Array.isArray(v) ? v : null);
    return {
      persons: list(s.persons),
      records: list(s.records),
      todos: list(s.todos),
      expenses: list(s.expenses),
      postDrafts: list(s.postDrafts),
      schedules: list(s.schedules),
      dataSeeded: s.dataSeeded,
      bytes: raw.length,
    };
  }, STORAGE_KEY);

// ===========================================================================
// 1. 初回起動：サンプルデータが入っていること
// ===========================================================================
console.log("1. 初回起動でサンプルデータが入る");
await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });
await page.getByText("田中太郎").first().waitFor({ timeout: 5000 }).catch(() => {
  fail("初回起動なのにサンプルの田中太郎さんが居ない");
});

{
  const stored = await readStored();
  if (!stored) {
    fail("localStorage に何も保存されていない");
  } else if (stored.persons === null) {
    fail("persons が永続化されていない（partialize の対象外のまま）");
  } else if (!stored.persons.some((p) => p.name === "田中太郎")) {
    fail("サンプルデータが localStorage に書き出されていない");
  } else {
    pass(`サンプルが localStorage に保存されている（persons ${stored.persons.length}件）`);
  }
}

// ===========================================================================
// 2. 5種類の業務データを追加 → 再読み込み後も残っている
// ===========================================================================
console.log("\n2. 入力した業務データが再読み込み後も残る");

const MARK = "永続化テスト";

// --- 名刺 -----------------------------------------------------------------
await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "または手動で追加" }).click();
await page.getByPlaceholder("名前 *").fill(`${MARK}の名刺`);
await page.getByRole("button", { name: "保存", exact: true }).click();
// 保存後は人物詳細（/contacts?id=...）へ自前でrouter.pushする。この遷移が
// 走り切る前に次のページへgotoすると ERR_ABORTED になるので待ってから進む。
await page.waitForURL((url) => url.searchParams.has("id"), { timeout: 5000 }).catch(() => {
  fail("名刺を保存しても人物詳細へ遷移しない");
});

// --- ToDo -----------------------------------------------------------------
await page.goto(`${origin}/todo/`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "やることを追加する" }).click();
await page.getByPlaceholder("タイトル").fill(`${MARK}のToDo`);
await page.getByRole("button", { name: "保存", exact: true }).click();

// --- 経費 -----------------------------------------------------------------
await page.goto(`${origin}/expense/`, { waitUntil: "networkidle" });
await page.getByLabel("手入力で経費を追加").click();
await page.getByPlaceholder("0").fill("4321");
await page.getByRole("button", { name: "保存", exact: true }).click();

// --- 記録（相談メモ） -----------------------------------------------------
await page.goto(`${origin}/record/`, { waitUntil: "networkidle" });
await page.getByPlaceholder("今日あったことを書いてください").fill(`${MARK}の相談メモ`);
// 住民情報のAI処理に対する同意チェックを入れないと「次へ」が押せない
await page.getByRole("checkbox").check();
await page.getByRole("button", { name: "次へ" }).click();
await page.getByRole("button", { name: "この内容で保存する" }).click();
// 保存後はホームへrouter.pushする。遷移中に次のgotoを重ねないよう待つ。
await page.waitForURL((url) => url.pathname.replace(/\/+$/, "") === "", { timeout: 5000 }).catch(() => {
  fail("記録を保存してもホームへ戻らない");
});

// --- 投稿下書き -----------------------------------------------------------
await page.goto(`${origin}/posting/create/`, { waitUntil: "networkidle" });
await page.getByText("美咲と話しながら作る").first().click();
await page.getByRole("button", { name: "次へ" }).click();
await page.getByPlaceholder("例）〇〇小学校での懇談会").fill(`${MARK}の下書き`);
await page.getByRole("button", { name: "次へ" }).click();
// 生成は1.2秒のダミー待ちを挟む。最終ステップのボタンは「完了」に変わる
await page.getByRole("button", { name: "完了" }).click({ timeout: 10000 });
await page.waitForURL((url) => url.pathname.includes("/posting/edit"), { timeout: 8000 }).catch(() => {
  fail("下書きを作成しても編集画面へ進まない");
});

// --- 再読み込み -----------------------------------------------------------
await page.goto(`${origin}/`, { waitUntil: "networkidle" });
await page.reload({ waitUntil: "networkidle" });

{
  const stored = await readStored();
  const checks = [
    ["名刺", stored?.persons, (v) => v.name?.includes(MARK)],
    ["ToDo", stored?.todos, (v) => v.title?.includes(MARK)],
    ["経費", stored?.expenses, (v) => v.amount === 4321],
    ["相談メモ", stored?.records, (v) => v.content?.includes(MARK)],
    ["投稿下書き", stored?.postDrafts, (v) => (v.content ?? "").includes(MARK) || (v.sourceSummary ?? "").includes(MARK)],
  ];
  for (const [label, list, match] of checks) {
    if (list === null || list === undefined) fail(`${label}が永続化されていない（キーごと保存対象外）`);
    else if (!list.some(match)) fail(`${label}が再読み込みで消えている`);
    else pass(`${label}が再読み込み後も残っている`);
  }
  if (stored) console.log(`    ストア全体 ${(stored.bytes / 1024).toFixed(0)}KB`);
}

// 画面上にも出ているか（ストアには在るのに描画されない、を防ぐ）
await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });
await page
  .getByText(`${MARK}の名刺`)
  .first()
  .waitFor({ timeout: 5000 })
  .then(() => pass("追加した名刺が再読み込み後の画面にも出ている"))
  .catch(() => fail("追加した名刺がストアには在るのに画面に出ていない"));

// ===========================================================================
// 3. サンプルを削除 → 再読み込みしても復活しない
// ===========================================================================
console.log("\n3. 削除したサンプルが復活しない");

await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });
await page.getByText("田中太郎").first().click();
await page.getByRole("button", { name: "編集" }).first().click();
await page.getByRole("button", { name: "削除", exact: true }).click();
await page.waitForTimeout(500);

await page.reload({ waitUntil: "networkidle" });
{
  const stored = await readStored();
  if (stored?.persons?.some((p) => p.name === "田中太郎")) {
    fail("削除したサンプル（田中太郎さん）が再読み込みで復活している");
  } else {
    pass("削除したサンプルは復活しない");
  }
}

// ===========================================================================
// 4. アカウント削除 → 何も無い状態から始まる
// ===========================================================================
console.log("\n4. アカウント削除の後は空から始まる");

await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "アカウントを削除する" }).click();

// 一段目：説明を読んで「削除に進む」
await page.getByRole("button", { name: "削除に進む" }).click({ timeout: 5000 }).catch(() => {
  fail("アカウント削除が二段確認になっていない（一段目の「削除に進む」が無い）");
});

// 二段目：確認テキストを入力しないと実行できない
const confirmButton = page.getByRole("button", { name: "完全に削除する" });
await confirmButton.waitFor({ timeout: 5000 }).catch(() => {
  fail("二段目の確認ダイアログが出ない");
});
if (await confirmButton.isVisible().catch(() => false)) {
  if (await confirmButton.isEnabled()) {
    fail("確認テキストを入力していないのに削除ボタンが押せる");
  } else {
    pass("確認テキストを入力するまで削除できない");
  }
  await page.getByPlaceholder("削除").fill("削除");
  await confirmButton.click();
}

await page.waitForTimeout(800);
await page.goto(`${origin}/`, { waitUntil: "networkidle" });
await page.reload({ waitUntil: "networkidle" });

{
  const stored = await readStored();
  if (!stored) {
    fail("アカウント削除後にストレージのキーごと消えている（次回起動でサンプルが復活する状態）");
  } else {
    const leftovers = [
      ["名刺", stored.persons],
      ["相談メモ", stored.records],
      ["ToDo", stored.todos],
      ["経費", stored.expenses],
      ["投稿下書き", stored.postDrafts],
      ["予定", stored.schedules],
    ].filter(([, list]) => (list?.length ?? 0) > 0);

    if (leftovers.length > 0) {
      fail(`アカウント削除後もデータが残っている: ${leftovers.map(([l, v]) => `${l}${v.length}件`).join(" / ")}`);
    } else {
      pass("アカウント削除後はすべて空");
    }
    if (stored.dataSeeded !== true) {
      fail("削除後に初回seed判定フラグが立っておらず、次回起動でサンプルが復活する");
    } else {
      pass("削除後もサンプルは再投入されない");
    }
  }
}

// ===========================================================================
// 5. v0（業務データを永続化していなかった頃）の保存データからの移行
// ===========================================================================
console.log("\n5. 旧バージョンの保存データからの移行");

/*
 * 既存ユーザーの端末には、業務データを持たない代わりに投票日・公示日だけを
 * specialSchedules へ退避した保存データが残っている。schedules を永続化する
 * ようになった今、この退避分を取りこぼすと議員が登録した投票日が消え、
 * SNS投稿ブロック（公職選挙法対応）が効かなくなる。
 */
const legacyContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
const today = new Date();
const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const todayNoon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0).toISOString();

await legacyContext.addInitScript(
  ({ storageKey, electionAt }) => {
    if (window.localStorage.getItem("enroot-verify-seeded")) return;
    window.localStorage.setItem("enroot-verify-seeded", "1");
    // version を付けない＝v0。migrate が走る経路を通す
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        state: {
          onboardingComplete: true,
          hasOpenedHome: true,
          // ログインが要るようになったので、認証済みの状態から始める
          isAuthenticated: true,
          sessionStartedAt: new Date().toISOString(),
          privacyNoticeAcknowledged: true,
          profile: {
            displayName: "山田太郎",
            honorific: "先生",
            councilName: "大牟田市議会",
            termYears: 3,
            briefingTime: "07:30",
            briefingEnabled: true,
            notifyReminder: true,
            notifyTodoDue: true,
            notifyNekko: true,
            reminderDays: 30,
          },
          specialSchedules: [
            { id: "legacy_election", title: "市議会議員選挙 投票日", startAt: electionAt, scheduleType: "election_day" },
          ],
        },
      })
    );
  },
  { storageKey: STORAGE_KEY, electionAt: todayNoon }
);

const legacyPage = await legacyContext.newPage();
legacyPage.on("pageerror", (err) => fail(`移行時に画面でエラーが出ている: ${err.message}`));
await legacyPage.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });
await legacyPage.waitForTimeout(500);

{
  const migrated = await legacyPage.evaluate((storageKey) => {
    const s = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}")?.state ?? {};
    return {
      schedules: s.schedules ?? [],
      specialSchedules: s.specialSchedules ?? [],
      persons: s.persons ?? [],
      dataSeeded: s.dataSeeded,
    };
  }, STORAGE_KEY);

  if (!migrated.schedules.some((s) => s.id === "legacy_election")) {
    fail("旧データの投票日が schedules へ引き継がれていない");
  } else {
    pass("旧データの投票日が schedules へ引き継がれた");
  }
  if (migrated.specialSchedules.length > 0) {
    fail("引き継ぎ後も specialSchedules が残っている（二重管理のまま）");
  } else {
    pass("引き継ぎ後は specialSchedules が空になっている");
  }
  if (migrated.persons.length === 0 || migrated.dataSeeded !== true) {
    fail("旧データからの移行時にサンプルデータが投入されていない");
  } else {
    pass("旧データからの移行でもサンプルが一度だけ投入される");
  }
}

// 引き継いだ投票日で、実際にSNS投稿がブロックされること
await legacyPage.goto(`${origin}/posting/edit/`, { waitUntil: "networkidle" });
await legacyPage
  .getByText("投票日", { exact: false })
  .first()
  .waitFor({ timeout: 5000 })
  .then(() => pass(`引き継いだ投票日（${todayStr}）でSNS投稿がブロックされている`))
  .catch(() => fail("引き継いだ投票日なのにSNS投稿がブロックされていない"));

await legacyContext.close();

// ===========================================================================
// 6. 会話履歴を永続化しても、翌日には美咲が挨拶と確認をやり直す
// ===========================================================================
console.log("\n6. 日付が変わればAI秘書が挨拶をやり直す");

/*
 * secretaryMessages も永続化対象にしたため、「会話が1件でもあれば挨拶しない」
 * ままだと朝の挨拶も期限切れToDoの確認も初回起動の一度きりになり、翌日以降は
 * 前日の会話が残ったまま美咲が何も言わなくなる。前日の会話を仕込んで、
 * その日の分としてやり直すことを確かめる。
 */
const staleContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
const yesterday = new Date(today.getTime() - 86400000).toISOString();

await staleContext.addInitScript(
  ({ storageKey, staleAt }) => {
    if (window.localStorage.getItem("enroot-verify-seeded")) return;
    window.localStorage.setItem("enroot-verify-seeded", "1");
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        state: {
          onboardingComplete: true,
          hasOpenedHome: true,
          // ログインが要るようになったので、認証済みの状態から始める
          isAuthenticated: true,
          sessionStartedAt: new Date().toISOString(),
          privacyNoticeAcknowledged: true,
          dataSeeded: true,
          persons: [],
          records: [],
          schedules: [],
          todos: [],
          expenses: [],
          postDrafts: [],
          secretaryMessages: [{ role: "assistant", content: "昨日のご挨拶です", createdAt: staleAt }],
          // 先週ぶんの発信カウント。週が変わっているので0に戻るはず
          weeklyFacebookCount: 7,
          weeklyLineCount: 5,
          weeklyCountsWeekStart: "2020-01-06",
          profile: {
            displayName: "山田太郎",
            honorific: "先生",
            councilName: "大牟田市議会",
            termYears: 3,
            briefingTime: "07:30",
            briefingEnabled: true,
            notifyReminder: true,
            notifyTodoDue: true,
            notifyNekko: true,
            reminderDays: 30,
          },
        },
        version: 1,
      })
    );
  },
  { storageKey: STORAGE_KEY, staleAt: yesterday }
);

const stalePage = await staleContext.newPage();
stalePage.on("pageerror", (err) => fail(`秘書画面でエラーが出ている: ${err.message}`));
await stalePage.goto(`${origin}/secretary/`, { waitUntil: "networkidle" });
await stalePage.waitForTimeout(800);

{
  const stale = await stalePage.evaluate((storageKey) => {
    const s = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}")?.state ?? {};
    const msgs = s.secretaryMessages ?? [];
    return {
      count: msgs.length,
      keptYesterday: msgs.some((m) => m.content === "昨日のご挨拶です"),
      facebook: s.weeklyFacebookCount,
      line: s.weeklyLineCount,
      weekStart: s.weeklyCountsWeekStart,
    };
  }, STORAGE_KEY);

  if (stale.count < 2) fail("日付が変わったのに美咲がその日の挨拶をしない");
  else pass("日付が変わるとその日の挨拶をやり直す");

  if (!stale.keptYesterday) fail("その日の挨拶で前日までの会話履歴が消えている");
  else pass("前日までの会話履歴は残っている");

  // 「今週のSNS発信」が先週の数字を持ち越していないこと
  if (stale.facebook !== 0 || stale.line !== 0) {
    fail(`週が変わったのに発信カウントが持ち越されている（FB${stale.facebook} / LINE${stale.line}）`);
  } else if (stale.weekStart === "2020-01-06") {
    fail("発信カウントの集計対象週が更新されていない");
  } else {
    pass("週が変わると「今週のSNS発信」が0に戻る");
  }
}

await staleContext.close();

// ===========================================================================
// 7. v1 → v2 移行で全データに userId が付き、既存データは消えない
// ===========================================================================
console.log("\n7. v1→v2 移行で userId が付与される");

/*
 * Supabase の RLS は「行の user_id とログイン中のユーザーが一致するか」で
 * 判定するため、全モデルに userId が必要になった。既存ユーザーの保存データは
 * userId を持たないので、移行時に付ける。
 *
 * ここで確かめたいのは2点。
 *   ・移行で既存データが1件も消えない（前バッチで潰した「業務データが消える」
 *     の再発を防ぐ。移行処理は一度きりしか走らないので取り返しがつかない）
 *   ・移行後に作った行も、移行した行と同じ userId を持つ
 *
 * weeklyCountsWeekStart を古い週にしておくのは、ハイドレーション直後に
 * rollWeeklyCounts() の set() を走らせて、移行結果を localStorage へ
 * 書き戻させるため（persist は state が変わったときにだけ保存する）。
 */
const legacyIdContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
const someTime = new Date(today.getTime() - 3 * 86400000).toISOString();

await legacyIdContext.addInitScript(
  ({ storageKey, at }) => {
    if (window.localStorage.getItem("enroot-verify-seeded")) return;
    window.localStorage.setItem("enroot-verify-seeded", "1");
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        state: {
          onboardingComplete: true,
          hasOpenedHome: true,
          isAuthenticated: true,
          authEmail: "giin@example.com",
          sessionStartedAt: new Date().toISOString(),
          privacyNoticeAcknowledged: true,
          dataSeeded: true,
          // v1 の保存データ。userId はどの行にも無い
          persons: [{ id: "old_p", name: "移行前の名刺", tags: [], createdAt: at }],
          records: [
            {
              id: "old_r",
              content: "移行前の相談メモ",
              categories: ["consultation"],
              tags: [],
              consultationStatus: "none",
              createdAt: at,
            },
          ],
          schedules: [{ id: "old_s", title: "移行前の予定", startAt: at }],
          todos: [{ id: "old_t", title: "移行前のToDo", isCompleted: false, priority: "medium" }],
          expenses: [{ id: "old_e", category: "交通費", amount: 999, date: at }],
          postDrafts: [{ id: "old_d", content: "移行前の下書き", createdAt: at }],
          benchmarkAccounts: [{ id: "old_b", name: "移行前の参考アカウント", platform: "X" }],
          gikaiTemplates: [
            { id: "old_g", templateType: "tsukoku_sho", templateName: "移行前の雛形", body: "本文", createdAt: at },
          ],
          residents: [
            {
              id: "old_res",
              name: "移行前の町民",
              supportLevel: "neutral",
              visits: [{ id: "old_v", visitedAt: at, met: true }],
              createdAt: at,
            },
          ],
          secretaryMessages: [{ role: "assistant", content: "移行前の会話", createdAt: at }],
          // v0 由来の退避先も移行対象（dataSeeded:true なので schedules へは合流しない）
          specialSchedules: [
            { id: "old_special", title: "移行前の投票日", startAt: at, scheduleType: "election_day" },
          ],
          weeklyFacebookCount: 0,
          weeklyLineCount: 0,
          weeklyCountsWeekStart: "2020-01-06",
          profile: {
            displayName: "山田太郎",
            honorific: "先生",
            councilName: "大牟田市議会",
            termYears: 3,
            briefingTime: "07:30",
            briefingEnabled: true,
            notifyReminder: true,
            notifyTodoDue: true,
            notifyNekko: true,
            reminderDays: 30,
          },
        },
        version: 1,
      })
    );
  },
  { storageKey: STORAGE_KEY, at: someTime }
);

const legacyIdPage = await legacyIdContext.newPage();
legacyIdPage.on("pageerror", (err) => fail(`userId 移行時に画面でエラーが出ている: ${err.message}`));

// 移行後に作った行にも userId が付くことを見るため、ToDoを1件足す
await legacyIdPage.goto(`${origin}/todo/`, { waitUntil: "networkidle" });
await legacyIdPage.getByRole("button", { name: "やることを追加する" }).click();
await legacyIdPage.getByPlaceholder("タイトル").fill("移行後のToDo");
await legacyIdPage.getByRole("button", { name: "保存", exact: true }).click();
await legacyIdPage.waitForTimeout(500);

{
  const migrated = await legacyIdPage.evaluate((storageKey) => {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}");
    const s = parsed?.state ?? {};
    const keys = [
      "persons",
      "records",
      "schedules",
      "todos",
      "expenses",
      "postDrafts",
      "benchmarkAccounts",
      "gikaiTemplates",
      "residents",
      "secretaryMessages",
      "specialSchedules",
    ];
    const missing = [];
    const counts = {};
    for (const key of keys) {
      const list = Array.isArray(s[key]) ? s[key] : [];
      counts[key] = list.length;
      for (const row of list) {
        if (!row?.userId) missing.push(`${key}[${row?.id ?? row?.content ?? "?"}]`);
      }
    }
    const visits = (s.residents ?? []).flatMap((r) => r.visits ?? []);
    for (const v of visits) {
      if (!v?.userId) missing.push(`residents.visits[${v?.id ?? "?"}]`);
    }
    return {
      version: parsed?.version,
      currentUserId: s.currentUserId,
      missing,
      counts,
      keptNames: {
        person: (s.persons ?? []).some((p) => p.name === "移行前の名刺"),
        record: (s.records ?? []).some((r) => r.content === "移行前の相談メモ"),
        resident: (s.residents ?? []).some((r) => r.name === "移行前の町民"),
        visit: visits.some((v) => v.id === "old_v"),
        special: (s.specialSchedules ?? []).some((x) => x.id === "old_special"),
      },
      newTodo: (s.todos ?? []).find((t) => t.title === "移行後のToDo") ?? null,
    };
  }, STORAGE_KEY);

  // 最新は v3（v3 で自動ログアウトの設定値と最終操作時刻を落としている）
  if (migrated.version !== 3) {
    fail(`persist のバージョンが 3 に上がっていない（現在 ${migrated.version}）`);
  } else {
    pass("persist のバージョンが 3 に上がった");
  }

  if (typeof migrated.currentUserId !== "string" || migrated.currentUserId.length === 0) {
    fail("currentUserId が発行・永続化されていない");
  } else {
    pass(`currentUserId が永続化されている（${migrated.currentUserId}）`);
  }

  if (migrated.missing.length > 0) {
    fail(`userId が付いていない行がある: ${migrated.missing.slice(0, 6).join(", ")}（計${migrated.missing.length}件）`);
  } else {
    pass("移行後、全モデルの全行に userId が付いている");
  }

  const lost = Object.entries(migrated.keptNames)
    .filter(([, kept]) => !kept)
    .map(([label]) => label);
  if (lost.length > 0) {
    fail(`移行で既存データが消えている: ${lost.join(", ")}`);
  } else {
    pass("移行で既存データが1件も消えていない");
  }

  if (!migrated.newTodo) {
    fail("移行後に追加したToDoが保存されていない");
  } else if (!migrated.newTodo.userId) {
    fail("移行後に追加したToDoに userId が付いていない");
  } else if (migrated.newTodo.userId !== migrated.currentUserId) {
    fail(
      `移行後に追加したToDoの userId が currentUserId と違う（${migrated.newTodo.userId} ≠ ${migrated.currentUserId}）`
    );
  } else {
    pass("移行後に作った行も同じ userId を持つ");
  }
}

await legacyIdContext.close();

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\n永続化・アカウント削除の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n業務データの永続化とアカウント削除はすべて期待どおり\n");
