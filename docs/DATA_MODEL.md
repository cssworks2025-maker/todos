# my-todo 데이터 모델 (Supabase)

## ERD 개요

```
┌─────────────────────────────┐
│          todos              │
├─────────────────────────────┤
│ id         uuid PK          │
│ text       text  NOT NULL   │
│ done       boolean DEFAULT false
│ created_at timestamptz      │
│ updated_at timestamptz      │
└─────────────────────────────┘
```

## 테이블: `todos`

| 컬럼       | 타입        | 제약           | 설명                    |
|-----------|-------------|----------------|-------------------------|
| id        | uuid        | PK, default gen_random_uuid() | 할 일 고유 ID    |
| text      | text        | NOT NULL       | 할 일 내용              |
| done      | boolean     | NOT NULL, default false | 완료 여부   |
| created_at| timestamptz | NOT NULL, default now() | 생성 시각   |
| updated_at| timestamptz | NOT NULL, default now() | 수정 시각   |

## Supabase에서 테이블 만들기

1. [Supabase](https://supabase.com) 프로젝트 생성 후 대시보드 접속
2. **SQL Editor** 메뉴 이동
3. `supabase/migrations/001_create_todos.sql` 내용을 붙여넣고 **Run** 실행

## 환경 변수

프로젝트 루트에 `.env.local` 생성 후 아래 값 설정:

- `NEXT_PUBLIC_SUPABASE_URL`: 프로젝트 URL (Settings > API)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: anon public 키 (Settings > API)
