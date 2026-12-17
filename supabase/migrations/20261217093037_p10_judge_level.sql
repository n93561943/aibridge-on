-- P10-J5 온라인 저지 레벨·경험치·랭킹(SPEC 12.2)
--
-- 경험치는 문제마다 처음 ACCEPTED를 받았을 때만 준다(난이도 1~5 → 10/20/40/70/100, lib/judge/level.ts와 같게).
-- judge_solves(해결 기록)·judge_user_stats(회원별 집계 캐시)는 트리거만 쓴다. 회원은 읽기만(본인 것).
-- 랭킹 대상은 다음 마이그레이션(p10_judge_ranking_submitters)에서 "제출 1건 이상"으로 바꾼다.
-- 랭킹·문제별 정답자 수는 닉네임·숫자만 담은 공개 뷰로 보여 준다.

-- ─────────────────────────────────────────────────────────────
-- 난이도별 경험치
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_xp_for_difficulty(p_difficulty int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_difficulty
    when 1 then 10 when 2 then 20 when 3 then 40 when 4 then 70 when 5 then 100
    else 10
  end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 테이블
-- ─────────────────────────────────────────────────────────────
create table public.judge_solves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  problem_id bigint not null references public.judge_problems (id) on delete cascade,
  first_solved_at timestamptz not null default now(),
  xp_awarded int not null check (xp_awarded >= 0),
  submission_id uuid references public.judge_submissions (id) on delete set null,
  primary key (user_id, problem_id)
);

comment on table public.judge_solves is '문제별 첫 해결 기록(경험치 지급 근거). 트리거만 쓴다.';
create index judge_solves_problem_idx on public.judge_solves (problem_id);

create table public.judge_user_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  xp int not null default 0 check (xp >= 0),
  solved_count int not null default 0 check (solved_count >= 0),
  submit_count int not null default 0 check (submit_count >= 0),
  last_solved_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.judge_user_stats is '회원별 경험치·해결 수·제출 수 캐시(랭킹용). 트리거만 쓴다.';
create index judge_user_stats_ranking_idx
  on public.judge_user_stats (xp desc, solved_count desc, last_solved_at)
  where solved_count > 0;

alter table public.judge_solves enable row level security;
alter table public.judge_user_stats enable row level security;
revoke all on public.judge_solves from anon, authenticated;
revoke all on public.judge_user_stats from anon, authenticated;
grant select on public.judge_solves to authenticated;
grant select on public.judge_user_stats to authenticated;

create policy "본인 해결 기록 조회" on public.judge_solves
  for select to authenticated using (user_id = (select auth.uid()));
create policy "관리자 해결 기록 조회" on public.judge_solves
  for select to authenticated using ((select public.is_admin()));
create policy "본인 경험치 조회" on public.judge_user_stats
  for select to authenticated using (user_id = (select auth.uid()));
create policy "관리자 경험치 조회" on public.judge_user_stats
  for select to authenticated using ((select public.is_admin()));

-- ─────────────────────────────────────────────────────────────
-- 이미 있는 제출로 채운다(트리거를 만들기 전에)
-- ─────────────────────────────────────────────────────────────
insert into public.judge_solves (user_id, problem_id, first_solved_at, xp_awarded, submission_id)
select distinct on (s.user_id, s.problem_id)
  s.user_id, s.problem_id, coalesce(s.judged_at, s.created_at),
  public.judge_xp_for_difficulty(p.difficulty), s.id
from public.judge_submissions s
join public.judge_problems p on p.id = s.problem_id
where s.status = 'ACCEPTED'
order by s.user_id, s.problem_id, coalesce(s.judged_at, s.created_at), s.id;

insert into public.judge_user_stats (user_id, xp, solved_count, submit_count, last_solved_at)
select u.user_id, coalesce(v.xp, 0), coalesce(v.solved, 0), u.submits, v.last_solved_at
from (
  select user_id, count(*)::int as submits from public.judge_submissions group by user_id
) u
left join (
  select user_id, sum(xp_awarded)::int as xp, count(*)::int as solved, max(first_solved_at) as last_solved_at
  from public.judge_solves group by user_id
) v using (user_id);

-- ─────────────────────────────────────────────────────────────
-- 트리거: 제출 수, 첫 정답 경험치, 해결 기록 삭제 시 되돌리기
-- (회원 세션·judge_worker 어느 쪽에서 일어나도 집계 표를 쓸 수 있게 security definer)
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_stats_on_submit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.judge_user_stats (user_id, submit_count)
  values (new.user_id, 1)
  on conflict (user_id) do update
  set submit_count = public.judge_user_stats.submit_count + 1, updated_at = now();
  return null;
end;
$$;

create trigger judge_submissions_stats_on_submit
  after insert on public.judge_submissions
  for each row execute function public.judge_stats_on_submit();

create or replace function public.judge_stats_on_accept()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_xp int;
  v_at timestamptz := coalesce(new.judged_at, now());
  v_inserted int;
begin
  if new.status <> 'ACCEPTED' or old.status = 'ACCEPTED' then
    return null;
  end if;

  select public.judge_xp_for_difficulty(p.difficulty) into v_xp
  from public.judge_problems p where p.id = new.problem_id;

  -- 같은 문제를 다시 맞혀도 기록이 이미 있으면 아무것도 하지 않는다(경험치는 첫 정답만).
  insert into public.judge_solves (user_id, problem_id, first_solved_at, xp_awarded, submission_id)
  values (new.user_id, new.problem_id, v_at, coalesce(v_xp, 0), new.id)
  on conflict (user_id, problem_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.judge_user_stats (user_id, xp, solved_count, last_solved_at)
    values (new.user_id, coalesce(v_xp, 0), 1, v_at)
    on conflict (user_id) do update
    set
      xp = public.judge_user_stats.xp + excluded.xp,
      solved_count = public.judge_user_stats.solved_count + 1,
      last_solved_at = excluded.last_solved_at,
      updated_at = now();
  end if;
  return null;
end;
$$;

create trigger judge_submissions_stats_on_accept
  after update of status on public.judge_submissions
  for each row execute function public.judge_stats_on_accept();

-- 해결 기록이 지워지면(문제 삭제 cascade 등) 경험치·해결 수를 되돌린다.
create or replace function public.judge_stats_on_unsolve()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.judge_user_stats
  set
    xp = greatest(xp - old.xp_awarded, 0),
    solved_count = greatest(solved_count - 1, 0),
    last_solved_at = (
      select max(s.first_solved_at) from public.judge_solves s where s.user_id = old.user_id
    ),
    updated_at = now()
  where user_id = old.user_id;
  return null;
end;
$$;

create trigger judge_solves_stats_on_delete
  after delete on public.judge_solves
  for each row execute function public.judge_stats_on_unsolve();

revoke execute on function public.judge_stats_on_submit() from public, anon, authenticated;
revoke execute on function public.judge_stats_on_accept() from public, anon, authenticated;
revoke execute on function public.judge_stats_on_unsolve() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 공개 뷰(소유자 권한으로 읽고 보여 줄 열·행을 여기서 제한)
-- ─────────────────────────────────────────────────────────────
-- 랭킹: 활동 회원(보호자 동의 대기·정지 제외) 중 1문제 이상 푼 사람. 닉네임·숫자만.
-- 순서: 경험치 → 해결 수 → 마지막 해결이 이른 순(먼저 달성한 사람)
create view public.judge_ranking
with (security_invoker = false)
as
select
  rank() over (
    order by st.xp desc, st.solved_count desc, st.last_solved_at asc nulls last
  )::int as rank,
  p.nickname,
  st.xp,
  st.solved_count,
  st.last_solved_at,
  coalesce(st.user_id = (select auth.uid()), false) as is_mine
from public.judge_user_stats st
join public.profiles p on p.id = st.user_id and p.status = 'active'
where st.solved_count > 0;

comment on view public.judge_ranking is '경험치 랭킹 공개 뷰(닉네임·숫자만, 활동 회원만).';

-- 문제별 정답자 수(공개 문제만)
create view public.judge_problem_stats
with (security_invoker = false)
as
select
  p.id as problem_id,
  (select count(*) from public.judge_solves s where s.problem_id = p.id)::int as solver_count
from public.judge_problems p
where p.is_public;

comment on view public.judge_problem_stats is '공개 문제별 정답자 수.';

revoke all on public.judge_ranking from anon, authenticated;
revoke all on public.judge_problem_stats from anon, authenticated;
grant select on public.judge_ranking to anon, authenticated;
grant select on public.judge_problem_stats to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 레벨 기준표(site_settings): 레벨 n이 되는 데 필요한 누적 경험치 배열. 첫 값은 0(Lv.1).
-- 관리자가 /admin/settings에서 바꾼다. 화면·헤더에 쓰므로 공개 설정으로 읽게 한다.
-- ─────────────────────────────────────────────────────────────
insert into public.site_settings (key, value) values
  ('judge_level_thresholds', '[0, 30, 80, 160, 300, 500, 800, 1200, 1800, 2600]'::jsonb)
on conflict (key) do nothing;

alter table public.site_settings add constraint site_settings_judge_level_thresholds check (
  key <> 'judge_level_thresholds' or jsonb_typeof(value) = 'array'
);

alter policy "공개 설정 조회" on public.site_settings
  using (key in ('online_judge_problem_url', 'home_hero_text', 'contact_email', 'judge_level_thresholds'));
