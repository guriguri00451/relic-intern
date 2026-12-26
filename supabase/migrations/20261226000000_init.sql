create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) default auth.uid(),
  brand text not null,            -- 'dam' | 'joysound'
  scoring_mode text not null,     -- scoringModes.ts のID（補正キー）
  machine_model text,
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

create index sessions_user_id_started_at_idx on sessions (user_id, started_at desc);
create index scores_user_id_song_title_idx on scores (user_id, song_title);
create index scores_session_id_idx on scores (session_id);

alter table sessions enable row level security;
alter table scores enable row level security;

-- sessions: 自分の行のみ参照
create policy sessions_select_own on sessions
  for select to authenticated
  using (user_id = auth.uid());

-- sessions: 自分名義でのみ作成
create policy sessions_insert_own on sessions
  for insert to authenticated
  with check (user_id = auth.uid());

-- sessions: 自分の行のみ更新（ended_at 用）。with check で user_id の付け替えを防ぐ
create policy sessions_update_own on sessions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- sessions: 自分の行のみ削除（scores は on delete cascade で連鎖削除）
create policy sessions_delete_own on sessions
  for delete to authenticated
  using (user_id = auth.uid());

-- scores: 自分の行のみ参照
create policy scores_select_own on scores
  for select to authenticated
  using (user_id = auth.uid());

-- scores: 自分名義、かつ紐付け先 session が自分のものである場合のみ作成
-- （他人のセッションに行を紐付けられないようにする）
create policy scores_insert_own on scores
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from sessions s
      where s.id = scores.session_id and s.user_id = auth.uid()
    )
  );

-- scores: 自分の行のみ削除
create policy scores_delete_own on scores
  for delete to authenticated
  using (user_id = auth.uid());
