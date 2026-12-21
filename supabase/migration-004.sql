-- Mathnonymous — migration 004: lesson booking (your open hours, students book them)
-- Run once in Supabase → SQL Editor → New query → Run

create table lesson_slots (
  id            uuid primary key default gen_random_uuid(),
  starts_at     timestamptz not null unique,
  duration_min  smallint not null default 60,
  location      text,                              -- e.g. "Online", "Σπίτι"
  student_id    uuid references students(id) on delete set null,   -- null = free
  booked_at     timestamptz,
  student_note  text,
  created_at    timestamptz not null default now()
);

create index lesson_slots_student_idx on lesson_slots (student_id);

alter table lesson_slots enable row level security;
grant all on lesson_slots to postgres, service_role;
