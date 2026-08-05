# EnRoot 議員 開発バックログ

課題・機能追加・修正を「見つけた瞬間に1行」記録する場所です。
Claude は `/next` スキルでここを読み取り、1件ずつヒアリング → 実装 → 完了マークまで回します。

---

## 記録ルール（加藤用）

課題を見つけたら **未着手** セクションに1行足すだけ。フォーマットは以下：

```
- [ ] (ドメイン) 内容を1行で #タグ #優先度
```

- **ドメイン**（任意）: `attendance` / `organization` / `chat` / `nippou` / `1on1` など。影響範囲がひと目で分かる
- **タグ**（任意）: `#bug`（不具合）/ `#feat`（新機能）/ `#refactor` / `#chore`
- **優先度**（任意）: `#high` / `#mid` / `#low`。無ければ Claude が着手時に確認する
- 迷ったら **内容の1行だけでOK**。細かい仕様は `/next` のヒアリングで詰める

補足メモを足したいときは、行の下にインデントして書いてよい：

```
- [ ] (attendance) 週跨ぎ残業の集計がN分ズレる #bug #high
    - 月またぎの深夜勤務で再現。exportCalc.ts あたり？
```

---

## 未着手

<!-- Claude が /next で着手すると、該当行をここへ移動し担当ブランチ名を添えます -->

- [ ] ログイン画面を作成してください。
- [ ] 新規の方はアカウント作成ができるようにしてください。（苗字と名前の登録、メールアドレスの登録、パスワードの登録）
- [ ] 現在の機能のレビュー（内容を詰めた方が良い部分の確認）
- [ ] 簡単にアカウントを作れてしまうと議員以外の方も簡単に登録できてしまうため、内容を詰めないといけない。
- [ ] セキュリティ対策を行い、議員の方でも安心して使えるようにしてください。
- [ ] データベースは、supabaseを使用してproto開発から本格実装してください。認証機能は、supabaseの認証機能を使用してください。RLSも全テーブルに適用してください。
- [ ] Xserver VPSのDockerを使用してデプロイ予定なので、デプロイできる状態まで整えてください。すでに別のwebシステムが同じvps上でデプロイされているので、ポート番号を3002を使用してデプロイできるようにしてください。
- [ ] (infra) PWAのService Worker導入（オフライン起動・更新通知） #feat
  - PWA対応（最小構成）で意図的に見送った分。オフラインで開けるようにしたくなったら着手する
- [ ] (ui) 下部タブの選択中ハイライトが「ホーム」以外で点かない #bug
  - #6 PC表示のサイドバー化 の実装中に発見。`components/BottomNav.tsx` の `pathname === href`
  - next.config.ts が `trailingSlash: true` なので usePathname() は "/settings/" と末尾スラッシュ付きで返り、href("/settings")と一致しない。"/"だけ偶然一致するのでホームだけ光る
  - 修正自体は `navItems.ts` の `isCurrentPath()` に差し替えるだけ（サイドバー側は対応済み）。ただしスマホ幅の見た目が変わるので `verify:narrow` のベースライン撮り直しが要る

<!-- ここに1行ずつ追記。Claude は #high から着手を提案します -->

## 対応中

<!-- Claude が /next で着手すると、該当行をここへ移動し担当ブランチ名を添えます -->

---

## 完了

<!-- 実装・マージ済み。日付とブランチ/PRを添えて記録 -->

- [X] (settings) 追加登録情報（誕生日・性別・顔写真）をプロフィール編集に追加 #feat — 2026-08-05 feat/desktop-sidebar-layout

  - `UserProfileModel` に `birthday`（YYYY-MM-DD）と `gender`（男性/女性/その他/無回答）を追加。どちらも任意
  - 顔写真は既存の `avatarPhotoUrl` を共用。ねっこの会デジタル会員証と同じ写真になる
  - `lib/profilePhoto.ts` を新設し、長辺512px・JPEG品質0.82に縮小してから保存する。会員証側は従来 FileReader で生の data URL を入れており、スマホで撮った写真だと localStorage の上限を超えてプロフィールごと保存が飛ぶ状態だったため、そちらも同じ処理に寄せた（EXIF の回転もここで吸収）
  - 検証: `verify:profile` で3000x2000の画像を実際に投入 → 97KBに縮んで保存され、再読み込み後も誕生日・性別・写真が残り、会員証にも反映されることを確認
- [X] (ui) 404画面が Next.js 標準のまま（英語・ヘッダーとボトムナビ無し・背景も他画面と違う白） #bug — 2026-08-05 feat/desktop-sidebar-layout

  - `app/not-found.tsx` を新規作成。日本語表示・`bg-gradient-primary` ヘッダー・`scaffold-bg` 背景・「ホームに戻る」導線
  - スマホ幅は下部タブ、PC幅（1024px以上）はサイドバーが付く
  - 検証: `verify:not-found` で存在しないURLを実際に開き、日本語・背景色・ホーム導線・ナビの出し分けを確認
- [X] (ui) PC表示でサイドバーメニュー化・青背景撤去・本文全幅表示 #feat — 2026-08-05 feat/desktop-sidebar-layout

  - 1024px以上で左固定サイドバー（`components/SideNav.tsx`）。項目は下部タブと同じ4つで、`components/navItems.ts` に一本化して共有
  - 同幅で下部タブは非表示、本文の幅上限は解除。1023px以下は従来どおり（480→640→768pxの段階シェル＋下部タブ）
  - body の青ベタ背景を撤去し全幅で scaffold-bg に統一。`content-prose` / `content-form` / `content-action` は維持
  - ボトムシートは `sheet-width` に分離。シェルだけ全幅にするとシートがサイドバーに被るため、PC幅ではサイドバー分だけ左に寄せて896pxで頭打ち
  - `app-shell-width` を screen 限定にし、印刷時に幅制限がかからないよう修正。サイドバーにも `no-print` を付与
  - 検証: `verify:sidebar` を新設（境界1023/1024pxの表示・4画面遷移・ハイライト・オンボーディング非表示・印刷時の除外）／`audit:responsive` に1023/1024pxを追加し40ルート×7幅=280通りで横スクロールなし／`verify:narrow` でスマホ幅78枚が画素一致
  - 撮影のたびに秘書アバターが写ったり写らなかったりして画素比較が誤検出していたため、`audit:responsive` に画像読み込み待ちを追加しベースラインを撮り直した
- [X] (infra) PWA対応（manifest・アイコン・iOS用meta。最小構成、Service Workerは対象外） #feat — 2026-08-05 feat/pwa-support

  - `app/manifest.ts` で manifest.webmanifest を静的出力。`display: standalone` / `theme_color: #1565c0` / `background_color: #edeff3`
  - アイコンは「根を張る」モチーフを新規作成（192/512/maskable/apple-touch）。`npm run icons` で再生成可
  - 通常ビルドと gh-pages ビルドの両方で `npm run verify:pwa` が通ることを確認（40件/39件）
  - Service Worker は未導入のため**オフライン起動はしない**。必要になったら別課題として起票する
- [X] (ui) レスポンシブ対応（アプリシェルの480px固定を段階的に最大896pxまで拡幅） #feat — 2026-08-05 feat/responsive-layout

  - 幅の段階は `app-shell-width`（globals.css）に一本化。480 → 640 → 768 → 896px
  - 長文・入力フォーム・単独ボタンは `content-prose` / `content-form` / `content-action` で頭打ち。広げるほど使いにくくなる種類の中身があるため
  - 下部タブは維持（サイドナビ化しない）
  - 検証: 40ルート×5幅=200通りで横スクロールなし（`npm run audit:responsive`）／スマホ幅78枚が変更前と画素一致（`npm run verify:narrow`）／報告書の印刷幅が制限されないことを実測
  - スクリーンショットを撮り直したいときは `npm run audit:responsive -- --shots`
