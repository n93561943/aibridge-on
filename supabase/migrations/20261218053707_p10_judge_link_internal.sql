-- P10-J7 차시 문서 연동(F-17): 온라인 저지 문제 주소 형식에 사이트 안 주소("/judge/problems/{id}")도 허용한다.
-- 설정이 비면 코드가 사이트 안 기본 주소를 쓴다(lib/settings/online-judge.ts).

alter table public.site_settings drop constraint site_settings_online_judge_url;

alter table public.site_settings add constraint site_settings_online_judge_url check (
  key <> 'online_judge_problem_url'
  or value = 'null'::jsonb
  or (
    jsonb_typeof(value) = 'string'
    and (
      (value #>> '{}') ~ '^https?://[^\s]+$'
      or (value #>> '{}') ~ '^/[^/\s][^\s]*$'
    )
    and position('{id}' in (value #>> '{}')) > 0
  )
);
