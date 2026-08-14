/**
 * プロフィール編集（誕生日・性別・顔写真）の検証スクリプト。
 *
 * このアプリのプロフィールは zustand persist で localStorage に入る。
 * 「入力して保存 → 再読み込みしても残っている」までを通してやらないと、
 * 永続化の対象漏れ（partializeに入れ忘れ）や、写真の容量超過による保存失敗を
 * 見逃す。特に写真は、縮小せずdata URL化すると1枚でlocalStorageの上限を
 * 超えてプロフィールごと保存が飛ぶため、実際に大きな画像を投入して確認する。
 *
 * 使い方:
 *   npm run build && npm run verify:profile
 */

import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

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

/*
 * スマートフォンで撮った写真に近い大きさの画像を用意する。
 * ノイズを入れているのは、単色だとJPEGが極端に縮んでしまい
 * 「縮小できている」の検証にならないため。
 */
const workDir = await mkdtemp(path.join(tmpdir(), "enroot-profile-"));
const photoPath = path.join(workDir, "face.png");
const noise = Buffer.alloc(3000 * 2000 * 3);
for (let i = 0; i < noise.length; i++) noise[i] = (i * 37 + (i % 251)) % 256;
await writeFile(photoPath, await sharp(noise, { raw: { width: 3000, height: 2000, channels: 3 } }).png().toBuffer());
const originalBytes = (await readFile(photoPath)).length;

console.log(`\nプロフィール編集の検証 (${origin})`);
console.log(`  投入する画像: 3000x2000 / ${(originalBytes / 1024 / 1024).toFixed(2)}MB\n`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
/*
 * persistのマージは浅い。profileを部分的に書くとdefaultProfileとマージされず、
 * displayName等が欠けた不完全なプロフィールで画面が組まれてしまうので、
 * types/models.ts の defaultProfile 相当を全部そろえた上で入会日だけ足す
 * （会員証への反映を確認するため、入会済みの状態から始める）。
 */
await context.addInitScript(() => {
  /*
   * addInitScriptは再読み込みのたびに走る。無条件に書くと、保存した内容を
   * リロード直前に初期値で上書きしてしまい「保存されていない」と誤検出する
   * （このスクリプトはまさにリロード後の永続化を見るので致命的）。
   */
  if (window.localStorage.getItem("enroot-verify-seeded")) return;
  window.localStorage.setItem("enroot-verify-seeded", "1");
  window.localStorage.setItem(
    "enroot-app-storage",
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
          nekkoMemberSince: "2026-01-10T00:00:00.000Z",
        },
      },
      version: 0,
    })
  );
});
const page = await context.newPage();
page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));

await page.goto(`${origin}/settings/profile/`, { waitUntil: "networkidle" });

// --- 入力 -----------------------------------------------------------------
const birthdayInput = page.locator('input[type="date"]').first();
await birthdayInput.fill("1978-04-02");

await page.getByRole("button", { name: "その他", exact: true }).click();

await page.locator('input[type="file"]').first().setInputFiles(photoPath);
// 縮小はcanvas経由の非同期処理。サムネイルが差し替わるまで待つ
await page
  .waitForFunction(() => !!document.querySelector('img[alt=""]'), null, { timeout: 10000 })
  .catch(() => fail("顔写真を選んでもサムネイルが表示されない"));

await page.getByRole("button", { name: "保存する" }).click();
await page.waitForURL((url) => url.pathname.replace(/\/+$/, "") === "/settings", { timeout: 5000 }).catch(() => {
  fail("保存後に設定画面へ戻らない");
});

// --- 再読み込み後も残っているか -------------------------------------------
await page.reload({ waitUntil: "networkidle" });

const stored = await page.evaluate(() => {
  const raw = window.localStorage.getItem("enroot-app-storage");
  if (!raw) return null;
  const p = JSON.parse(raw)?.state?.profile ?? {};
  return {
    birthday: p.birthday,
    gender: p.gender,
    photoPrefix: (p.avatarPhotoUrl ?? "").slice(0, 30),
    photoLength: (p.avatarPhotoUrl ?? "").length,
    totalBytes: raw.length,
  };
});

if (!stored) {
  fail("localStorage に保存されていない（保存自体が失敗している）");
} else {
  if (stored.birthday !== "1978-04-02") fail(`誕生日が保持されていない（${stored.birthday}）`);
  if (stored.gender !== "other") fail(`性別が保持されていない（${stored.gender}）`);
  if (!stored.photoPrefix.startsWith("data:image/jpeg")) {
    fail(`顔写真がJPEGとして保存されていない（${stored.photoPrefix}）`);
  }
  /*
   * localStorageの上限は概ね5MB。元画像がそのまま入っていれば必ず超えるので、
   * 「1MB未満に収まっていること」を縮小が効いている証拠として見る。
   */
  if (stored.photoLength >= 1_000_000) {
    fail(`顔写真が縮小されていない（${(stored.photoLength / 1024 / 1024).toFixed(2)}MB）`);
  } else {
    console.log(`  保存された顔写真: ${(stored.photoLength / 1024).toFixed(0)}KB / ストア全体 ${(stored.totalBytes / 1024).toFixed(0)}KB`);
  }
}

// --- 会員証にも同じ写真が出ているか ---------------------------------------
// 会員証はコミュニティ画面のNekkoSectionに出る（componentsの置き場所はcontacts配下だが画面は別）
await page.goto(`${origin}/community/`, { waitUntil: "networkidle" });
const onCard = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("img")];
  return imgs.some((img) => img.src.startsWith("data:image/jpeg"));
});
if (!onCard) {
  fail("ねっこの会の会員証に顔写真が反映されていない（avatarPhotoUrl を共用していない）");
}

console.log("  検査完了");

await browser.close();
server.close();
await rm(workDir, { recursive: true, force: true });

if (failures.length > 0) {
  console.error(`\nプロフィール編集の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n誕生日・性別・顔写真の登録と永続化はすべて期待どおり\n");
