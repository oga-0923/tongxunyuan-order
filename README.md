# 瞳薰緣美食坊 QRオーダーシステム

## ▶ [開発者画面を開く](https://oga-0923.github.io/tongxunyuan-order/)

お客様と店員の画面を並べて試せる**練習用**です。注文や変更は、お店のデータには届きません。価格と材料は店主の確認前で、経営タブの過去の売上は見本の数字です。

内用(卓上QR)・持ち帰り(スマホ/キオスク)・店側画面を1つにまとめた注文システムです。
Next.js + TypeScript + Tailwind CSS + Supabase。繁體中文・English・日本語。支払いはレジでの現金のみです。

## まず動かしてみる（Supabase 不要）

Node.js 22 以上が必要です。

```bash
npm install
npm run demo
```

- 店側: http://localhost:3000/staff （「デモの店員として入る」を押す）
- お客様: 店側の「卓・QR」で卓を「開始する」→「QRを表示」のURLを開く
- 持ち帰り: http://localhost:3000/takeout　／　呼び出し画面: http://localhost:3000/display

データはメモリ上にあり、再起動で消えます。営業時間外に持ち帰りを試すときは
`DEMO_NOW=2026-12-30T12:00:00+08:00 npm run demo` のように時刻を固定します。
デモモードは開発サーバー専用で、本番ビルドでは動きません。

## Supabase で動かす

1. Supabase で専用プロジェクトを作る（リージョンは台湾に近い東京またはシンガポール）
2. Authentication の設定で、新規登録(Sign up)を無効にする
3. `.env.example` を `.env.local` にコピーして値を入れ、`npm run env:check` で書き間違いを確かめる
4. テーブル・RLS・28品のデータを投入する

   ```bash
   npm run db:setup
   ```

   何度実行しても、変更済みの価格や店主の確認結果は上書きしません。
5. 店員アカウントを作る（パスワードは12文字以上。`.env.local` に `STAFF_EMAIL` と `STAFF_PASSWORD` を一時的に書き、作成後に消す）

   ```bash
   npm run staff:create
   ```
6. Realtime を実物で確認する（開発用プロジェクトで。手順5の2つの値が必要）

   ```bash
   npm run test:realtime
   ```

## 開発者画面

お客様と店員の画面を並べて試せる、練習用の画面です。サーバーも Supabase も使わず、本物の画面・API・SQL をブラウザの中だけで動かします。注文や価格の変更は、お店や本番のデータには届きません。

```bash
npm run dev-screen
```

http://localhost:3212 を開きます。main に push すると、テストに通ったものが上のリンクに数分で反映されます。

| タブ | できること |
|---|---|
| 画面の確認 | お客様と店員を並べて操作。卓の開始、注文、アレルギー、混雑、定休日などをボタンで再現 |
| 経営 | 時間帯・曜日の売上、力を入れる品、採算、浮く時間。**過去の売上は見本の数字** |
| 材料とアレルギー | 制限ごとに、該当する品を一覧で確認 |
| チェックリスト | 全画面と公開前の確認。「直す」をまとめてコピーできる |

- 画面は `dev-screen/`、経営の計算は `src/lib/domain/insights.ts`、見本の売上は `dev-screen/src/sample.ts` です。
- 店側やお客様の画面を直すと、開発者画面にも自動で反映されます。新しい画面を足したら `dev-screen/src/frame.tsx` と `view.tsx` にも足してください。

## Vercel に公開する

[docs/公開手順.md](docs/公開手順.md) の順に進めます。本番用の値は `.env.honban` に入れ、開発用の `.env.local` と混ぜません。

- キオスク端末は、店員でログイン →「設定」→「この端末を持ち帰り注文機にする」
- 個人情報の自動削除は `vercel.json` の Cron が1日1回行います（`CRON_SECRET` が必要）

## テスト

```bash
npm test
```

メモリ内の Postgres に本番と同じSQLを流し、最低注文数・営業時間・土曜定休・食事制限・RLS・注文・チェックリストを確認します。
Realtime だけは実物の Supabase が必要なので `npm run test:realtime` に分けています。

## 仕組み

- **QR**: 印刷するのは `/q/{固定コード}`。卓が開いている間だけ、その回限りの `/t/{トークン}` へ送ります。会計するとトークンは無効です。
  卓を開く前と会計後は、同じQRでメニューの閲覧だけできます。店員が「開始する」を押すと、開いている画面が自動で注文画面に変わります。
- **QRに入るURL**: `NEXT_PUBLIC_SITE_URL` があればそのURL、なければ Vercel では本番のURL、手元では店側画面を開いているURL。`.env.local` の値は同じWi-Fiのスマホで試すためのものです。MacのIPアドレスが変わったら書き換えて、ビルドし直してください。**試用中のQRは印刷しないでください。**
- **権限**: お客様の端末からDBへは直接触れません。必ず Next.js のサーバーを通り、価格・売切・最低数・時刻はDB側で再検証します。店員は本人の権限で RLS を通ります。
- **アレルゲン**: 材料ごとのタグを集計します。「可能性あり」「不明」は必ず該当扱いです。判定は `src/lib/domain/dietary.ts` の1か所だけです。
- **決済の追加**: `src/lib/payments/index.ts` の `PaymentProvider` を実装します。
- **言語の追加**: `src/i18n/index.ts` 冒頭の手順を参照してください。

## よく変える場所

| 変えたいもの | 場所 |
|---|---|
| 価格・売切・写真・持ち帰り可否 | `/staff/menu` |
| 営業時間・ラストオーダー・休業日・店名 | `/staff/settings` |
| 材料・アレルゲン | `/staff/checklist` |
| 画面の文言 | `src/i18n/*.ts` |
| 料理名・キャッチコピー・説明 | Supabase の `menu_item_translations` 表（初期値は `supabase/seed/menu.ts`） |
