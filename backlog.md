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

- [ ] データベースは、supabaseを使用してproto開発から本格実装してください。認証機能は、supabaseの認証機能を使用してください。RLSも全テーブルに適用してください。
- [ ] Xserver VPSのDockerを使用してデプロイ予定なので、デプロイできる状態まで整えてください。すでに別のwebシステムが同じvps上でデプロイされているので、ポート番号を3002を使用してデプロイできるようにしてください。
- [ ] (infra) PWAのService Worker導入（オフライン起動・更新通知） #feat

  - PWA対応（最小構成）で意図的に見送った分。オフラインで開けるようにしたくなったら着手する

- [ ] (security) DB連携時のセキュリティ対策（localStorage暗号化・画面ロック） #feat
    - 2026-08-08 の /next で「セキュリティ対策」の線引きを確認した際、今回は自動ログアウトのみ実施し、暗号化と画面ロックは Supabase 連携時に本格対応すると合意した分

- [ ] (ui) PC幅1024〜1135pxでボトムシートの右端が画面外に出る #bug
    - バッチ1（永続化）のレビュー中に発見。`app/globals.css:157` の `sheet-width` が `margin-inline-start:240px` と `max-width:896px` を同時に効かせており、1024px時点で右端が112pxはみ出す。fixed要素なので横スクロールもできず届かない。今回の変更とは無関係（サイドバー対応時からの持ち越し）

- [ ] (store) 初回投入したサンプルの日付が固定され、2日目以降は「本日のご予定」が空になる
    - バッチ1（永続化）の実装中に判明。サンプルを初回のみ投入する設計にした結果、`seedData()` の相対日付が初回起動日に固定される。サンプルToDoも期限切れのまま残り、美咲が毎日それを確認してくる。実データとしては正しい挙動だが、デモ用途では見栄えが悪い。サンプルを日付なしにするか、デモ用の再投入ボタンを用意するかは要判断

- [ ] (store) 写真つきデータが増えると、操作のたびの保存が重くなる #refactor
    - バッチ1（永続化）のレビューで指摘。zustand persist は `set()` のたびに永続化対象を全量 `JSON.stringify` して書き出すため、data URL の写真が十数枚たまると無関係な操作でも数MBの書き出しが走る。写真だけ IndexedDB へ逃がす等の分離が要る

### 全機能レビュー（2026-08-06）で起票したもの

以下はすべて `doc/review-2026-08-06.md` の全機能レビューで検出。カッコ内はレポートの該当セクション番号。
P2・P3 相当（UX・整合性の細かい穴、リファクタ）はレポート側にのみ記載しているので、拾うときはそちらを参照。

**議員に実害が出る／法令・セキュリティに関わる**

- [ ] (meetings) 会議URLが実在しない乱数で、共有すると先方が開けない #bug #high
  - レビュー 1-2。`store/appStore.ts:203-212`。アプリ外に実害が出る唯一の箇所。せめてモックである旨の表示を出したい
- [ ] (secretary) secretary-chat Edge Function が不在で、雑談まで相談メモとして保存される #bug #high
  - レビュー 1-1。`lib/secretaryService.ts:91-116`。Supabaseを設定しても本物のAI応答に到達できない
- [ ] (types) 全モデルに `user_id` が無く、RLS の前提条件を満たしていない #high
  - レビュー 2-4。Supabase化（DB+Auth+RLS）のブロッカー。テーブル設計より先にデータモデル改修が要る
- [ ] (infra) Edge Function に認証・レート制限が無く、第三者の大量呼び出しでAPIコストが膨らむ #high
  - レビュー 2-7。`supabase/functions/*/index.ts`。Auth導入後にJWT検証＋ユーザー単位の制限を入れる

**機能として成立していない／課金の根拠が無い**

- [ ] (store) プラン上限が表示だけで実際には強制されない #bug #mid
  - レビュー 1-8。`addRecord`/`addPerson` が `planLimits` を参照していない。課金の根拠自体が無い
- [ ] (posting) ベンチマークアカウントが下書き生成に一切使われていない #bug #mid
  - レビュー 1-4。「AIが文体・トーンの参考にします」と謳っているが参照箇所が0件
- [ ] (council-prep) 長文ウィザードがリロード・離脱で全消失し、生成結果も保存されない #feat #mid
  - レビュー 3-3。一般質問・視察報告書・政務活動費報告書の3つとも同構造
- [ ] (council-prep) テンプレート管理が生成ウィザードと接続されていない #bug #mid
  - レビュー 1-7。保存しても生成結果に反映されない行き止まり
- [ ] (auth) オンボーディングのAI同意ゲートを (tabs) 外のURL直接アクセスで迂回できる #bug #mid
  - レビュー 2-6。`/settings/profile` などはリダイレクト判定の外にある

<!-- ここに1行ずつ追記。Claude は #high から着手を提案します -->

## 対応中

<!-- Claude が /next で着手すると、該当行をここへ移動し担当ブランチ名を添えます -->

2026-08-08 の `/next` で13件を選定。Supabase には接続せず、まず Mock で画面を作ってから本格 DB 実装に入る方針。

- [ ] (posting) 選挙運動ブロックが投票日・公示日の当日しか判定しない #bug #high → fix/election-period-block [バッチ2/並列A]
- [ ] (posting) ハッシュタグ提案が「#大牟田市」で決め打ち #bug #mid → fix/election-period-block [バッチ2/並列A]
- [ ] (ui) 音声入力・音声メモ・声で名刺追加にモック開示が無い #bug #mid → fix/voice-mock-disclosure [バッチ2/並列B]
- [ ] (auth) メールアドレスとパスワードのログイン画面 → feat/mock-auth [バッチ3/単独・全画面横断]
- [ ] (auth) 新規アカウント作成（姓名・メール・パスワード） → feat/mock-auth [バッチ3/単独・全画面横断]
- [ ] (auth) 他の議員に使ってもらうための招待制（招待リンク発行まで） → feat/mock-auth [バッチ3/単独・全画面横断]
- [ ] (security) セキュリティ対策（今回は自動ログアウトのみ） → feat/mock-auth [バッチ3/単独・全画面横断]
- [ ] (security) スクリーンショットを撮れないようにする（Webで可能な抑止策を総動員） → feat/screenshot-deterrence [バッチ4/単独]
- [ ] (residents) 町民の管理機能（地図連携・支持見込みで色分け） → feat/resident-map [バッチ5/単独・最重量]
- [ ] (calendar) カレンダーの予定を編集・削除できない #feat #mid → feat/calendar-edit-delete [バッチ6/直列1]
- [ ] (contacts) 人物に相談記録を紐付ける手段が無い #feat #mid → feat/link-record-to-person [バッチ6/直列2]

---

## 完了

<!-- 実装・マージ済み。日付とブランチ/PRを添えて記録 -->

- [X] (store) 業務データがリロードで全部消える #bug #high — 2026-08-08 fix/persist-business-data

  - `partialize` に業務データ一式（persons / records / schedules / todos / expenses / postDrafts / benchmarkAccounts / gikaiTemplates / secretaryMessages / 週次カウント）を追加
  - サンプルデータは**初回起動時のみ**投入する方式に変更。ストアの初期値は空にし、`dataSeeded` フラグが false のときだけハイドレーション後に `seedData()` を流す。以前は初期値側に seed を置いていたため、消したサンプルが浅いマージで毎回復活していた
  - persist を `version: 1` に上げ、v0 の既存ユーザーは migrate で初回扱いに。投票日・公示日だけを退避していた `specialSchedules` は schedules へ合流させ、以後は移行専用フィールドとして書き込みを停止（schedules 自体が永続化されるので二重管理が不要になった）
  - 領収書・記録写真を長辺1024px/JPEG0.8に縮小してから保存（`lib/imageDataUrl.ts` を新設し、顔写真の `profilePhoto.ts` もこれを使う形に統一）。縮小しないと数枚で localStorage の上限に届き、保存が丸ごと失敗する
  - 容量超過時は `QuotaExceededError` を捕捉してトーストで通知し、既存データは壊さない（保存できなかった変更分だけが失われる）
  - 永続化に伴う回帰を2件つぶした: ①秘書の挨拶・期限切れToDo確認が初回の一度きりになる → 日付が変わればその日の分をやり直す（履歴は残す・上限200件） ②「今週のSNS発信」が週をまたいで累積する → 集計対象週を持たせて起動時に0へ戻す
  - 検証: `verify:persist` を新設（5種類の永続化／サンプル削除の非復活／アカウント削除後の空状態／v0からの移行と投票日の引き継ぎ／秘書の日次リセットと週次カウント、計20ケース）。修正前は7件失敗することを確認してから実装した
  - `verify:nav` `verify:sidebar` `verify:not-found` `verify:profile` `audit:responsive`（280通り）はすべて通過、`verify:narrow` は78枚が画素一致
- [X] (settings) 「アカウント削除」が実際にはサンプルデータの再投入 #bug #high — 2026-08-08 fix/persist-business-data

  - `resetAllData` が `seedData()` の再投入だったのを、全データを空にする処理へ変更。削除したのに田中太郎さんが再び現れる状態を解消
  - 二段確認にした。1段目で消える内容とエクスポートの案内を読ませ、2段目で「削除」と打たせるまで実行できない
  - 削除後は `dataSeeded: true` を残したまま空を保存する。localStorage のキーごと消すと次回起動が「初回」と判定されてサンプルが復活し、このバグが再発するため（同一オリジンの無関係なキーを巻き添えにしない意味でもこちらが安全）
  - 削除後はオンボーディングへ遷移。バッチ3でログイン画面を入れたら差し替える

- [X] (review) 現在の機能のレビュー（内容を詰めた方が良い部分の確認） — 2026-08-06 fix/bottom-nav-active-highlight

  - `app/` の全40ルート＋ `lib/` `store/` `components/` `types/` `supabase/functions/` を4領域に分けて読み、①未実装・モック ②仕様の穴・整合性 ③UX・導線 ④実装品質・負債 の4観点で洗い出した
  - 成果物は `doc/review-2026-08-06.md`。コードは一切修正していない
  - 特に急ぐものとして3点を挙げた: 業務データがリロードで消える／会議URLが実在しない乱数／選挙運動ブロックが投票日当日しか見ていない
  - Supabase化（DB+Auth+RLS）の障害リストも作成。最大のブロッカーは「全モデルに `user_id` が無い」こと
  - 重要な16件を未着手へ起票済み。P2・P3相当はレポート側にのみ記載
- [X] (ui) 下部タブの選択中ハイライトが「ホーム」以外で点かない #bug — 2026-08-06 fix/bottom-nav-active-highlight

  - `isCurrentPath()` を完全一致から**前方一致**に変更し、`BottomNav` にも適用。ホーム`"/"`だけは完全一致に限る（前方一致だと全画面で光るため）。前方一致はスラッシュ区切りで判定するので `/settings` が `/settings-foo` に誤マッチしない
  - 前方一致が実際に効くのは SideNav 側。SideNav はルートレイアウトにあり全画面に出るため、これまで `/settings/profile/` のような子ページではどの項目も光っていなかった。BottomNav は `(tabs)` レイアウト配下の4画面にしか出ないので子ページのケース自体が無いが、判定を共有して将来の食い違いを防いだ
  - 404画面（`app/not-found.tsx`）は `(tabs)` の外にあるが下部タブを自前で置いているため、`/settings/存在しないページ/` のようなパスでも下部タブが出て前方一致が効く。実装レビューでこの前提の誤りを指摘され、コメントと検査ケースを直した
  - 検証: `verify:nav` を新設（サイドバー17／下部タブ7〈404含む〉／誤マッチ検査を両ナビで6、計30ケース）。修正前は10件失敗することを確認してから実装した
  - `audit:responsive` 280通りで横スクロールなし／`verify:narrow` はハイライト4枚のみ差分が出たので、本文に変化が無いことを目視確認した上でベースラインを撮り直した
  - ついでに `verify:sidebar` の偽陽性を解消した。ハイライトの件数を一度きり読む書き方だったため、前の項目から外れて次に付くまでの谷間で0件を拾い、実装が正しくても6回中5回落ちていた（今回の変更とは無関係で、以前から同じ頻度で落ちていたことを変更前のコードで実測して確認済み）。期待する項目がちょうど1件光るまで待つ形に変更し、8回連続で通ることを確認した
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
