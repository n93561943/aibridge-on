-- P10-J6 보완: 비회원(anon)은 is_admin()을 실행할 권한이 없어 "대회 조회" 정책이 오류를 냈다.
-- 비회원은 공개 대회만, 회원은 공개 대회·참가 대회·(관리자) 전체로 정책을 나눈다.

drop policy "대회 조회" on public.judge_contests;

create policy "공개 대회 조회" on public.judge_contests
  for select to anon, authenticated
  using (is_public);

create policy "참가·관리자 대회 조회" on public.judge_contests
  for select to authenticated
  using ((select public.is_admin()) or public.judge_is_contest_participant(id));
