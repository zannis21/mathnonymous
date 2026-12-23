-- Mathnonymous — διόρθωση 23/12/2026 (τρέξ' το μία φορά στο Supabase → SQL Editor)

-- 1) Λείπει η στήλη του πίνακα μαθήματος (migration 006)
alter table students add column if not exists board_token uuid not null default gen_random_uuid();

-- 2) Το «1-1» στα τεστ να μη φαίνεται σαν αφαίρεση
update quiz_questions set
  prompt      = replace(prompt, '$1-1$', '1-1'),
  explanation = replace(explanation, '$1-1$', '1-1'),
  options     = replace(options::text, '$1-1$', '1-1')::jsonb
where prompt like '%$1-1$%' or explanation like '%$1-1$%' or options::text like '%$1-1$%';
