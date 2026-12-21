-- Mathnonymous — migration 005: multiple-choice theory quizzes with scores
-- Run once in Supabase → SQL Editor → New query → Run

create table quizzes (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  course_id    uuid references courses(id) on delete set null,
  description  text,
  published    boolean not null default false,   -- students see it only when published
  created_at   timestamptz not null default now()
);

create table quiz_questions (
  id           uuid primary key default gen_random_uuid(),
  quiz_id      uuid not null references quizzes(id) on delete cascade,
  position     int not null default 0,
  prompt       text not null,                     -- text + LaTeX ($...$)
  options      jsonb not null,                    -- ["...", "...", ...]
  correct      smallint not null,                 -- index into options
  explanation  text
);

create table quiz_attempts (
  id           uuid primary key default gen_random_uuid(),
  quiz_id      uuid not null references quizzes(id) on delete cascade,
  student_id   uuid not null references students(id) on delete cascade,
  answers      jsonb not null,                    -- {"<question id>": {"chosen": 2, "ok": true}}
  score        smallint not null,
  total        smallint not null,
  created_at   timestamptz not null default now()
);

create index quiz_questions_quiz_idx on quiz_questions (quiz_id, position);
create index quiz_attempts_student_idx on quiz_attempts (student_id, quiz_id);
create index quiz_attempts_quiz_idx on quiz_attempts (quiz_id);

alter table quizzes        enable row level security;
alter table quiz_questions enable row level security;
alter table quiz_attempts  enable row level security;

grant all on quizzes, quiz_questions, quiz_attempts to postgres, service_role;
