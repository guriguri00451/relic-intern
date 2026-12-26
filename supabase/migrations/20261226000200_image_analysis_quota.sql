-- 写真読み取り（Edge Function analyze-score-image → Claude）の1日あたり回数上限。
-- 普通の使い方（1回の来店で10〜20曲）では届かない値にして、悪用やバグによる連打で
-- API 料金が膨らむのだけを止める。日付の区切りは日本時間。

create table public.image_analysis_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  count integer not null check (count >= 0),
  primary key (user_id, usage_date)
);

-- ポリシーを作らない＝ユーザーは直接読み書きできない。増やすのは下の関数だけ
alter table public.image_analysis_usage enable row level security;

-- 上限未満なら回数を1増やして true、上限に達していれば false を返す。
-- 「数えて比べて増やす」を1文で行うので、同時に呼ばれても上限を超えない。
-- 上限値を引数にしないのは、ユーザーがこの関数を直接呼んで上限を書き換えられないようにするため
-- （直接呼ばれても自分の残り回数が減るだけで、上限の回避にはならない）
create function public.consume_image_analysis_quota()
returns boolean
language sql
security definer
set search_path = ''
as $$
  with consumed as (
    insert into public.image_analysis_usage as usage (user_id, usage_date, count)
    values (auth.uid(), (now() at time zone 'Asia/Tokyo')::date, 1)
    on conflict (user_id, usage_date) do update
      set count = usage.count + 1
      where usage.count < 50
    returning 1
  )
  select exists (select 1 from consumed)
$$;

revoke execute on function public.consume_image_analysis_quota() from public, anon;
grant execute on function public.consume_image_analysis_quota() to authenticated;
