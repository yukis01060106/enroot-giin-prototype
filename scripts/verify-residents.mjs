/**
 * 町民管理（戸別訪問）の検証。
 *
 * 一覧・検索・支持見込みでの絞り込み・地図のピン・訪問記録・座標の置き直し・
 * 永続化までを通しで見る。
 *
 * 外部通信は2つあり、どちらもテストでは差し替える。
 *   - 地図タイル（tile.openstreetmap.org）: 1x1の画像を返す。回線とタイルサーバーの
 *     機嫌でテストが落ちるのを避けるため。ピンは自前で描くSVGなので影響しない
 *   - 住所→座標（Nominatim）: 決め打ちの座標を返す。実サービスは秒1回の制限があり、
 *     テストから叩くのは規約上も現実的でない
 *
 * 使い方:
 *   npm run build && npm run verify:residents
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

/** 1x1の透明PNG。地図タイルの代わりに返す */
const BLANK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const browser = await chromium.launch();

async function newSession(stateOverrides = {}, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, ...contextOptions });

  await context.addInitScript(
    ({ key, s }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(key, JSON.stringify({ state: s, version: 1 }));
    },
    {
      key: STORAGE_KEY,
      s: {
        onboardingComplete: true,
        hasOpenedHome: true,
        isAuthenticated: true,
        sessionStartedAt: new Date().toISOString(),
        privacyNoticeAcknowledged: true,
        ...stateOverrides,
      },
    }
  );

  // 地図タイルは実際に取りに行かない
  await context.route("**://*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: BLANK_PNG })
  );
  await context.route("**://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: BLANK_PNG })
  );
  // 住所→座標（/search）と 座標→住所（/reverse）も決め打ちで返す
  await context.route("**://nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: route.request().url().includes("/reverse")
        ? JSON.stringify({
            lat: "33.0350",
            lon: "130.4400",
            // 実サービスと同じく、小さい単位から並んだ表記と内訳の両方を返す
            display_name: "1, 検証町, 大牟田市, 福岡県, 836-0843, 日本",
            address: {
              house_number: "1",
              road: "県道",
              quarter: "検証町",
              city: "大牟田市",
              province: "福岡県",
              postcode: "836-0843",
              country: "日本",
            },
          })
        : JSON.stringify([{ lat: "33.0350", lon: "130.4400", display_name: "福岡県大牟田市（テスト）" }]),
    })
  );

  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  return { context, page };
}

const readResidents = (page) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}")?.state?.residents ?? [], STORAGE_KEY);

console.log(`\n町民管理の検証 (${origin})\n`);

// ===========================================================================
// 1. 一覧・検索・絞り込み
// ===========================================================================
console.log("1. 一覧・検索・支持見込みでの絞り込み");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  for (const name of ["山本 三郎", "中村 美和", "小林 健一", "渡辺 久子"]) {
    if (!(await page.getByText(name).first().isVisible().catch(() => false))) {
      fail(`一覧にサンプルの ${name} さんが出ていない`);
    }
  }
  pass("サンプルの町民が一覧に出る");

  // 検索
  await page.getByLabel("町民を検索").fill("中村");
  await page.waitForTimeout(300);
  if (await page.getByText("山本 三郎").first().isVisible().catch(() => false)) {
    fail("検索しても対象外の町民が残っている");
  } else if (!(await page.getByText("中村 美和").first().isVisible().catch(() => false))) {
    fail("検索した町民が出てこない");
  } else {
    pass("名前で検索できる");
  }

  // 住所でも引けること
  await page.getByLabel("町民を検索").fill("栄町");
  await page.waitForTimeout(300);
  if (!(await page.getByText("渡辺 久子").first().isVisible().catch(() => false))) {
    fail("住所で検索できない");
  } else {
    pass("住所で検索できる");
  }
  await page.getByLabel("検索をクリア").click();

  // 支持見込みでの絞り込み
  await page.getByRole("button", { name: /確実/ }).first().click();
  await page.waitForTimeout(300);
  const certainOnly =
    (await page.getByText("山本 三郎").first().isVisible().catch(() => false)) &&
    !(await page.getByText("渡辺 久子").first().isVisible().catch(() => false));
  if (!certainOnly) fail("支持見込みでの絞り込みが効いていない");
  else pass("支持見込みで絞り込める");

  await context.close();
}

// ===========================================================================
// 2. 地図表示とピン
// ===========================================================================
console.log("\n2. 地図の表示とピン");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "地図で見る" }).click();

  const map = page.locator('[data-testid="resident-map"]');
  await map.waitFor({ timeout: 10000 }).catch(() => fail("地図が表示されない"));
  await page.waitForTimeout(1200);

  // circleMarker は SVG の path として描かれる
  const pinCount = await page.locator(".leaflet-interactive").count();
  if (pinCount !== 4) fail(`地図のピンが4件でない（${pinCount}件）`);
  else pass("座標を持つ町民のぶんだけピンが立つ");

  // 支持見込みで色が変わること
  const colors = await page.evaluate(() =>
    [...document.querySelectorAll(".leaflet-interactive")].map((el) => el.getAttribute("fill"))
  );
  const unique = [...new Set(colors)];
  if (unique.length < 4) fail(`ピンの色が支持見込みごとに分かれていない（${unique.join(", ")}）`);
  else pass(`支持見込みでピンの色が分かれている（${unique.length}色）`);

  // ピンを押すと詳細が開く
  await page.locator(".leaflet-interactive").first().click({ force: true });
  await page.waitForTimeout(500);
  const detailOpen = await page.getByText("訪問を記録する").first().isVisible().catch(() => false);
  if (!detailOpen) fail("ピンを押しても詳細が開かない");
  else pass("ピンを押すと詳細が開く");

  await context.close();
}

// ===========================================================================
// 3. 追加（住所から座標を引く）
// ===========================================================================
console.log("\n3. 町民の追加");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "町民を追加" }).click();
  await page.getByLabel("お名前").fill("検証 太郎");
  await page.getByLabel("住所").fill("大牟田市検証町1-1");
  await page.getByRole("button", { name: /有望/ }).click();
  await page.getByRole("button", { name: /保存/ }).click();
  await page.waitForTimeout(1000);

  const residents = await readResidents(page);
  const added = residents.find((r) => r.name === "検証 太郎");
  if (!added) fail("追加した町民が保存されていない");
  else if (added.supportLevel !== "likely") fail(`支持見込みが保存されていない（${added.supportLevel}）`);
  else if (typeof added.latitude !== "number") fail("住所から座標が入っていない");
  else pass(`町民を追加でき、住所から座標が入る（${added.latitude}, ${added.longitude}）`);

  // 再読み込みしても残ること
  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.getByText("検証 太郎").first().isVisible().catch(() => false))) {
    fail("追加した町民が再読み込みで消えている");
  } else {
    pass("追加した町民は再読み込み後も残る");
  }

  await context.close();
}

// ===========================================================================
// 4. 訪問の記録
// ===========================================================================
console.log("\n4. 訪問の記録");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  await page.getByText("小林 健一").first().click();

  // 会えた／不在を選ぶまでは登録できないこと
  const registerButton = page.getByRole("button", { name: "登録", exact: true });
  if (!(await registerButton.isDisabled().catch(() => false))) {
    fail("会えた／不在を選ぶ前から登録ボタンが押せる");
  } else {
    pass("会えた／不在を選ぶまで登録ボタンは押せない");
  }

  await page.getByLabel("訪問のメモ").fill("夕方に伺って在宅を確認");
  await page.getByRole("button", { name: "会えた" }).click();
  await page.waitForTimeout(200);

  // 選んだだけでは保存されないこと（登録ボタンを押して初めて残る）
  const beforeRegister = (await readResidents(page)).find((r) => r.name === "小林 健一");
  const visitsBefore = beforeRegister?.visits?.length ?? 0;

  await registerButton.click();
  await page.waitForTimeout(400);

  const residents = await readResidents(page);
  const kobayashi = residents.find((r) => r.name === "小林 健一");
  const latest = kobayashi?.visits?.[0];
  if (visitsBefore !== (kobayashi?.visits?.length ?? 0) - 1) {
    fail("会えた／不在を選んだだけで記録されている（登録ボタンを押していない）");
  } else if (!latest) fail("訪問の記録が保存されていない");
  else if (latest.met !== true) fail("「会えた」が記録されていない");
  else if (latest.note !== "夕方に伺って在宅を確認") fail("訪問のメモが保存されていない");
  else pass("会えたを選び、登録ボタンで記録できる（メモ付き）");

  // 履歴に出ていること
  if (!(await page.getByText("夕方に伺って在宅を確認").first().isVisible().catch(() => false))) {
    fail("記録した訪問が履歴に出ていない");
  } else {
    pass("記録した訪問がその場で履歴に出る");
  }

  // 履歴が時刻まで出ていること（同じ日に何度も回るので日付だけでは足りない）
  const historyText = await page.locator("li", { hasText: "夕方に伺って在宅を確認" }).first().innerText();
  if (!/\d+\/\d+\s+\d{2}:\d{2}/.test(historyText)) {
    fail(`訪問履歴に時刻が出ていない（${historyText.replace(/\n/g, " ")}）`);
  } else {
    pass("訪問履歴が日付＋時刻で出る");
  }

  // 登録後は選択が外れ、続けて押せないこと
  if (!(await registerButton.isDisabled().catch(() => false))) {
    fail("登録後も選択が残っていて、同じ訪問を二重に登録できる");
  } else {
    pass("登録すると選択が外れる");
  }

  // 不在も記録できること
  await page.getByRole("button", { name: "不在" }).click();
  await registerButton.click();
  await page.waitForTimeout(400);
  const after = (await readResidents(page)).find((r) => r.name === "小林 健一");
  if (after?.visits?.[0]?.met !== false) fail("「不在」が記録されていない");
  else pass("不在も記録できる");

  await context.close();
}

// ===========================================================================
// 5. 座標が無い町民を地図に置く
// ===========================================================================
console.log("\n5. 座標が無い町民の置き直し");
{
  /*
   * 日本の住所は番地まで当たらないことがあり、住所を入れても座標が取れない場合が
   * ある。そのとき地図に出せないままだと戸別訪問の役に立たないので、地図を
   * タップして手で置けるようにしてある。
   */
  const { context, page } = await newSession({
    dataSeeded: true,
    persons: [],
    records: [],
    schedules: [],
    todos: [],
    expenses: [],
    postDrafts: [],
    residents: [
      {
        id: "nogeo",
        name: "座標なし 花子",
        address: "特定できない住所",
        supportLevel: "neutral",
        visits: [],
        createdAt: new Date().toISOString(),
      },
    ],
  });
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  const placeButton = page.getByRole("button", { name: "地図に置く" });
  if (!(await placeButton.isVisible().catch(() => false))) {
    fail("座標が無い町民に「地図に置く」の導線が無い");
  } else {
    await placeButton.click();
    await page.waitForTimeout(1200);

    if (!(await page.getByText("地図上でタップしてください", { exact: false }).first().isVisible().catch(() => false))) {
      fail("位置を指定する案内が出ない");
    } else {
      pass("「地図に置く」で位置指定モードに入る");
    }

    // 地図の中央あたりをタップ
    const box = await page.locator('[data-testid="resident-map"]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(600);

    const resident = (await readResidents(page))[0];
    if (typeof resident?.latitude !== "number") fail("地図をタップしても座標が設定されない");
    else pass(`地図のタップで座標を設定できる（${resident.latitude.toFixed(4)}, ${resident.longitude.toFixed(4)}）`);
  }

  await context.close();
}

// ===========================================================================
// 6. 編集まわりの落とし穴
// ===========================================================================
console.log("\n6. 編集まわり");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  // 住所・電話・メモを空にしたら、実際に消えること
  await page.getByText("山本 三郎").first().click();
  await page.getByRole("button", { name: "編集" }).click();
  await page.getByLabel("住所").fill("");
  await page.getByLabel("電話番号").fill("");
  await page.getByLabel("メモ").fill("");
  await page.getByRole("button", { name: /保存/ }).click();
  await page.waitForTimeout(600);

  const yamamoto = (await readResidents(page)).find((r) => r.name === "山本 三郎");
  if (yamamoto?.address || yamamoto?.phone || yamamoto?.memo) {
    fail(`空にしたはずの項目が残っている（住所:${yamamoto?.address} 電話:${yamamoto?.phone}）`);
  } else if (typeof yamamoto?.latitude === "number") {
    fail("住所を消したのに地図の座標が残っている");
  } else {
    pass("住所・電話・メモを空にすると実際に消える");
  }

  await context.close();
}
{
  /*
   * 詳細を閉じずに別の町民へ移ったとき、書きかけのメモが持ち越されないこと。
   * 持ち越すと、前の人に向けて書いた内容が別の町民の訪問記録として残る。
   */
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });

  await page.getByText("山本 三郎").first().click();
  await page.getByLabel("訪問のメモ").fill("山本さん宛のメモ");
  await page.getByRole("button", { name: "閉じる" }).click();
  await page.waitForTimeout(300);

  await page.getByText("中村 美和").first().click();
  await page.waitForTimeout(300);
  const carried = await page.getByLabel("訪問のメモ").inputValue();
  if (carried !== "") fail(`書きかけのメモが別の町民に持ち越されている（${carried}）`);
  else pass("書きかけのメモは別の町民へ持ち越されない");

  await context.close();
}
{
  /*
   * 位置指定モードで既存のピンを押しても、そのピンの座標が別の町民に
   * 書き込まれないこと。Leaflet はマーカーから地図への伝播を自前で行っており、
   * DOM の stopPropagation() では止まらない。
   */
  const { context, page } = await newSession({
    dataSeeded: true,
    persons: [],
    records: [],
    schedules: [],
    todos: [],
    expenses: [],
    postDrafts: [],
    residents: [
      {
        id: "pinned",
        name: "既に地図にいる 一郎",
        latitude: 33.0303,
        longitude: 130.4457,
        supportLevel: "certain",
        visits: [],
        createdAt: new Date().toISOString(),
      },
      {
        id: "nogeo2",
        name: "座標なし 二郎",
        supportLevel: "neutral",
        visits: [],
        createdAt: new Date().toISOString(),
      },
    ],
  });
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "地図に置く" }).click();
  await page.waitForTimeout(1500);

  // 既存のピンをクリック
  await page.locator(".leaflet-interactive").first().click({ force: true });
  await page.waitForTimeout(600);

  const jiro = (await readResidents(page)).find((r) => r.id === "nogeo2");
  if (typeof jiro?.latitude === "number") {
    fail("位置指定中に既存のピンを押しただけで、別の町民に座標が書き込まれた");
  } else {
    pass("位置指定中に既存のピンを押しても、別の町民の座標は変わらない");
  }

  await context.close();
}

// ===========================================================================
// 7. ホームからの導線
// ===========================================================================
console.log("\n7. ホームからの導線");
{
  const { context, page } = await newSession();
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  const link = page.getByRole("link", { name: "町民管理" });
  if (!(await link.isVisible().catch(() => false))) {
    fail("ホームの「できること」に町民管理が無い");
  } else {
    await link.click();
    await page.waitForURL((url) => url.pathname.includes("/residents"), { timeout: 5000 }).catch(() => {
      fail("ホームから町民管理へ遷移できない");
    });
    pass("ホームから町民管理へ入れる");
  }
  await context.close();
}

// ===========================================================================
// 8. 地図をタップしてその場所で追加する
// ===========================================================================
console.log("\n8. 地図をタップして追加");
{
  /*
   * 戸別訪問では「この家の人を今その場で登録したい」が起点になる。住所を打つより
   * 地図を指すほうが早いので、タップした場所の住所を逆引きして追加できる。
   *
   * 地図を動かすつもりの誤タップでフォームが開かないよう、いったん仮ピンと
   * 確認ボタンを挟む形にしてある。ここではその2段階も見る。
   */
  const { context, page } = await newSession({
    dataSeeded: true,
    persons: [],
    records: [],
    schedules: [],
    todos: [],
    expenses: [],
    postDrafts: [],
    residents: [],
  });
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "地図で見る" }).click();
  await page.waitForTimeout(1200);

  const box = await page.locator('[data-testid="resident-map"]').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(200);

  // タップしただけでフォームが開かないこと（誤タップ対策）
  if (await page.getByLabel("お名前").isVisible().catch(() => false)) {
    fail("地図をタップしただけで追加フォームが開いてしまう");
  } else {
    pass("地図のタップだけでは追加フォームは開かない");
  }

  await page.waitForTimeout(1000);

  // 逆引きした住所が、日本の住所の並びで出ていること
  if (!(await page.getByText("福岡県大牟田市検証町1").first().isVisible().catch(() => false))) {
    fail("タップした場所の住所が出ていない");
  } else {
    pass("タップした場所の住所を逆引きして見せる");
  }

  const addButton = page.getByRole("button", { name: "この場所で町民を追加" });
  if (!(await addButton.isVisible().catch(() => false))) {
    fail("「この場所で町民を追加」の導線が出ない");
  } else {
    await addButton.click();
    await page.waitForTimeout(400);

    const prefilled = await page.getByLabel("住所").inputValue();
    if (prefilled !== "福岡県大牟田市検証町1") {
      fail(`フォームに逆引きした住所が入っていない（${prefilled}）`);
    } else {
      pass("追加フォームに住所が入った状態で開く");
    }

    await page.getByLabel("お名前").fill("地図から 太郎");
    await page.getByRole("button", { name: /保存/ }).click();
    await page.waitForTimeout(1000);

    const added = (await readResidents(page)).find((r) => r.name === "地図から 太郎");
    if (!added) {
      fail("地図から追加した町民が保存されていない");
    } else if (typeof added.latitude !== "number") {
      fail("地図から追加した町民に座標が入っていない");
    } else if (Math.abs(added.latitude - 33.035) < 1e-6) {
      // 住所からの引き直し（モックは 33.0350 を返す）で上書きされていないこと
      fail("タップした座標ではなく、住所から引き直した座標で保存されている");
    } else if (added.address !== "福岡県大牟田市検証町1") {
      fail(`逆引きした住所が保存されていない（${added.address}）`);
    } else {
      pass(`タップした場所の座標と住所で登録できる（${added.latitude.toFixed(4)}, ${added.longitude.toFixed(4)}）`);
    }
  }

  await context.close();
}

// ===========================================================================
// 9. 現在地
// ===========================================================================
console.log("\n9. 現在地");
{
  // 大牟田市役所から少し離れた場所を現在地として渡す。初期表示の中心
  // （DEFAULT_CENTER）と同じだと「寄せた」のか「動いていない」のか区別できない
  const here = { latitude: 33.0250, longitude: 130.4600 };
  const { context, page } = await newSession(
    {},
    { permissions: ["geolocation"], geolocation: here, locale: "ja-JP" }
  );
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "地図で見る" }).click();
  await page.waitForTimeout(2000);

  /** 現在地の丸（CURRENT_COLOR = #0aa5ff で塗った circle）が出ているか。 */
  const dotCount = () =>
    page.locator('[data-testid="resident-map"] path[fill="#0aa5ff"]').count();

  if ((await dotCount()) === 0) {
    fail("地図を開いても現在地の点が出ない");
  } else {
    pass("地図を開くと現在地が点で出る");
  }

  /*
   * 現在地を中心に寄せたか。地図の中心を覗く口は用意していないので、
   * 現在地の点が地図の枠のほぼ中央に描かれていることで見る。
   */
  const box = await page.locator('[data-testid="resident-map"]').boundingBox();
  const centerGap = async () => {
    const dot = await page.locator('[data-testid="resident-map"] path[fill="#0aa5ff"]').first().boundingBox();
    if (!dot) return null;
    return {
      x: Math.abs(dot.x + dot.width / 2 - (box.x + box.width / 2)),
      y: Math.abs(dot.y + dot.height / 2 - (box.y + box.height / 2)),
    };
  };

  const gap = await centerGap();
  if (!gap) {
    fail("現在地の点の位置を取れない");
  } else if (gap.x > 24 || gap.y > 24) {
    fail(`現在地に寄せていない（中心から x:${Math.round(gap.x)}px y:${Math.round(gap.y)}px ずれている）`);
  } else {
    pass("現在地を中心に寄せる");
  }

  // ボタンで戻れること。地図をドラッグして現在地を画面外へ追い出してから押す
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 300, box.y + box.height / 2 - 300, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(600);

  const locateButton = page.getByRole("button", { name: "現在地へ移動" });
  if (!(await locateButton.isVisible().catch(() => false))) {
    fail("現在地ボタンが無い");
  } else {
    await locateButton.click();
    await page.waitForTimeout(1000);
    const back = await centerGap();
    if (!back) {
      fail("現在地ボタンを押しても現在地が出てこない");
    } else if (back.x > 24 || back.y > 24) {
      fail("現在地ボタンを押しても現在地へ戻らない");
    } else {
      pass("動かした後でも現在地ボタンで戻れる");
    }
  }

  // 現在地の丸を押しても、その場所での追加（地図のclick）が塞がれないこと
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  if (!(await page.getByRole("button", { name: "この場所で町民を追加" }).isVisible().catch(() => false))) {
    fail("現在地の丸の上をタップすると、その場所で追加できない");
  } else {
    pass("現在地の丸の上でも地図のタップは効く");
  }

  await context.close();
}

// ===========================================================================
// 10. 位置情報を断られたとき
// ===========================================================================
console.log("\n10. 位置情報を断られたとき");
{
  // permissions を渡さない = 拒否。自動取得が失敗しても画面は普通に使えること
  const { context, page } = await newSession();
  await page.goto(`${origin}/residents/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "地図で見る" }).click();
  await page.waitForTimeout(1500);

  if (await page.getByText("許可されていません", { exact: false }).first().isVisible().catch(() => false)) {
    fail("開いただけで位置情報のエラーを出している（自動取得の失敗は黙るべき）");
  } else {
    pass("位置情報が使えなくても、開いた時点では何も言わない");
  }

  const pins = await page.locator('[data-testid="resident-map"] path[stroke="#ffffff"]').count();
  if (pins === 0) fail("位置情報が使えないと町民のピンまで出なくなる");
  else pass("位置情報が使えなくても町民のピンは出る");

  await page.getByRole("button", { name: "現在地へ移動" }).click();
  await page.waitForTimeout(800);
  if (!(await page.getByText("許可されていません", { exact: false }).first().isVisible().catch(() => false))) {
    fail("現在地ボタンを押しても、取れない理由が出ない");
  } else {
    pass("現在地ボタンを押したときは理由を知らせる");
  }

  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\n町民管理の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n一覧・検索・地図・訪問記録・座標の置き直しはすべて期待どおり\n");
