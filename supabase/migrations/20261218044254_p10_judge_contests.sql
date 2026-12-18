-- P10-J6 온라인 저지 대회(SPEC F-16): 대회·대회 문제·참가자, 접근·제출 규칙(RLS), 제출 현황 공개 시점,
-- 스코어보드 원자료 함수. 스코어보드 계산 자체는 lib/judge/scoreboard.ts(순수 함수)가 한다.
--
-- 접근 규칙
--   공개 대회: 누구나 본다. 비공개 대회: 참가자·관리자만(그 외에는 행이 안 보임 → 화면 404).
--   대회 문제 목록·문제 본문·예제: 대회가 시작된 뒤에만(관리자는 언제나).
--   제출: 활동 회원이 대회 시간 안(start_at <= now < end_at)에, 그 대회의 문제에만, 접근 권한이 있을 때.
--   진행 중 대회 제출은 제출 현황에서 숨기고(본인 것은 보임), 공개 대회가 끝나면 공개한다.

-- ─────────────────────────────────────────────────────────────
-- 테이블
-- ─────────────────────────────────────────────────────────────
create table public.judge_contests (
  id bigint generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 20000),
  start_at timestamptz not null,
  end_at timestamptz not null,
  is_public boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint judge_contests_period check (end_at > start_at),
  constraint judge_contests_max_length check (end_at - start_at <= interval '31 days')
);

comment on table public.judge_contests is '온라인 저지 대회(ICPC 방식). 비공개 대회는 참가자·관리자만.';
create index judge_contests_start_idx on public.judge_contests (start_at desc);

create trigger judge_contests_set_updated_at
  before update on public.judge_contests
  for each row execute function public.set_updated_at();

create table public.judge_contest_problems (
  contest_id bigint not null references public.judge_contests (id) on delete cascade,
  -- 대회에 들어간 문제는 지울 수 없다(F-14)
  problem_id bigint not null references public.judge_problems (id) on delete restrict,
  label text not null check (label ~ '^[A-Z][0-9]?$'),
  sort_order int not null default 0,
  primary key (contest_id, label),
  unique (contest_id, problem_id)
);

comment on table public.judge_contest_problems is '대회 문제(라벨 A, B, …).';
create index judge_contest_problems_problem_idx on public.judge_contest_problems (problem_id);

create table public.judge_contest_participants (
  contest_id bigint not null references public.judge_contests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (contest_id, user_id)
);

comment on table public.judge_contest_participants is '대회 참가자(비공개 대회 접근 권한). 관리자가 등록한다.';
create index judge_contest_participants_user_idx on public.judge_contest_participants (user_id);

-- 제출 기록이 있는 대회는 지울 수 없다(회원 기록 보호)
alter table public.judge_submissions
  add constraint judge_submissions_contest_id_fkey
  foreign key (contest_id) references public.judge_contests (id) on delete restrict;
create index judge_submissions_contest_idx on public.judge_submissions (contest_id, created_at)
  where contest_id is not null;

-- ─────────────────────────────────────────────────────────────
-- 권한 도우미(security definer: 참가자 표 RLS를 거치지 않고 판단만 돌려준다)
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_is_contest_participant(p_contest_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.judge_contest_participants cp
    where cp.contest_id = p_contest_id and cp.user_id = auth.uid()
  );
$$;

-- 대회를 볼 수 있는가: 공개 대회, 관리자, 참가자
create or replace function public.judge_can_access_contest(p_contest_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.judge_contests c
    where c.id = p_contest_id
      and (c.is_public or public.is_admin() or public.judge_is_contest_participant(c.id))
  );
$$;

-- 대회 문제를 볼 수 있는가: 접근 가능 + (시작됨 또는 관리자)
create or replace function public.judge_can_view_contest_problems(p_contest_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.judge_can_access_contest(p_contest_id)
    and (
      public.is_admin()
      or exists (select 1 from public.judge_contests c where c.id = p_contest_id and c.start_at <= now())
    );
$$;

-- 문제가 "볼 수 있는 대회"를 통해 보이는가(비공개 대회 전용 문제 본문·예제 열람용)
create or replace function public.judge_problem_visible_via_contest(p_problem_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.judge_contest_problems cp
    join public.judge_contests c on c.id = cp.contest_id
    where cp.problem_id = p_problem_id
      and c.start_at <= now()
      and (c.is_public or public.judge_is_contest_participant(c.id))
  );
$$;

-- 대회 제출 가능: 대회 시간 안 + 그 대회의 문제 + 접근 권한(공개·참가자·관리자)
create or replace function public.judge_can_submit_contest(p_contest_id bigint, p_problem_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.judge_contests c
    join public.judge_contest_problems cp on cp.contest_id = c.id and cp.problem_id = p_problem_id
    where c.id = p_contest_id
      and c.start_at <= now() and now() < c.end_at
      and (c.is_public or public.is_admin() or public.judge_is_contest_participant(c.id))
  );
$$;

revoke execute on function public.judge_is_contest_participant(bigint) from public;
revoke execute on function public.judge_can_access_contest(bigint) from public;
revoke execute on function public.judge_can_view_contest_problems(bigint) from public;
revoke execute on function public.judge_problem_visible_via_contest(bigint) from public;
revoke execute on function public.judge_can_submit_contest(bigint, bigint) from public;
grant execute on function public.judge_is_contest_participant(bigint) to anon, authenticated;
grant execute on function public.judge_can_access_contest(bigint) to anon, authenticated;
grant execute on function public.judge_can_view_contest_problems(bigint) to anon, authenticated;
grant execute on function public.judge_problem_visible_via_contest(bigint) to anon, authenticated;
grant execute on function public.judge_can_submit_contest(bigint, bigint) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────────────────────
alter table public.judge_contests enable row level security;
alter table public.judge_contest_problems enable row level security;
alter table public.judge_contest_participants enable row level security;

revoke all on public.judge_contests from anon, authenticated;
revoke all on public.judge_contest_problems from anon, authenticated;
revoke all on public.judge_contest_participants from anon, authenticated;
grant select on public.judge_contests to anon, authenticated;
grant insert (title, description, start_at, end_at, is_public),
  update (title, description, start_at, end_at, is_public), delete
  on public.judge_contests to authenticated;
grant select on public.judge_contest_problems to anon, authenticated;
-- 문제 바꿔 끼우기는 막는다(스코어보드가 꼬이지 않게). 라벨·순서만 고치고, 문제는 빼고 다시 넣는다.
grant insert (contest_id, problem_id, label, sort_order), update (label, sort_order), delete
  on public.judge_contest_problems to authenticated;
grant select, insert (contest_id, user_id), delete on public.judge_contest_participants to authenticated;

create policy "대회 조회" on public.judge_contests
  for select to anon, authenticated
  using (is_public or (select public.is_admin()) or public.judge_is_contest_participant(id));
create policy "관리자 대회 추가" on public.judge_contests
  for insert to authenticated with check ((select public.is_admin()));
create policy "관리자 대회 수정" on public.judge_contests
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "관리자 대회 삭제" on public.judge_contests
  for delete to authenticated using ((select public.is_admin()));

create policy "대회 문제 조회" on public.judge_contest_problems
  for select to anon, authenticated
  using (public.judge_can_view_contest_problems(contest_id));
create policy "관리자 대회 문제 추가" on public.judge_contest_problems
  for insert to authenticated with check ((select public.is_admin()));
create policy "관리자 대회 문제 수정" on public.judge_contest_problems
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "관리자 대회 문제 삭제" on public.judge_contest_problems
  for delete to authenticated using ((select public.is_admin()));

create policy "본인 참가 조회" on public.judge_contest_participants
  for select to authenticated using (user_id = (select auth.uid()));
create policy "관리자 참가자 조회" on public.judge_contest_participants
  for select to authenticated using ((select public.is_admin()));
create policy "관리자 참가자 추가" on public.judge_contest_participants
  for insert to authenticated with check ((select public.is_admin()));
create policy "관리자 참가자 삭제" on public.judge_contest_participants
  for delete to authenticated using ((select public.is_admin()));

-- 대회 전용(비공개) 문제: 볼 수 있는 대회가 시작되면 본문·예제를 읽을 수 있다.
create policy "대회 문제 본문 조회" on public.judge_problems
  for select to anon, authenticated
  using (public.judge_problem_visible_via_contest(id));
create policy "대회 문제 예제 조회" on public.judge_test_cases
  for select to anon, authenticated
  using (is_sample and public.judge_problem_visible_via_contest(problem_id));

-- ─────────────────────────────────────────────────────────────
-- 삭제 보호
-- ─────────────────────────────────────────────────────────────
-- 문제 삭제: 대회에 들어 있으면(외래 키보다 먼저) 한국어로 알려 준다. 제출 기록 검사는 J4 그대로.
create or replace function public.guard_judge_problem_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if exists (select 1 from public.judge_contest_problems cp where cp.problem_id = old.id) then
      raise exception '대회에 들어 있는 문제는 삭제할 수 없습니다. 먼저 대회에서 빼 주세요.'
        using errcode = '23503';
    end if;
    if exists (select 1 from public.judge_submissions s where s.problem_id = old.id) then
      raise exception '제출 기록이 있는 문제는 삭제할 수 없습니다. 대신 비공개로 바꿔 주세요.'
        using errcode = '23503';
    end if;
  end if;
  return old;
end;
$$;

-- 대회 삭제: 제출 기록이 있으면 한국어로 알려 준다(외래 키 restrict가 최종 방어).
create or replace function public.guard_judge_contest_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
    and exists (select 1 from public.judge_submissions s where s.contest_id = old.id) then
    raise exception '제출 기록이 있는 대회는 삭제할 수 없습니다. 대신 비공개로 바꿔 주세요.'
      using errcode = '23503';
  end if;
  return old;
end;
$$;

create trigger judge_contests_guard_delete
  before delete on public.judge_contests
  for each row execute function public.guard_judge_contest_delete();

-- 대회 문제 빼기: 그 대회에서 그 문제로 낸 제출이 있으면 막는다(스코어보드 보호).
create or replace function public.guard_judge_contest_problem_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.judge_submissions s
    where s.contest_id = old.contest_id and s.problem_id = old.problem_id
  ) then
    raise exception '이 대회에서 제출 기록이 있는 문제는 뺄 수 없습니다.' using errcode = '23503';
  end if;
  return old;
end;
$$;

create trigger judge_contest_problems_guard_delete
  before delete on public.judge_contest_problems
  for each row execute function public.guard_judge_contest_problem_delete();

-- ─────────────────────────────────────────────────────────────
-- 제출: 대회 제출을 연다(J3 정책 교체). contest_id 컬럼도 넣을 수 있게 한다.
-- ─────────────────────────────────────────────────────────────
grant insert (contest_id) on public.judge_submissions to authenticated;

drop policy "활동 회원 제출" on public.judge_submissions;
create policy "활동 회원 제출" on public.judge_submissions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_active_member())
    and (
      (
        contest_id is null
        and exists (
          select 1 from public.judge_problems p
          where p.id = problem_id and (p.is_public or (select public.is_admin()))
        )
      )
      or (contest_id is not null and public.judge_can_submit_contest(contest_id, problem_id))
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 제출 현황 공개 뷰: 끝난 공개 대회의 제출을 공개하고, 본인 제출은 대회 중에도 보인다.
-- (열은 J3과 같고 contest_id를 맨 뒤에 더한다)
-- ─────────────────────────────────────────────────────────────
create or replace view public.judge_submissions_public
with (security_invoker = false)
as
select
  s.id,
  s.problem_id,
  pr.title as problem_title,
  p.nickname,
  s.language,
  s.status,
  s.time_ms,
  s.memory_kb,
  octet_length(s.source_code) as code_bytes,
  s.created_at,
  s.judged_at,
  coalesce(s.user_id = (select auth.uid()), false) as is_mine,
  s.contest_id
from public.judge_submissions s
join public.judge_problems pr on pr.id = s.problem_id
join public.profiles p on p.id = s.user_id
left join public.judge_contests c on c.id = s.contest_id
where
  s.user_id = (select auth.uid())
  or (
    pr.is_public
    and (s.contest_id is null or (c.is_public and c.end_at <= now()))
  );

comment on view public.judge_submissions_public is
  '제출 현황 공개 뷰. 소스 코드·오류 메시지·user_id 제외. 공개 문제의 일반 제출과 끝난 공개 대회 제출, 그리고 본인 제출.';

-- ─────────────────────────────────────────────────────────────
-- 스코어보드 원자료: 닉네임·라벨·결과·제출 시각만(소스·user_id 없음).
-- user_key는 대회마다 다른 해시라 다른 대회·화면의 회원과 이어 볼 수 없다.
-- 비공개 대회는 참가자 전원(제출 0건 포함), 공개 대회는 제출한 회원. 참가자가 아닌 관리자의 시험 제출은 뺀다.
-- 접근 권한이 없거나 시작 전이면(관리자 제외) 빈 결과.
-- ─────────────────────────────────────────────────────────────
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
    m.user_id = auth.uid(),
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

revoke execute on function public.judge_contest_scoreboard(bigint) from public;
grant execute on function public.judge_contest_scoreboard(bigint) to anon, authenticated;
