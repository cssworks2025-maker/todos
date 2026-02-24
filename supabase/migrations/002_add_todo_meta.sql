-- my-todo: todos 메타 정보 컬럼 추가
-- Supabase 대시보드 > SQL Editor에서 이 스크립트를 실행하세요.

alter table public.todos
  add column if not exists font text,
  add column if not exists font_size text,
  add column if not exists attachment text,
  add column if not exists is_priority boolean not null default false;

