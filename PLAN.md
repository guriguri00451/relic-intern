# PLAN: カラオケTimes! MVP

仕様: [docs/mvp-spec.md](docs/mvp-spec.md)（実装の正）。統合用ブランチ: `orch/mvp`。

## 前提（人間と合意済み）
- Supabase はクラウドに作成済み。`.env.local` と SQL の適用は人間が行う（ワーカー・指示役は .env を読み書きしない）
- UI の判定: `npm run build` + `npm test` + 指示役が内蔵ブラウザで 375px / 1280px のスクショ確認。E2E は書かない
- デプロイ: 指示役が vercel CLI を導入してデプロイ（ログインは人間）。T-010
- 共通の完成条件 `CHECK` = `npm run lint && npm run build && npm test`（lint は T-001 で用意する eslint 設定のみ）

## 依存関係
```
T-001 ─┬─ T-002 ─┐
       ├─ T-003 ─┼─ T-005 ─┐
       ├─ T-004 ─┘         ├─ T-007 / T-008 / T-009 ─ T-010
       └─────────── T-006 ─┘
```
並列: [T-002, T-003, T-004] → [T-005, T-006] → [T-007, T-008, T-009]

---

### T-001 雛形
- 種類：logic
- やること：Vite + React + TS、Tailwind、shadcn/ui 初期化（button/input/card/label/select/table/chart/sonner 程度）、react-router、Vitest、`src/lib/supabase.ts`（`VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` から client 生成、未設定なら分かるエラー）、`.env.example`、`.gitignore` に `.env*.local`、`vercel.json`（全パスを index.html に rewrite）、プロジェクトの `CLAUDE.md`（セットアップ=`npm install`、CHECK コマンド）。デザイントークン（白ベース・アクセント1色・数字用等幅フォント）を `index.css` に定義
- 触ってよいファイル：リポジトリ直下の設定ファイル群、`src/main.tsx` `src/App.tsx` `src/index.css` `src/lib/supabase.ts` `src/lib/utils.ts` `src/components/ui/*` `CLAUDE.md` `.env.example` `vercel.json`
- 完成の条件：`CHECK` が通る（ダミーテスト1件）
- 依存：なし
- 状態：ready

### T-002 DBスキーマ・RLS（マイグレーションファイルのみ）
- 種類：logic（**権限 → Opus 最終レビュー**）
- やること：仕様のデータモデルどおり `supabase/migrations/<timestamp>_init.sql`（テーブル、index: `scores(user_id, song_title)` 等、RLS 有効化、select/insert/delete ポリシー、sessions のみ update ポリシー。`scores.session_id` が自分の session であることを insert ポリシーで検証）。`src/lib/database.types.ts` に手書きの行型
- 触ってよいファイル：`supabase/**`、`src/lib/database.types.ts`
- 完成の条件：`CHECK` が通る ＋ Opus レビューで指摘なし（適用はしない）
- 依存：T-001
- 状態：pending

### T-003 採点モードマスタ ＋ 擬似判定
- 種類：logic
- やること：`src/lib/scoringModes.ts`（仕様の表の8モード、ブランド・候補機種、ID 定数）、`src/lib/detectScoringMode.ts`（`detectScoringMode(image: File): Promise<DetectionResult>`、約1秒待って擬似結果を返す。差し替えポイントとしてコメント）＋テスト
- 触ってよいファイル：`src/lib/scoringModes.ts` `src/lib/detectScoringMode.ts` `src/lib/*.test.ts`（自分のもの）
- 完成の条件：`CHECK` が通る（モード8件・候補機種・DetectionResult の形をテスト。タイマーは fake timers）
- 依存：T-001
- 状態：pending

### T-004 補正ロジック
- 種類：logic
- やること：`src/lib/correction.ts` に純関数 `modeOffset` / `sessionOffset`（中央値・3曲未満は null=データ不足）/ `effectiveScore` / 曲の自己ベスト判定。入力は `{ sessions, scores }` の配列。仕様「補正ロジック」1〜3をそのまま実装
- 触ってよいファイル：`src/lib/correction.ts` `src/lib/correction.test.ts`
- 完成の条件：`CHECK` が通る。境界値テスト必須：記録0件のモード=0、同曲同モード2件ちょうど/1件、セッション前の記録のみ使う、対象2曲/3曲、偶数件の中央値
- 依存：T-001
- 状態：pending

### T-005 repository
- 種類：logic（**データ削除 → Opus 最終レビュー**）
- やること：`src/lib/repository.ts` に supabase-js 呼び出しを集約（createSession, endSession, getSession, listSessions, addScore, listScores, deleteScore, deleteSession）。エラーは具体的なメッセージで throw。supabase client はモック可能な形で注入しテスト
- 触ってよいファイル：`src/lib/repository.ts` `src/lib/repository.test.ts`
- 完成の条件：`CHECK` が通る（client をモックして主要関数の呼び出し・エラー変換をテスト）
- 依存：T-002, T-003
- 状態：pending

### T-006 認証・ルーティング土台
- 種類：ui（**認証 → Opus 最終レビュー**）
- やること：`AuthProvider`（`src/lib/auth.tsx`、signUp/signIn/signOut/session）、`ProtectedRoute`、`/login` `/signup` 画面、共通レイアウト（ヘッダー・ログアウト、モバイル下部/PC上部ナビ）、サイトマップ全ルートを `App.tsx` に登録し、未実装ページは `src/pages/*` にプレースホルダで作成（後続タスクはそのファイルだけ触る）
- 触ってよいファイル：`src/App.tsx` `src/lib/auth.tsx` `src/components/layout/*` `src/pages/*`（新規作成）
- 完成の条件：`CHECK` が通る
- 見た目の条件：/login, /signup を 375px と 1280px で。未ログインで / → /login にリダイレクト
- 依存：T-001
- 状態：pending

### T-007 来店開始・セッション画面
- 種類：ui
- やること：`/sessions/new`（店舗名任意 → 画像選択 → プレビュー + 判定演出 → モード修正・候補機種選択 → 開始。特殊モードは記録不可表示。画像は破棄）、`/sessions/:id`（曲名+点数追加、曲一覧に素点/実質、終了ボタン、終了後に調子係数の文言・自己ベスト更新表示）
- 触ってよいファイル：`src/pages/SessionNew.tsx` `src/pages/SessionDetail.tsx` `src/components/session/*`
- 完成の条件：`CHECK` が通る
- 見た目の条件：/sessions/new と /sessions/:id を 375px と 1280px で
- 依存：T-004, T-005, T-006
- 状態：pending

### T-008 ダッシュボード
- 種類：ui
- やること：`/`（直近の実質スコア推移グラフ、自己ベスト、直近セッションの調子係数、「来店を始める」ボタン、記録0件の空状態）
- 触ってよいファイル：`src/pages/Dashboard.tsx` `src/components/dashboard/*`
- 完成の条件：`CHECK` が通る
- 見た目の条件：/ を 375px と 1280px で（PCは2カラム）
- 依存：T-004, T-005, T-006
- 状態：pending

### T-009 履歴・曲別推移
- 種類：ui（削除UIあり → repository は T-005 でレビュー済みのため UI 側はレビュー対象外）
- やること：`/history`（全記録一覧、曲名で絞り込み、削除＋確認ダイアログ）、`/songs/:songTitle`（素点と実質の2本線グラフ）
- 触ってよいファイル：`src/pages/History.tsx` `src/pages/SongDetail.tsx` `src/components/history/*`
- 完成の条件：`CHECK` が通る
- 見た目の条件：/history と /songs/<曲名> を 375px と 1280px で
- 依存：T-004, T-005, T-006
- 状態：pending

### T-010 デプロイ（指示役）
- 種類：logic
- やること：vercel CLI を導入し（ログインは人間）、統合ブランチの成果を Vercel にデプロイ。環境変数の設定は人間
- 完成の条件：デプロイ URL で /login が表示され、/history 直アクセスでも 404 にならない
- 依存：T-007, T-008, T-009 と人間の確認
- 状態：pending
