-- P8-1: 문의 이메일(site_settings). 개인정보처리방침·이용약관에 쓰는 운영 주체 연락처.
-- [미정]인 "운영 주체" 전체 정보(사업자등록번호·주소 등) 대신, 연구 단계인 지금은 문의 이메일만
-- 둔다(결정 전까지 site_settings로 분리해 관리자가 나중에 바꿀 수 있게).

insert into public.site_settings (key, value) values
  ('contact_email', '"jt26@naver.com"'::jsonb)
on conflict (key) do nothing;

alter table public.site_settings add constraint site_settings_contact_email check (
  key <> 'contact_email' or jsonb_typeof(value) = 'string'
);

-- 개인정보처리방침·이용약관은 비회원도 보므로 공개 설정 조회에 포함한다.
alter policy "공개 설정 조회" on public.site_settings
  using (key in ('online_judge_problem_url', 'home_hero_text', 'contact_email'));
