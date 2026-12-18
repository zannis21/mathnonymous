# Mathnonymous

Ο προσωπικός χώρος κάθε μαθητή για Μαθηματικά και Φυσική: είσοδος με κλειδί ή QR, τα μαθήματά του σε PDF, βιβλιοθήκη ανά μάθημα.

## Τι υπάρχει (Φάση 1)

- `/` – είσοδος μαθητή με κλειδί
- `/k/<κλειδί>` – είσοδος με QR
- `/me` – τα μαθήματά μου + βιβλιοθήκη
- `/admin` – μαθητές, κλειδιά/QR, ανέβασμα PDF

## Ρυθμίσεις (Vercel → Settings → Environment Variables)

| Όνομα | Από πού |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → API keys → `anon` / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API keys → `service_role` / secret (**ποτέ δημόσια**) |
| `ADMIN_PASSWORD` | δικός σου κωδικός, τουλάχιστον 12 χαρακτήρες |
| `SESSION_SECRET` | τυχαίο κείμενο, τουλάχιστον 32 χαρακτήρες |

## Βάση

Τα αρχεία SQL είναι στον φάκελο `supabase/`. Τρέχουν στο Supabase → SQL Editor.
