-- Mathnonymous — migration 007: online consent (click to accept) instead of paper
-- Run once in Supabase → SQL Editor → New query → Run

-- Secret link for the parent's consent page
alter table students add column if not exists consent_token uuid not null default gen_random_uuid();
-- Under 15 → a parent must consent (default: yes, the safe choice)
alter table students add column if not exists needs_parent_consent boolean not null default true;

create table consents (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references students(id) on delete cascade,
  kind            text not null check (kind in ('parent', 'student', 'paper')),
  signer_name     text,                            -- parent's name as typed (proof of consent)
  policy_version  text not null,                   -- which text they accepted
  accepted_at     timestamptz not null default now()
);

create index consents_student_idx on consents (student_id);

alter table consents enable row level security;
grant all on consents to postgres, service_role;
