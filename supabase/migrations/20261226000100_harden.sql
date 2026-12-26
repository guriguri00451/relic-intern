-- init.sql 適用後に1回だけ実行する（冪等ではない）

-- 1. sessions の UPDATE を ended_at 列だけに制限する。
--    RLS は行単位の制御なので、列まで絞らないと本人が brand / started_at / user_id 等を
--    自由に書き換えられてしまう（記録の改ざん）。
revoke update on public.sessions from anon;
revoke update on public.sessions from authenticated;
grant update (ended_at) on public.sessions to authenticated;

-- 2. brand を既知の値に限定する。アプリの Brand 型（dam | joysound）と DB の値がずれるのを防ぐ。
alter table public.sessions
  add constraint sessions_brand_check check (brand in ('dam', 'joysound'));

-- 3. 終了時刻が開始時刻より前になる矛盾データを防ぐ（null = 進行中は許可）。
alter table public.sessions
  add constraint sessions_ended_at_after_started_at_check
  check (ended_at is null or ended_at >= started_at);

-- 適用後の確認用 SQL:
-- select grantee, privilege_type, column_name from information_schema.column_privileges
--   where table_schema='public' and table_name='sessions' and privilege_type='UPDATE';
--   -- 期待: authenticated / ended_at のみ
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid='public.sessions'::regclass and contype='c';
