-- Mathnonymous — migration 003: homework the student solves, uploads, and you grade
-- Run once in Supabase → SQL Editor → New query → Run

create type submission_status as enum ('submitted', 'graded');

create table assignments (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  course_id     uuid references courses(id) on delete set null,
  instructions  text,
  pdf_path      text,                              -- exercise sheet in Storage (optional)
  due_at        timestamptz,
  max_score     smallint not null default 100,
  created_at    timestamptz not null default now()
);

create table assignment_students (
  assignment_id uuid references assignments(id) on delete cascade,
  student_id    uuid references students(id) on delete cascade,
  primary key (assignment_id, student_id)
);

create table submissions (
  id             uuid primary key default gen_random_uuid(),
  assignment_id  uuid not null references assignments(id) on delete cascade,
  student_id     uuid not null references students(id) on delete cascade,
  files          text[] not null default '{}',     -- photos / PDFs in Storage
  note           text,                             -- student's message
  status         submission_status not null default 'submitted',
  submitted_at   timestamptz not null default now(),
  score          smallint,
  feedback       text,
  corrected_path text,                             -- your corrected PDF (optional)
  graded_at      timestamptz,
  unique (assignment_id, student_id)
);

create index submissions_assignment_idx on submissions (assignment_id);

alter table assignments         enable row level security;
alter table assignment_students enable row level security;
alter table submissions         enable row level security;

grant all on assignments, assignment_students, submissions to postgres, service_role;
