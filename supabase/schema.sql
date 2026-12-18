-- =========================================================
-- Mathnonymous — Database schema (Supabase / PostgreSQL)
-- Phase 1 (MVP) + Phase 2 (practice & progress)
-- Run in: Supabase Dashboard → SQL Editor → New query → Run
-- =========================================================

create extension if not exists pgcrypto;

-- ---------- Courses: subject × level × class ----------
create type subject_kind as enum ('math', 'physics');
create type level_kind   as enum ('gymnasio', 'lykeio', 'university', 'competition');

create table courses (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,              -- e.g. "LYK-G-MATH-PROS"
  subject     subject_kind not null,
  level       level_kind not null,
  class       text,                              -- "Α", "Β", "Γ" (null for university)
  name        text not null,                     -- display name
  sort_order  int not null default 0,
  active      boolean not null default true      -- university courses start inactive
);

-- ---------- Students (pseudonymous: no names, no emails) ----------
create table students (
  id              uuid primary key default gen_random_uuid(),
  alias           text not null unique,          -- e.g. "Pythagoras-07"
  access_key_hash text not null unique,          -- sha256 of the access key; the key itself is never stored
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz
);

-- A student can take several courses (e.g. Math + Physics)
create table enrollments (
  student_id uuid references students(id) on delete cascade,
  course_id  uuid references courses(id) on delete cascade,
  since      date not null default current_date,
  primary key (student_id, course_id)
);

-- ---------- Curriculum ----------
create table topics (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references courses(id) on delete cascade,
  name       text not null,                      -- e.g. "Παράγωγοι"
  parent_id  uuid references topics(id) on delete set null,
  sort_order int not null default 0
);

-- ---------- Materials (PDF + LaTeX source) ----------
create type material_kind as enum ('lesson', 'notes', 'solved_exercises', 'solutions');

create table materials (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  kind        material_kind not null,
  topic_id    uuid references topics(id) on delete set null,
  course_id   uuid references courses(id) on delete set null,
  pdf_path    text not null,                     -- path in Supabase Storage bucket "materials"
  tex_path    text,                              -- optional .tex source
  is_library  boolean not null default false,    -- true = visible to everyone enrolled in the topic's course
  created_at  timestamptz not null default now()
);

-- Lessons assigned to a specific student ("Τα μαθήματά μου")
create table student_materials (
  student_id  uuid references students(id) on delete cascade,
  material_id uuid references materials(id) on delete cascade,
  lesson_date date not null default current_date,
  primary key (student_id, material_id)
);

-- ---------- Practice ----------
create type answer_type as enum ('numeric', 'mcq', 'true_false', 'expression', 'proof');
-- 'proof' = open answer (olympiad style): student uploads a photo/text, you grade it

create table exercises (
  id           uuid primary key default gen_random_uuid(),
  topic_id     uuid references topics(id) on delete set null,
  statement    text not null,                    -- Markdown + LaTeX ($...$), rendered with KaTeX
  answer_type  answer_type not null,
  answer       jsonb not null,                   -- numeric: {"value": 2.5, "tol": 0.01}
                                                 -- mcq: {"options": ["..",".."], "correct": 1}
                                                 -- true_false: {"correct": true}
  hint         text,
  solution     text,
  difficulty   smallint not null default 2 check (difficulty between 1 and 5),
  max_score    smallint not null default 1,      -- 7 for olympiad-style proofs
  -- Source (for past competition problems)
  source_contest  text,                          -- e.g. "Θαλής", "Ευκλείδης", "Αρχιμήδης", "JBMO", "BMO", "IMO"
  source_year     smallint,
  source_problem  text,                          -- e.g. "Θέμα 3", "P2"
  created_at   timestamptz not null default now()
);

-- Typical mistakes per topic (for "τα λάθη μου" and later analytics)
create table mistake_tags (
  id        uuid primary key default gen_random_uuid(),
  topic_id  uuid references topics(id) on delete cascade,
  label     text not null                        -- e.g. "Λάθος πρόσημο", "Ξέχασε πεδίο ορισμού"
);

create table attempts (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references students(id) on delete cascade,
  exercise_id   uuid not null references exercises(id) on delete cascade,
  given_answer  jsonb,                           -- auto-checked answers
  submission_path text,                          -- proofs: uploaded photo/PDF in Storage
  is_correct    boolean,                         -- null = proof waiting for your grading
  score         smallint,                        -- proofs: e.g. 0–7
  feedback      text,                            -- your comment on the proof
  graded_at     timestamptz,
  used_hint     boolean not null default false,
  time_spent_s  int,
  mistake_tag   uuid references mistake_tags(id) on delete set null,  -- set by you or auto-detected later
  created_at    timestamptz not null default now()
);

create index attempts_student_idx on attempts (student_id, created_at desc);
create index attempts_exercise_idx on attempts (exercise_id);

-- ---------- Progress views ----------
create view student_topic_progress as
select a.student_id,
       e.topic_id,
       count(a.is_correct)                                    as attempts,
       sum(case when a.is_correct then 1 else 0 end)          as correct,
       round(100.0 * sum(case when a.is_correct then 1 else 0 end)
             / nullif(count(a.is_correct), 0), 1)             as success_pct,
       round(avg(100.0 * a.score / e.max_score), 1)           as avg_score_pct,
       max(a.created_at)                                as last_practice
from attempts a
join exercises e on e.id = a.exercise_id
group by a.student_id, e.topic_id;

-- Exercises whose latest graded attempt is wrong ("τα λάθη μου")
create view open_mistakes as
select a.student_id, a.exercise_id, a.created_at
from attempts a
where a.is_correct = false
  and not exists (
    select 1 from attempts b
    where b.student_id = a.student_id
      and b.exercise_id = a.exercise_id
      and b.is_correct is not null
      and b.created_at > a.created_at
  );

-- ---------- Security ----------
-- All access goes through the app's server using the service key.
-- RLS on + no policies = the public (anon) key can read nothing.
alter table courses           enable row level security;
alter table enrollments       enable row level security;
alter table students          enable row level security;
alter table topics            enable row level security;
alter table materials         enable row level security;
alter table student_materials enable row level security;
alter table exercises         enable row level security;
alter table mistake_tags      enable row level security;
alter table attempts          enable row level security;

-- =========================================================
-- Seed: courses (adjust names to the current curriculum)
-- =========================================================
insert into courses (code, subject, level, class, name, sort_order, active) values
  -- Γυμνάσιο — Μαθηματικά
  ('GYM-A-MATH',          'math',    'gymnasio', 'Α', 'Μαθηματικά Α΄ Γυμνασίου', 10, true),
  ('GYM-B-MATH',          'math',    'gymnasio', 'Β', 'Μαθηματικά Β΄ Γυμνασίου', 11, true),
  ('GYM-G-MATH',          'math',    'gymnasio', 'Γ', 'Μαθηματικά Γ΄ Γυμνασίου', 12, true),
  -- Γυμνάσιο — Φυσική
  ('GYM-B-PHYS',          'physics', 'gymnasio', 'Β', 'Φυσική Β΄ Γυμνασίου', 20, true),
  ('GYM-G-PHYS',          'physics', 'gymnasio', 'Γ', 'Φυσική Γ΄ Γυμνασίου', 21, true),
  -- Λύκειο — Μαθηματικά
  ('LYK-A-ALG',           'math',    'lykeio',   'Α', 'Άλγεβρα Α΄ Λυκείου', 30, true),
  ('LYK-A-GEOM',          'math',    'lykeio',   'Α', 'Γεωμετρία Α΄ Λυκείου', 31, true),
  ('LYK-B-ALG',           'math',    'lykeio',   'Β', 'Άλγεβρα Β΄ Λυκείου', 32, true),
  ('LYK-B-GEOM',          'math',    'lykeio',   'Β', 'Γεωμετρία Β΄ Λυκείου', 33, true),
  ('LYK-B-MATH-PROS',     'math',    'lykeio',   'Β', 'Μαθηματικά Προσανατολισμού Β΄ Λυκείου', 34, true),
  ('LYK-G-MATH-PROS',     'math',    'lykeio',   'Γ', 'Μαθηματικά Προσανατολισμού Γ΄ Λυκείου', 35, true),
  ('LYK-G-MATH-OIK',      'math',    'lykeio',   'Γ', 'Μαθηματικά Γ΄ Λυκείου (Οικονομίας & Πληροφορικής)', 36, true),
  -- Λύκειο — Φυσική
  ('LYK-A-PHYS',          'physics', 'lykeio',   'Α', 'Φυσική Α΄ Λυκείου', 40, true),
  ('LYK-B-PHYS',          'physics', 'lykeio',   'Β', 'Φυσική Γενικής Παιδείας Β΄ Λυκείου', 41, true),
  ('LYK-B-PHYS-PROS',     'physics', 'lykeio',   'Β', 'Φυσική Προσανατολισμού Β΄ Λυκείου', 42, true),
  ('LYK-G-PHYS-PROS',     'physics', 'lykeio',   'Γ', 'Φυσική Προσανατολισμού Γ΄ Λυκείου', 43, true),
  -- Πανεπιστήμιο (ανενεργά για αργότερα)
  ('UNI-CALC-1',          'math',    'university', null, 'Απειροστικός Λογισμός I', 100, false),
  ('UNI-LINALG-1',        'math',    'university', null, 'Γραμμική Άλγεβρα I', 101, false),
  ('UNI-PROB',            'math',    'university', null, 'Πιθανότητες', 102, false),
  ('UNI-STATS',           'math',    'university', null, 'Στατιστική', 103, false),
  -- Διαγωνισμοί ΕΜΕ & Ολυμπιάδα
  ('COMP-THALIS',         'math',    'competition', null, 'Διαγωνισμός «Θαλής»', 60, true),
  ('COMP-EUKLEIDIS',      'math',    'competition', null, 'Διαγωνισμός «Ευκλείδης»', 61, true),
  ('COMP-ARCHIMEDES-JR',  'math',    'competition', null, '«Αρχιμήδης» — Μικροί', 62, true),
  ('COMP-ARCHIMEDES-SR',  'math',    'competition', null, '«Αρχιμήδης» — Μεγάλοι', 63, true),
  ('OLY-JBMO',            'math',    'competition', null, 'Ολυμπιάδα Juniors (Προκριματικός, JBMO)', 64, true),
  ('OLY-SENIOR',          'math',    'competition', null, 'Ολυμπιάδα Seniors (Προκριματικός, BMO, IMO)', 65, true);

-- Olympiad areas as topics for every competition course
insert into topics (course_id, name, sort_order)
select c.id, a.name, a.ord
from courses c
cross join (values ('Άλγεβρα', 1), ('Θεωρία Αριθμών', 2), ('Γεωμετρία', 3), ('Συνδυαστική', 4)) as a(name, ord)
where c.level = 'competition';
