-- P10-J4 온라인 저지 관리자 문제 관리(SPEC F-14)
--
-- 권한 3중 검사: 화면(/admin 레이아웃 requireAdmin) + Server Action(requireAdmin·zod) + DB(아래 함수의 is_admin 검사·RLS)
-- 아래 함수는 security invoker다: 호출한 회원 권한으로 실행되어 judge_problems·judge_test_cases의 RLS(관리자만 쓰기)도 그대로 적용된다.

-- ─────────────────────────────────────────────────────────────
-- judge_admin_save_problem(): 문제 1개와 테스트케이스 전체를 한 트랜잭션으로 저장한다.
-- p_id가 null이면 새 문제, 있으면 수정(테스트케이스는 모두 지우고 배열 순서대로 다시 넣는다).
-- 테스트케이스 1개 이상, 그중 예제 1개 이상이어야 한다.
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_admin_save_problem(
  p_id bigint,
  p_problem jsonb,
  p_test_cases jsonb
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if not public.is_admin() then
    raise exception '관리자만 문제를 저장할 수 있습니다.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_test_cases) is distinct from 'array' or jsonb_array_length(p_test_cases) = 0 then
    raise exception '테스트케이스를 1개 이상 넣어 주세요.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(p_test_cases) e where (e ->> 'is_sample')::boolean
  ) then
    raise exception '예제 테스트케이스를 1개 이상 지정해 주세요.' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.judge_problems (
      title, description, input_format, output_format,
      time_limit_ms, memory_limit_kb, difficulty, is_public, created_by
    )
    values (
      p_problem ->> 'title',
      p_problem ->> 'description',
      coalesce(p_problem ->> 'input_format', ''),
      coalesce(p_problem ->> 'output_format', ''),
      (p_problem ->> 'time_limit_ms')::int,
      (p_problem ->> 'memory_limit_kb')::int,
      (p_problem ->> 'difficulty')::smallint,
      (p_problem ->> 'is_public')::boolean,
      auth.uid()
    )
    returning id into v_id;
  else
    update public.judge_problems
    set
      title = p_problem ->> 'title',
      description = p_problem ->> 'description',
      input_format = coalesce(p_problem ->> 'input_format', ''),
      output_format = coalesce(p_problem ->> 'output_format', ''),
      time_limit_ms = (p_problem ->> 'time_limit_ms')::int,
      memory_limit_kb = (p_problem ->> 'memory_limit_kb')::int,
      difficulty = (p_problem ->> 'difficulty')::smallint,
      is_public = (p_problem ->> 'is_public')::boolean
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception '문제를 찾을 수 없습니다.' using errcode = 'P0002';
    end if;
    delete from public.judge_test_cases where problem_id = v_id;
  end if;

  insert into public.judge_test_cases (problem_id, input, expected_output, is_sample, sort_order)
  select
    v_id,
    t.e ->> 'input',
    t.e ->> 'expected_output',
    (t.e ->> 'is_sample')::boolean,
    (t.ord - 1)::int
  from jsonb_array_elements(p_test_cases) with ordinality as t(e, ord);

  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- judge_admin_bulk_create(): JSON 일괄 업로드. 전부 저장되거나 하나도 저장되지 않는다. 만든 문제 수를 돌려준다.
-- 각 원소: 문제 필드 + test_cases 배열(judge_admin_save_problem과 같은 모양)
-- ─────────────────────────────────────────────────────────────
create or replace function public.judge_admin_bulk_create(p_problems jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_count int := 0;
begin
  if not public.is_admin() then
    raise exception '관리자만 문제를 올릴 수 있습니다.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_problems) is distinct from 'array'
    or jsonb_array_length(p_problems) not between 1 and 200 then
    raise exception '문제는 1~200개까지 한 번에 올릴 수 있습니다.' using errcode = '22023';
  end if;

  for v_item in select e from jsonb_array_elements(p_problems) e loop
    perform public.judge_admin_save_problem(null, v_item - 'test_cases', v_item -> 'test_cases');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.judge_admin_save_problem(bigint, jsonb, jsonb) from public, anon;
revoke execute on function public.judge_admin_bulk_create(jsonb) from public, anon;
grant execute on function public.judge_admin_save_problem(bigint, jsonb, jsonb) to authenticated;
grant execute on function public.judge_admin_bulk_create(jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 제출 기록이 있는 문제는 화면에서 삭제할 수 없다(회원의 제출·경험치 기록이 함께 지워지므로).
-- 대신 비공개로 바꾼다. service role(테스트 정리·운영 작업)은 막지 않는다.
-- 대회에 포함된 문제 삭제 금지(F-14)는 J6에서 judge_contest_problems 외래 키로 막는다.
-- ─────────────────────────────────────────────────────────────
create or replace function public.guard_judge_problem_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
    and exists (select 1 from public.judge_submissions s where s.problem_id = old.id) then
    raise exception '제출 기록이 있는 문제는 삭제할 수 없습니다. 대신 비공개로 바꿔 주세요.'
      using errcode = '23503';
  end if;
  return old;
end;
$$;

create trigger judge_problems_guard_delete
  before delete on public.judge_problems
  for each row execute function public.guard_judge_problem_delete();
