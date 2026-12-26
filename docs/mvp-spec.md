# カラオケTimes! MVP仕様（1時間・本日デプロイ版）

元資料: [spec.md](./spec.md) / [problem1.md](./problem1.md)。本書が実装の正とする。

## スコープ

**作る**: メール認証 / 来店（セッション）記録 / 写真からの読み取り（Claude） / 実質スコア算出 / ダッシュボード / 履歴・曲別推移 / レスポンシブ / Vercelデプロイ

**作らない**: 機種横断の偏差値、画像保存、SNS・共有、Googleログイン、記録の編集（削除のみ）、プロフィール、PWA

## 技術スタック

| 用途 | 採用 |
|---|---|
| ビルド | Vite + React + TypeScript（bolt.new のデフォルト構成と同じ） |
| UI | Tailwind CSS + shadcn/ui、グラフは Recharts（shadcn chart） |
| ルーティング | react-router |
| BaaS | Supabase（Auth: メール+パスワード、確認メールOFF / Postgres + RLS） |
| デプロイ | Vercel（SPAなので全パスを `index.html` にrewrite） |
| テスト | Vitest（補正ロジックのみ） |

環境変数: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`（`.env.local`、コミットしない）

## サイトマップ

```
/login, /signup        認証
/                      ダッシュボード（直近の実質スコア推移・自己ベスト・直近セッションの調子係数・「来店を始める」）
/sessions/new          来店開始（店舗名任意 → 採点画面を撮影 → 読み取り → モード・機種を確認・修正して開始）
/sessions/:id          進行中: 曲名+点数の追加フォーム（モード・機種は引き継ぎ）、曲一覧、終了ボタン
                       終了後: 曲一覧（素点/実質）と「今日は -1.5点 出にくい日」表示
/history               全記録一覧（曲名で絞り込み、削除）
/songs/:songTitle      曲別推移グラフ（素点と実質スコアの2本線）
```

認証が必要なのは `/login` `/signup` 以外の全ページ。

## ブランド → 機種 → 採点モード

点数の出方を決めるのは採点モードなので、**補正のキーは採点モード**。機種は記録用の任意項目。
写真から採点モードはほぼ確定できるが、機種は候補までしか絞れないため、判定結果は「確定モード」と「候補機種」を分けて持つ。

| ブランド | 採点モード（MVP対象） | 候補機種 |
|---|---|---|
| DAM | 精密採点Ai Heart | LIVE DAM WAO! |
| DAM | 精密採点Ai | LIVE DAM AiR / Ai |
| DAM | 精密採点DX-G | LIVE DAM AiR / Ai / STADIUM STAGE / STADIUM |
| DAM | 精密採点DX | LIVE DAM |
| JOYSOUND | 分析採点AI+ | X1 GOLD / X1 / X1 RED |
| JOYSOUND | 分析採点AI | MAX GO |
| JOYSOUND | 分析採点マスター | X1 GOLD / X1 / MAX GO / MAX2 / MAX / 響II / 響 |
| JOYSOUND | 全国採点グランプリ | X1 GOLD / X1 / MAX GO |

- 全国採点グランプリは採点方式は分析採点と同じだが記録条件が違うため、独立したモードとして扱う（補正上も混ぜない）
- 対象外（選択肢に出さない）: 精密採点NIGHT・コラボ・DXデュエット・DXミリオン（積算で万点級）、シンプル採点、激辛、分析採点Ⅲ（f1/fR）など
- マスターデータは `src/lib/scoringModes.ts` に定数で持つ（DBテーブル化は不要）

## 写真の読み取り（Claude）

- 採点画面の写真1枚から「採点モード・曲名・点数」を読み取る。`src/lib/scoreImageAnalysis.ts` の `analyzeScoreImage(image: File)` → Edge Function `analyze-score-image` → Claude（`claude-haiku-5-5`）
  - 実写真16枚での実測（2026-12-26）: 点数 16/16、曲名 15/16（外した1枚は予約曲のポップアップが曲名欄に重なっていた）、約0.07円/回・2〜6秒
  - DAM はモード名が画面に出ないことが多く、最初は精密採点Ai を全て Ai Heart と誤判定した。プロンプトに見分け方（ハートボーナス・6角形レーダー ↔ Ai感性ボーナス・5角形）を足して 7/7
  - 端末内 OCR（tesseract.js）も試したが、自動入力できたのは点数だけで 7/16、曲名は読めず、対応モードごとに作り込みが要るため不採用
- 1ユーザー1日50回まで（日本時間で区切る）。`consume_image_analysis_quota()` を Claude を呼ぶ前に Edge Function から呼ぶ。上限に達したら 429 で手入力を促す
- 来店開始: 1曲目の写真で採点モードを仮決定（ユーザーが修正・候補機種を任意選択）。読み取った曲名・点数はセッション画面の入力欄に引き継ぐ。`unsupported`（対象外モード）なら「補正対象外のモードです」と表示して記録させない。読み取り失敗時も手動でモードを選べば開始できる
- セッション画面: 「写真から読み取る」で曲名・点数を入力欄に入れ、ユーザーが確認して追加。セッションと違うモードの写真なら警告
- 画像はクライアントで長辺 1568px の JPEG に縮小して送るだけで、保存しない
- `ANTHROPIC_API_KEY` は Supabase の secrets（`supabase secrets set`）。Edge Function は JWT 必須（ログインユーザーのみ）

## 補正ロジック（クライアント側で毎回計算、DBには保存しない）

記録が増えるたびに過去の補正値も変わるため、保存せず都度計算する。

1. **モード補正** `modeOffset`
   - その曲をそのモードで歌った記録が2件以上 → `その曲のそのモードでの平均 − その曲の全モードでの平均`
   - 足りない → `そのモードでの全曲平均 − 全記録の平均`
   - 記録が1件もないモードは 0
2. **セッション補正（今日の調子係数）** `sessionOffset`
   - セッション内の各曲について `(素点 − モード補正) − その曲の過去平均`
   - 「過去平均」は**そのセッションより前**の記録のみ（同セッションを含めると自分自身で打ち消し合うため）。過去記録がない曲は除外
   - 対象曲が3曲以上なら中央値、未満なら 0（「データ不足」と表示）
3. **実質スコア** = `素点 − modeOffset − sessionOffset`

表示文言例: 調子係数 -1.5 →「今日は全体的に 1.5点 出にくい日」。実質スコアが曲の自己ベストを超えたら「補正込みで自己ベスト更新！」

## データモデル

```sql
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) default auth.uid(),
  brand text not null,            -- 'dam' | 'joysound'
  scoring_mode text not null,     -- scoringModes.ts のID（補正キー）
  machine_model text,             -- 候補機種から任意選択
  store_name text,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create table scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) default auth.uid(),
  session_id uuid not null references sessions(id) on delete cascade,
  song_title text not null check (char_length(song_title) between 1 and 100),
  raw_score numeric(6,3) not null check (raw_score between 0 and 100),
  sung_at timestamptz not null default now()
);
```

RLS: 両テーブルとも `user_id = auth.uid()` の行のみ select/insert/delete 可。`sessions` のみ update 可（`ended_at` 用）。

データアクセスは `src/lib/repository.ts` に集約し、画面から supabase-js を直接呼ばない。

## デザイン

スポーツ記録アプリ風。白ベース、数字とグラフが主役（点数は等幅の大きい数字）、アクセント1色。モバイル（店内で片手入力）を第一に、PCでは2カラム。

## タイムライン（60分）

| 分 | 作業 |
|---|---|
| 0–10 | Vite/Tailwind/shadcn 雛形、Supabase スキーマ・RLS、認証画面 |
| 10–25 | 来店開始（写真読み取り）・曲追加・終了 |
| 25–40 | 補正ロジック（Vitest）＋ダッシュボード |
| 40–50 | 履歴・曲別推移 |
| 50–60 | レスポンシブ調整、Vercel デプロイ |

遅れたら `/songs/:songTitle` → ダッシュボードのグラフ の順に削る。
