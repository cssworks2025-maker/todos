-- my-todo: todos 테이블
-- Supabase 대시보드 > SQL Editor에서 이 스크립트를 실행하세요.

-- 테이블 생성
create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at 자동 갱신 트리거
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists todos_updated_at on public.todos;
create trigger todos_updated_at
  before update on public.todos
  for each row execute function public.set_updated_at();

-- (선택) 나중에 Supabase Auth 사용 시: user_id 컬럼 추가 후 RLS 활성화
-- alter table public.todos add column if not exists user_id uuid references auth.users(id);
-- alter table public.todos enable row level security;
-- create policy "Users can manage own todos" on public.todos
--   for all using (auth.uid() = user_id);

-- 읽기/쓰기 허용 (anon 키로 접근, 프로토타입용)
comment on table public.todos is 'my-todo 할 일 목록';
