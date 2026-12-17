-- P10-J5 보완: 랭킹 대상은 SPEC F-15대로 "제출 1건 이상"(아직 못 푼 회원도 0 XP로 들어간다).
-- 순서는 그대로: 경험치 → 해결 수 → 마지막 해결이 이른 순(해결이 없으면 뒤).

create or replace view public.judge_ranking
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
where st.submit_count > 0;

drop index if exists public.judge_user_stats_ranking_idx;
create index judge_user_stats_ranking_idx
  on public.judge_user_stats (xp desc, solved_count desc, last_solved_at)
  where submit_count > 0;
