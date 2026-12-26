# relic-intern

## ブランチと CI/CD

| ブランチ | 役割 | デプロイ |
|---|---|---|
| `main` | 開発（作業ブランチからの PR でマージ） | Vercel Preview |
| `publish` | 本番（`main` からの PR のみ） | Vercel Production + Supabase（`.github/workflows/deploy-supabase.yml`） |

- 両ブランチとも直接 push・force push・削除は禁止（GitHub Rulesets）。マージには CI（`check`）の成功が必要
- Supabase デプロイには GitHub の `production` Environment に Secrets `SUPABASE_ACCESS_TOKEN` / `SUPABASE_DB_PASSWORD` と Variable `SUPABASE_PROJECT_ID` が必要
