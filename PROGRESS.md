# PROGRESS

統合ブランチ: `orch/mvp`

| 日時 | タスク | 担当 | 段階 | 結果 | メモ |
|---|---|---|---|---|---|
| 2026-12-26 | T-001 雛形 | Sonnet | 第1 | completed | lint=eslint+typescript-eslint, TS ~5.9 固定 |
| 2026-12-26 | T-003 モードマスタ | Sonnet | 第1 | completed | 16テスト |
| 2026-12-26 | T-004 補正ロジック | Sonnet | 第1 | completed | 過去平均は素点の平均（仕様どおり）。同セッション同曲複数回は1曲扱い。毎回再計算のO(n²)は記録増で要注意 |
| 2026-12-26 | T-002 スキーマ・RLS | Sonnet+Opusレビュー | 第1+最終レビュー | completed | Opus: OK。任意指摘は下記 |

## T-002 Opus 指摘（未対応・人間が SQL 適用前に判断）
- [SHOULD] sessions の update が ended_at 以外も書き換え可 → `revoke update on sessions from authenticated; grant update (ended_at) on sessions to authenticated;`
- [SHOULD] brand に check 制約なし → `check (brand in ('dam','joysound'))`、`check (ended_at is null or ended_at >= started_at)`
- [COULD] user_id の FK に `on delete cascade` なし
- [COULD] scores.user_id と session の user_id 一致を複合 FK で保証
- [NIT] ポリシーの `auth.uid()` を `(select auth.uid())` に
| 2026-12-26 | T-005 repository | Sonnet+Opusレビュー | 第1+最終 | completed | Opus要修正(MUST2件)→修正→マージ。再レビューは指示役が差分確認で代替 |
| 2026-12-26 | T-006 認証 | Sonnet+Opusレビュー | 第1+第2 | completed | /login 375/1280px OK。確認メールON時の案内・catch-all追加 |
| 2026-12-26 | T-008 ダッシュボード | Sonnet | 第1 | needs-human-review | 実Supabaseが無く第2段階(スクショ)不可。人間が / を確認 |
| 2026-12-26 | T-009 履歴・曲別推移 | Sonnet | 第1 | needs-human-review | 指示役の仕様ミス(useParamsは既にデコード済み)で二重デコード→修正済み。削除はwindow.confirm。一覧はカード形式のみ |
| 2026-12-26 | T-007 来店開始・セッション | Sonnet | 第1 | needs-human-review | native select 採用。実Supabase無しで第2段階不可 |
| 2026-12-26 | T-011 harden.sql | Sonnet | 第1(指示役がSQL確認) | completed | Opus指摘のSHOULD2件を別マイグレーションに。人間が init→harden の順に適用 |
