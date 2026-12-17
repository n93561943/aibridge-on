-- P10-J3 온라인 저지 제출(SPEC F-13): 회원 제출 권한, 관리 항목 고정·10초 제한 트리거, 제출 현황 공개 뷰
--
-- 권한 3중 검사: 화면(제출 폼은 활동 회원에게만) + Server Action(getActiveMember·입력 검사) + DB(아래 RLS·트리거)

-- ─────────────────────────────────────────────────────────────
-- 제출 insert: 활동 회원(보호자 동의 대기·정지 제외)이 볼 수 있는 문제에만. 대회 제출은 J6에서 연다.
-- 회원이 직접 넣을 수 있는 컬럼은 문제·언어·소스 코드뿐이다(결과·작성자 컬럼은 트리거가 정한다).
-- ─────────────────────────────────────────────────────────────
grant insert (problem_id, language, source_code) on public.judge_submissions to authenticated;

create policy "활동 회원 제출" on public.judge_submissions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_active_member())
    and contest_id is null
    and exists (
      select 1 from public.judge_problems p
      where p.id = problem_id and (p.is_public or (select public.is_admin()))
    )
  );

create or replace function public.guard_judge_submission_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service role(테스트·관리 작업)·judge_worker는 건드리지 않는다.
  if current_user <> 'authenticated' then
    return new;
  end if;

  new.user_id := auth.uid();
  new.status := 'PENDING';
  new.time_ms := null;
  new.memory_kb := null;
  new.error_message := null;
  new.judged_at := null;
  new.claimed_at := null;
  new.judge_attempts := 0;
  new.created_at := now();

  -- 도배 방지: 회원당 10초에 1번(관리자 제외). 동시에 여러 번 보내도 한 건씩 검사하도록 회원별로 잠근다.
  if not public.is_admin() then
    perform pg_advisory_xact_lock(hashtextextended('judge_submit:' || auth.uid()::text, 0));
    if exists (
      select 1 from public.judge_submissions s
      where s.user_id = auth.uid() and s.created_at > now() - interval '10 seconds'
    ) then
      raise exception '제출은 10초에 1번만 할 수 있습니다. 잠시 후 다시 시도해 주세요.'
        using errcode = 'P0429';
    end if;
  end if;

  return new;
end;
$$;

create trigger judge_submissions_guard_insert
  before insert on public.judge_submissions
  for each row execute function public.guard_judge_submission_insert();

-- ─────────────────────────────────────────────────────────────
-- judge_submissions_public: 제출 현황(누구나). 소스 코드·오류 메시지·작성자 id는 빼고 닉네임만 보인다.
-- 비공개 문제와 대회 제출(contest_id 있음)은 뺀다. 대회가 끝난 제출 공개는 J6에서 이 뷰를 고친다.
-- 원본 표는 본인·관리자만 읽으므로(RLS) 뷰는 소유자 권한(security_invoker = false)으로 읽고,
-- 보여 줄 행·열을 여기서 직접 제한한다.
-- ─────────────────────────────────────────────────────────────
create view public.judge_submissions_public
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
  coalesce(s.user_id = (select auth.uid()), false) as is_mine
from public.judge_submissions s
join public.judge_problems pr on pr.id = s.problem_id and pr.is_public
join public.profiles p on p.id = s.user_id
where s.contest_id is null;

comment on view public.judge_submissions_public is
  '제출 현황 공개 뷰. 소스 코드·오류 메시지·user_id 제외, 공개 문제·대회 밖 제출만.';

revoke all on public.judge_submissions_public from anon, authenticated;
grant select on public.judge_submissions_public to anon, authenticated;

create index judge_submissions_recent_idx on public.judge_submissions (created_at desc)
  where contest_id is null;
