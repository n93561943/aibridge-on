-- P10-J2 온라인 저지 채점 워커(SPEC 12.1): 워커 전용 역할, 큐 함수(가져오기·결과 저장·복구), 하트비트
--
-- 워커는 VPS에서 Postgres 역할 judge_worker로 접속한다(service role 키를 두지 않는다).
-- judge_worker는 테이블 권한이 전혀 없고, 아래 security definer 함수 4개만 실행할 수 있다.
-- 비밀번호는 마이그레이션에 넣지 않는다. 처음 한 번 SQL 편집기에서 직접 설정한다(worker/README.md):
--   alter role judge_worker with login password '<긴 무작위 문자열>';

-- ─────────────────────────────────────────────────────────────
-- 워커 역할
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'judge_worker') then
    create role judge_worker nologin noinherit;
  end if;
end
$$;

alter role judge_worker connection limit 3;
alter role judge_worker set statement_timeout = '30s';
grant usage on schema public to judge_worker;

-- ─────────────────────────────────────────────────────────────
-- 제출: 채점을 가져간 시각(멈춘 채점 복구용)과 시도 횟수(워커를 계속 죽이는 제출이 무한 반복되지 않게)
-- ─────────────────────────────────────────────────────────────
alter table public.judge_submissions
  add column claimed_at timestamptz,
  add column judge_attempts smallint not null default 0;

-- ─────────────────────────────────────────────────────────────
-- 하트비트: 워커가 30초마다 갱신. 60초 넘게 끊기면 화면에 "채점 서버 점검 중"을 띄운다(J3·J4).
-- ─────────────────────────────────────────────────────────────
create table public.judge_worker_heartbeat (
  id smallint primary key default 1 check (id = 1),
  last_seen_at timestamptz not null default now(),
  version text not null default '' check (char_length(version) <= 50)
);

comment on table public.judge_worker_heartbeat is '채점 워커 하트비트(1행). 쓰기는 judge_heartbeat()로만.';

alter table public.judge_worker_heartbeat enable row level security;
revoke all on public.judge_worker_heartbeat from anon, authenticated;
grant select on public.judge_worker_heartbeat to anon, authenticated;

create policy "채점 서버 상태 조회" on public.judge_worker_heartbeat
  for select to anon, authenticated
  using (true);

-- ─────────────────────────────────────────────────────────────
-- judge_claim_next(): 가장 오래된 PENDING 1건을 JUDGING으로 바꾸고 채점에 필요한 정보를 돌려준다.
-- 여러 워커가 동시에 불러도 FOR UPDATE SKIP LOCKED로 같은 제출을 두 번 가져가지 않는다.
-- 대기 중인 제출이 없으면 null.
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_claim_next()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_result jsonb;
begin
  select s.id into v_id
  from public.judge_submissions s
  where s.status = 'PENDING'
  order by s.created_at, s.id
  limit 1
  for update skip locked;

  if v_id is null then
    return null;
  end if;

  update public.judge_submissions
  set status = 'JUDGING', claimed_at = now(), judge_attempts = judge_attempts + 1
  where id = v_id;

  select jsonb_build_object(
    'id', s.id,
    'problem_id', s.problem_id,
    'language', s.language,
    'source_code', s.source_code,
    'time_limit_ms', p.time_limit_ms,
    'memory_limit_kb', p.memory_limit_kb,
    'test_cases', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'input', t.input,
          'expected_output', t.expected_output,
          'is_sample', t.is_sample
        )
        order by t.sort_order, t.id
      )
      from public.judge_test_cases t
      where t.problem_id = p.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.judge_submissions s
  join public.judge_problems p on p.id = s.problem_id
  where s.id = v_id;

  return v_result;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- judge_finish(): 채점 결과 저장. JUDGING 상태인 제출만 바꾼다(복구·중복 채점 방지). 바꿨으면 true.
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_finish(
  p_id uuid,
  p_status text,
  p_time_ms int,
  p_memory_kb int,
  p_error_message text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in (
    'ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED', 'MEMORY_LIMIT_EXCEEDED',
    'RUNTIME_ERROR', 'COMPILE_ERROR', 'SYSTEM_ERROR'
  ) then
    raise exception '최종 판정이 아닙니다: %', p_status using errcode = '22023';
  end if;

  update public.judge_submissions
  set
    status = p_status,
    time_ms = case when p_time_ms >= 0 then p_time_ms end,
    memory_kb = case when p_memory_kb >= 0 then p_memory_kb end,
    error_message = nullif(left(p_error_message, 4000), ''),
    judged_at = now()
  where id = p_id and status = 'JUDGING';

  return found;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- judge_requeue_stale(): p_minutes분 넘게 JUDGING인 제출을 PENDING으로 되돌린다(워커가 채점 중 죽은 경우).
-- 이미 3번 가져간 제출은 워커를 죽이는 코드일 수 있으므로 SYSTEM_ERROR로 끝낸다. 바꾼 건수를 돌려준다.
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_requeue_stale(p_minutes int default 5)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_failed int;
  v_requeued int;
begin
  update public.judge_submissions
  set status = 'SYSTEM_ERROR', error_message = '채점 서버 오류가 발생했습니다.', judged_at = now()
  where status = 'JUDGING'
    and judge_attempts >= 3
    and (claimed_at is null or claimed_at < now() - make_interval(mins => greatest(p_minutes, 1)));
  get diagnostics v_failed = row_count;

  update public.judge_submissions
  set status = 'PENDING', claimed_at = null
  where status = 'JUDGING'
    and (claimed_at is null or claimed_at < now() - make_interval(mins => greatest(p_minutes, 1)));
  get diagnostics v_requeued = row_count;

  return v_failed + v_requeued;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- judge_heartbeat(): 워커 생존 신호
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_heartbeat(p_version text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.judge_worker_heartbeat (id, last_seen_at, version)
  values (1, now(), left(coalesce(p_version, ''), 50))
  on conflict (id) do update
  set last_seen_at = excluded.last_seen_at, version = excluded.version;
$$;

-- ─────────────────────────────────────────────────────────────
-- 실행 권한: judge_worker만. (기본 권한으로 anon·authenticated·service_role에 붙는 실행 권한을 걷어 낸다)
-- ─────────────────────────────────────────────────────────────
revoke execute on function public.judge_claim_next() from public, anon, authenticated, service_role;
revoke execute on function public.judge_finish(uuid, text, int, int, text) from public, anon, authenticated, service_role;
revoke execute on function public.judge_requeue_stale(int) from public, anon, authenticated, service_role;
revoke execute on function public.judge_heartbeat(text) from public, anon, authenticated, service_role;

grant execute on function public.judge_claim_next() to judge_worker;
grant execute on function public.judge_finish(uuid, text, int, int, text) to judge_worker;
grant execute on function public.judge_requeue_stale(int) to judge_worker;
grant execute on function public.judge_heartbeat(text) to judge_worker;
