-- Mathnonymous — migration 002: link each material to a course
-- Run once in Supabase → SQL Editor → New query → Run
alter table materials add column if not exists course_id uuid references courses(id) on delete set null;
create index if not exists materials_course_idx on materials (course_id);
