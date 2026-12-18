-- P10-J6 보완: 비회원이 볼 때 is_mine이 null로 나오던 것을 false로(auth.uid()가 null).

create or replace function public.judge_contest_scoreboard(p_contest_id bigint)
returns table (
  user_key text,
  nickname text,
  is_mine boolean,
  label text,
  status text,
  submitted_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select * from public.judge_contests
    where id = p_contest_id and public.judge_can_view_contest_problems(id)
  ),
  members as (
    select cp.user_id from public.judge_contest_participants cp join c on c.id = cp.contest_id
    union
    select s.user_id from public.judge_submissions s join c on c.id = s.contest_id
    join public.profiles pf on pf.id = s.user_id
    where pf.role <> 'admin'
      or exists (
        select 1 from public.judge_contest_participants cp
        where cp.contest_id = c.id and cp.user_id = s.user_id
      )
  )
  select
    md5(p_contest_id::text || ':' || m.user_id::text),
    pf.nickname,
    coalesce(m.user_id = auth.uid(), false),
    cp.label,
    s.status::text,
    s.created_at
  from members m
  join public.profiles pf on pf.id = m.user_id
  cross join c
  left join public.judge_submissions s
    on s.contest_id = c.id and s.user_id = m.user_id
    and s.created_at >= c.start_at and s.created_at < c.end_at
  left join public.judge_contest_problems cp
    on cp.contest_id = c.id and cp.problem_id = s.problem_id;
$$;
