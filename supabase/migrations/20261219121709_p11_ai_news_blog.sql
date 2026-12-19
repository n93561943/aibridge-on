-- P11 AI소식(블로그형 게시판, SPEC F-18·D13)
-- - 게시판 메뉴에 표시 형식(board_layout: feed | blog)을 둔다. blog는 목록·상세를 블로그처럼 보여 준다.
-- - 글에 카테고리(category)를 둔다. 카테고리 목록은 site_settings.ai_news_categories(관리자가 수정).
-- - blog 게시판 본문에는 소제목(제목 1·2, 화면에서 h2·h3)·인용 블록을 더 허용한다.
-- - 글쓰기 저장 함수가 요약·대표 이미지·카테고리를 함께 받는다.
-- - 공지사항(notice)을 AI소식(ai-news, 교사 이상 작성, blog)으로 바꾼다. 공지는 관리자 고정글로 대신한다.

-- ─── 1. 메뉴 표시 형식 ──────────────────────────────────────────
alter table public.menus
  add column board_layout text not null default 'feed'
    constraint menus_board_layout_value check (board_layout in ('feed', 'blog'));
alter table public.menus
  add constraint menus_board_layout_type check (type = 'board' or board_layout = 'feed');

-- ─── 2. 글 카테고리 ────────────────────────────────────────────
alter table public.posts
  add column category text
    constraint posts_category_length check (category is null or char_length(category) between 1 and 20);
grant select (category) on public.posts to anon, authenticated;
create index posts_menu_category_idx on public.posts (menu_id, category, created_at desc)
  where deleted_at is null and category is not null;

-- ─── 3. 카테고리 목록 설정 ──────────────────────────────────────
-- 문자열 배열인지, 개수·길이 제한을 지키는지(check 제약에서 쓰려고 immutable 함수로 둔다)
create or replace function public.is_short_text_array(p_value jsonb, p_max_items int, p_max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'array'
    and jsonb_array_length(p_value) between 1 and p_max_items
    and not exists (
      select 1 from jsonb_array_elements(p_value) e
      where jsonb_typeof(e) <> 'string'
         or char_length(btrim(e #>> '{}')) not between 1 and p_max_len
    )
    and (select count(distinct e #>> '{}') from jsonb_array_elements(p_value) e)
        = jsonb_array_length(p_value);
$$;

alter table public.site_settings add constraint site_settings_ai_news_categories check (
  key <> 'ai_news_categories' or public.is_short_text_array(value, 20, 20)
);

insert into public.site_settings (key, value) values
  ('ai_news_categories', '["생성형 AI", "AI 도구", "AI 윤리", "연구·정책", "진로·직업"]'::jsonb)
on conflict (key) do nothing;

alter policy "공개 설정 조회" on public.site_settings
  using (key in ('online_judge_problem_url', 'home_hero_text', 'contact_email',
                 'judge_level_thresholds', 'ai_news_categories'));

-- 이 메뉴에서 쓸 수 있는 카테고리인가(blog 게시판 + 설정 목록에 있는 값)
create or replace function public.is_valid_post_category(p_menu_id uuid, p_category text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.menus m
    cross join public.site_settings s
    where m.id = p_menu_id and m.type = 'board' and m.board_layout = 'blog'
      and s.key = 'ai_news_categories'
      and s.value ? p_category
  );
$$;
revoke execute on function public.is_valid_post_category(uuid, text) from public, anon;
grant execute on function public.is_valid_post_category(uuid, text) to authenticated;

-- 대표 이미지: 본인이 올린 게시판 업로드 주소인가(본문 image 블록 검사와 같은 규칙)
create or replace function public.board_cover_problem(p_url text, p_uid uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_path text;
begin
  if p_url is null then
    return null;
  end if;
  v_path := substring(p_url from '^https://[^/?#]+/storage/v1/object/public/post-files/(board/[^?#]+)$');
  if v_path is null
     or v_path like '%..%'
     or v_path not like 'board/' || p_uid::text || '/%'
     or not exists (
       select 1 from public.attachments a
       where a.storage_path = v_path and a.uploaded_by = p_uid
     ) then
    return '대표 이미지는 직접 올린 이미지만 쓸 수 있습니다.';
  end if;
  return null;
end;
$$;
revoke execute on function public.board_cover_problem(text, uuid) from public, anon;
grant execute on function public.board_cover_problem(text, uuid) to authenticated;

-- ─── 4. 회원 글 보호 트리거: 카테고리 수정 허용 + 카테고리·대표 이미지 검사 ───────
create or replace function public.guard_member_post_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_problem text;
begin
  if not public.is_member_request() then
    return new;
  end if;

  -- 카테고리는 blog 게시판에서 설정 목록에 있는 값만
  if new.category is not null
     and (tg_op = 'INSERT' or new.category is distinct from old.category)
     and not public.is_valid_post_category(new.menu_id, new.category) then
    raise exception '고를 수 없는 카테고리입니다.' using errcode = 'invalid_parameter_value';
  end if;
  -- 대표 이미지는 본인이 올린 파일만
  if new.cover_image is not null
     and (tg_op = 'INSERT' or new.cover_image is distinct from old.cover_image) then
    v_problem := public.board_cover_problem(new.cover_image, auth.uid());
    if v_problem is not null then
      raise exception '%', v_problem using errcode = 'invalid_parameter_value';
    end if;
  end if;

  if tg_op = 'INSERT' then
    -- 동시에 여러 번 보내도 한 건씩 검사하도록 회원별로 잠근다.
    perform pg_advisory_xact_lock(hashtextextended('board_post:' || auth.uid()::text, 0));
    if exists (
      select 1 from public.posts p
      where p.author_id = auth.uid() and p.created_at > now() - interval '1 minute'
    ) then
      raise exception '글은 1분에 1개만 쓸 수 있습니다. 잠시 후 다시 시도해 주세요.'
        using errcode = 'P0429';
    end if;

    new.author_id := auth.uid();
    new.status := 'published';
    new.published_at := null;  -- posts_set_published_at가 지금 시각으로 채운다
    new.lesson_no := null;
    new.sort_order := 0;
    new.is_pinned := false;
    new.ai_discussion_enabled := false;
    new.score := 0;
    new.comment_count := 0;
    new.hidden_at := null;
    new.deleted_at := null;
    new.draft_title := null;
    new.draft_content := null;
    new.draft_saved_at := null;
    new.created_at := now();
    return new;
  end if;

  -- UPDATE: 제목·본문·요약·대표 이미지·카테고리와 삭제(휴지통으로)만 허용(고정은 관리자만)
  if (to_jsonb(new) - array['title', 'content', 'content_text', 'summary', 'cover_image', 'category',
                            'deleted_at', 'updated_at', 'hot_rank'])
     is distinct from
     (to_jsonb(old) - array['title', 'content', 'content_text', 'summary', 'cover_image', 'category',
                            'deleted_at', 'updated_at', 'hot_rank']) then
    raise exception '바꿀 수 없는 항목이 포함되어 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  if old.deleted_at is not null then
    raise exception '삭제한 글은 수정할 수 없습니다.' using errcode = 'insufficient_privilege';
  end if;
  if new.deleted_at is not null then
    new.deleted_at := now();
  end if;
  return new;
end;
$$;

-- ─── 5. 본문 검사: blog 게시판은 소제목(제목 1·2)·인용 블록을 더 허용 ─────────────
-- 인자가 늘어나므로 옛 함수를 지우고 다시 만든다(같은 이름 두 개가 있으면 호출이 모호해진다).
drop function public.board_content_problem(jsonb, uuid, int);

create function public.board_content_problem(
  p_blocks jsonb,
  p_uid uuid,
  p_depth int default 0,
  p_rich boolean default false
)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_block jsonb;
  v_type text;
  v_children jsonb;
  v_url text;
  v_path text;
  v_problem text;
begin
  if jsonb_typeof(p_blocks) <> 'array' then
    return '본문 형식이 올바르지 않습니다.';
  end if;
  for v_block in select value from jsonb_array_elements(p_blocks) loop
    if jsonb_typeof(v_block) <> 'object' then
      return '본문 형식이 올바르지 않습니다.';
    end if;
    v_type := v_block->>'type';
    if v_type is null
       or not (
         v_type in ('paragraph', 'bulletListItem', 'numberedListItem', 'codeBlock', 'image')
         or (p_rich and v_type in ('heading', 'quote'))
       ) then
      return '게시판에서 쓸 수 없는 블록이 있습니다.';
    end if;
    if v_type = 'heading'
       and coalesce(v_block->'props'->>'level', '') not in ('1', '2') then
      return '소제목은 제목 1·2까지만 쓸 수 있습니다.';
    end if;

    v_children := coalesce(v_block->'children', '[]'::jsonb);
    if jsonb_typeof(v_children) <> 'array' then
      return '본문 형식이 올바르지 않습니다.';
    end if;
    if jsonb_array_length(v_children) > 0 then
      if v_type not in ('bulletListItem', 'numberedListItem') or p_depth >= 4 then
        return '들여쓰기가 너무 깊습니다.';
      end if;
      v_problem := public.board_content_problem(v_children, p_uid, p_depth + 1, p_rich);
      if v_problem is not null then
        return v_problem;
      end if;
    end if;

    if v_type = 'image' then
      v_url := v_block->'props'->>'url';
      v_path := substring(v_url from '^https://[^/?#]+/storage/v1/object/public/post-files/(board/[^?#]+)$');
      if v_path is null
         or v_path like '%..%'
         or v_path not like 'board/' || p_uid::text || '/%'
         or not exists (
           select 1 from public.attachments a
           where a.storage_path = v_path and a.uploaded_by = p_uid
         ) then
        return '직접 올린 이미지만 쓸 수 있습니다.';
      end if;
    else
      v_problem := public.board_inline_problem(v_block->'content', v_type <> 'codeBlock');
      if v_problem is not null then
        return v_problem;
      end if;
    end if;
  end loop;
  return null;
end;
$$;

revoke execute on function public.board_content_problem(jsonb, uuid, int, boolean) from public, anon;
grant execute on function public.board_content_problem(jsonb, uuid, int, boolean) to authenticated;

create or replace function public.check_member_board_content()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_problem text;
  v_rich boolean;
begin
  if not public.is_member_request() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.content is not distinct from old.content then
    return new;
  end if;
  if octet_length(new.content::text) > 200000 then
    raise exception '본문이 너무 깁니다.' using errcode = 'invalid_parameter_value';
  end if;
  select coalesce(bool_or(m.board_layout = 'blog'), false) into v_rich
  from public.menus m where m.id = new.menu_id;
  v_problem := public.board_content_problem(new.content, auth.uid(), 0, v_rich);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'invalid_parameter_value';
  end if;
  return new;
end;
$$;

-- ─── 6. 글쓰기 저장 함수: 요약·대표 이미지·카테고리 ─────────────────────────
drop function public.create_board_post(uuid, text, text, jsonb, text, text[]);
drop function public.update_board_post(uuid, text, jsonb, text, text[]);

-- 대표 이미지도 업로드 경로 목록(p_upload_paths)에 들어 있어야 글과 연결된다(호출하는 쪽이 넣는다).
create function public.create_board_post(
  p_menu_id uuid,
  p_slug text,
  p_title text,
  p_content jsonb,
  p_content_text text,
  p_upload_paths text[],
  p_summary text default null,
  p_cover_image text default null,
  p_category text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.menus m where m.id = p_menu_id and m.type = 'board') then
    raise exception '게시판이 아닙니다.' using errcode = 'P0002';
  end if;

  insert into public.posts (
    menu_id, slug, title, content, content_text, status, author_id, summary, cover_image, category
  )
  values (
    p_menu_id, p_slug, p_title, p_content, p_content_text, 'published', auth.uid(),
    p_summary, p_cover_image, p_category
  )
  returning id into v_id;

  update public.attachments a
  set post_id = v_id
  where a.uploaded_by = auth.uid()
    and a.post_id is null
    and a.storage_path = any (coalesce(p_upload_paths, '{}'));

  return v_id;
end;
$$;

create function public.update_board_post(
  p_post_id uuid,
  p_title text,
  p_content jsonb,
  p_content_text text,
  p_upload_paths text[],
  p_summary text default null,
  p_cover_image text default null,
  p_category text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.posts p
  set title = p_title, content = p_content, content_text = p_content_text,
      summary = p_summary, cover_image = p_cover_image, category = p_category
  where p.id = p_post_id
    and p.author_id = auth.uid()
    and p.deleted_at is null
    and exists (select 1 from public.menus m where m.id = p.menu_id and m.type = 'board');
  if not found then
    raise exception '고칠 수 없는 글입니다.' using errcode = 'P0002';
  end if;

  update public.attachments a
  set post_id = p_post_id
  where a.uploaded_by = auth.uid()
    and a.post_id is null
    and a.storage_path = any (coalesce(p_upload_paths, '{}'));
end;
$$;

revoke execute on function public.create_board_post(uuid, text, text, jsonb, text, text[], text, text, text)
  from public, anon;
grant execute on function public.create_board_post(uuid, text, text, jsonb, text, text[], text, text, text)
  to authenticated;
revoke execute on function public.update_board_post(uuid, text, jsonb, text, text[], text, text, text)
  from public, anon;
grant execute on function public.update_board_post(uuid, text, jsonb, text, text[], text, text, text)
  to authenticated;

-- ─── 7. 공지사항 → AI소식 ─────────────────────────────────────
update public.menus
set slug = 'ai-news', title = 'AI소식', board_write_role = 'teacher', board_layout = 'blog'
where slug = 'notice' and type = 'board'
  and not exists (select 1 from public.menus x where x.slug = 'ai-news');
