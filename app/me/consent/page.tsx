import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { consentState } from "@/lib/consent";
import PrivacyText from "@/components/PrivacyText";
import ParentConsentForm from "../../consent/ParentConsentForm";
import StudentConsent from "./StudentConsent";
import { logout } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ConsentPage() {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  const state = await consentState(sid);
  if (state.ok) redirect("/me");
  const { data: st } = await db().from("students").select("alias, consent_token").eq("id", sid).single();

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Καλώς ήρθες, {st?.alias}</h1>
        <form action={logout}><button className="secondary">Έξοδος</button></form>
      </div>
      <p>Πριν ξεκινήσεις, διάβασε πώς προστατεύουμε τα στοιχεία σου.</p>
      <PrivacyText />
      {state.needsParent ? (
        <>
          <h2>Χρειάζεται συγκατάθεση γονέα</h2>
          <p className="muted">
            Επειδή είσαι κάτω των 15, πρέπει να συμφωνήσει ένας γονιός ή κηδεμόνας. Δώσε του το κινητό για να συμπληρώσει τα παρακάτω, ή ζήτησε από τον
            καθηγητή να του στείλει τον σύνδεσμο.
          </p>
          {st?.consent_token && <ParentConsentForm token={st.consent_token} alias={st.alias} after="/me" />}
        </>
      ) : (
        <StudentConsent />
      )}
    </>
  );
}
