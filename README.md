# 🚗 車クイズ

写真に写っている車の **メーカー** と **車名** を4択で当てるWebゲームです。
短い部屋コードを共有するだけで、友達と最大3人で **対戦** または **協力** して遊べます。

- フロントエンド: Next.js(Vercelで公開)
- リアルタイム通信・データベース・画像置き場: Supabase(無料プランで動きます)
- 写真: Wikimedia Commons の自由ライセンス写真 + 自分で用意した写真

## 遊び方

| モード | ルール |
|---|---|
| 対戦 | メーカー正解 100点、車名正解 200点。両方正解なら、早く答えるほど最大 +100点 |
| 協力 | 仲間の選択がリアルタイムで見える。得点はチームの合計。全員が両方正解で +100点 |
| ひとりで練習 | Supabaseなしでも遊べます |

写真は一部を3倍に拡大した状態で出題されます。各プレイヤーは「ヒント」を押すたびに写真を縮小でき
(3倍 → 2倍 → 1.4倍 → 全体)、そのぶん得点が 100% → 75% → 50% → 30% に下がります(早押しボーナスにも適用)。
協力モードではヒントをチームで共有し、だれかが使うと全員の写真が縮小されます。
得点は、各プレイヤーが回答した時点のヒントの段階で計算します。

1問の制限時間は20秒です。全員が回答すると、時間前でも次へ進みます。

## セットアップ

### 1. Supabase

1. [Supabase](https://supabase.com) でプロジェクトを作成します。
2. SQL Editor に [`supabase/schema.sql`](supabase/schema.sql) を貼り付けて実行します。
   作られるものは、`cars` テーブル(だれでも読み取りのみ可能)と画像置き場 `car-images` です。
3. Project Settings → API で次の値を確認します。
   - Project URL
   - anon public key
   - service_role key(秘密の鍵。データ登録スクリプトにだけ使います)

### 2. ローカル環境

```bash
npm install
cp .env.example .env.local   # 値を書き込む
npm run dev                  # http://localhost:3000
```

### 3. 車のデータを用意する

```bash
npm run cars:fetch   # Wikimedia Commons から写真を探して data/cars.json を作る
npm run cars:sql     # data/cars.json から supabase/seed.sql を作る
```

できた `supabase/seed.sql` を、Supabase の SQL Editor に貼り付けて実行すると登録されます(秘密鍵は不要です)。
service_role key を使って直接登録する場合は、`.env.local` に鍵を書いてから `npm run cars:seed` を実行します。

- 写真は `/review` ページで一覧にして確認できます。
- Wikimedia はアクセスが続くと制限がかかります。そのためスクリプトは1台ごとに待ちながら取得し、全体で数分〜十数分かかります。
  社内プロキシなどを通す環境では、`NODE_USE_ENV_PROXY=1 npm run cars:fetch` のように実行してください。

- 出題する車種は [`scripts/car-list.json`](scripts/car-list.json) で増やしたり減らしたりできます。
- 自動で選ばれた写真が不適切な場合(内装やほかの車が写っているなど)は、写真を指定し直せます。
  1. `data/candidates.json` の候補を確認するか、Commons で写真を探します。
  2. `car-list.json` の該当行に `"file": "File:〇〇.jpg"` を追加します。
  3. `npm run cars:fetch -- "Toyota Prius"` のように、その車種だけを取り直します(複数指定も可)。
- 派生車種などを除外したいときは `"exclude": "Cross|Sport"` のように正規表現で指定します。
- Supabase の Table Editor で `enabled` を `false` にすると、その車は出題されなくなります。
- `public/cars.json` は、Supabase が使えないときの予備データです(`cars:fetch` が同じ内容を書き出します)。

### 自分の写真を追加する

```bash
npm run cars:add -- --maker トヨタ --model プリウス --file ./photos/prius.jpg --credit "撮影: 自分"
```

写真は Supabase Storage にアップロードされ、すぐに出題されるようになります。
登録内容は `data/custom-cars.json` にも記録されます。
**自分で撮影した写真など、使う権利のある写真だけを登録してください。**

### 4. Vercel で公開する

1. Vercel で「Add New → Project」を選び、このリポジトリをインポートします。
2. Environment Variables に次の2つを設定します。
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` は **Vercel に設定しないでください**。
3. Deploy を押します。

## 仕組み

- 部屋コードはそのまま Supabase Realtime のチャンネル名になります。部屋用のデータベースのテーブルはありません。
- 参加者は Presence で管理します。参加が早い順に3人までが部屋に入れ、4人目には「満員」と表示されます。
- 最初に入った人が **ホスト** です。ホストが出題・採点・進行を行い、ゲームの状態を全員に配信します。
  ホストが抜けた場合は、次に古い参加者が自動で引き継ぎます。
- 友達同士で遊ぶことを前提にした作りです。不正対策(回答の検証など)はしていません。

## 写真のライセンス

Wikimedia Commons の写真は CC BY / CC BY-SA / CC0 / パブリックドメインのものだけを使います。
撮影者とライセンスは、答え合わせの画面と `/credits` ページに表示されます。
