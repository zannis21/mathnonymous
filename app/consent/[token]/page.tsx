import { db } from "@/lib/supabase";
import PrivacyText from "@/components/PrivacyText";
import ParentConsentForm from "../ParentConsentForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Συγκατάθεση γονέα · Mathnonymous" };

export default async function ParentConsentPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ next?: string }> }) {
  const { token } = await params;
  const { next } = await searchParams;
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const { data: st } = valid ? await db().from("students").select("alias, active").eq("consent_token", token).maybeSingle() : { data: null };
  if (!st || !st.active) return <p className="card muted">Ο σύνδεσμος δεν είναι ενεργός. Επικοινωνήστε με τον καθηγητή.</p>;
  return (
    <>
      <h1>Ενημέρωση και συγκατάθεση γονέα</h1>
      <p>
        Ο καθηγητής χρησιμοποιεί την πλατφόρμα Mathnonymous για τα μαθήματα του παιδιού σας: σημειώσεις, ασκήσεις, τεστ, πίνακας online μαθήματος και
        κλείσιμο ωρών. Το παιδί εμφανίζεται μόνο με το ψευδώνυμο <b>{st.alias}</b>.
      </p>
      <PrivacyText />
      <ParentConsentForm token={token} alias={st.alias} after={next === "me" ? "/me" : undefined} />
    </>
  );
}
