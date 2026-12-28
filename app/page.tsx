import { redirect } from "next/navigation";
import { currentStudentId } from "@/lib/session";
import LoginForm from "./LoginForm";
import ContactForm from "./ContactForm";

export const dynamic = "force-dynamic";

const COURSES = [
  { t: "Γυμνάσιο", d: "Μαθηματικά και Φυσική Α΄, Β΄ και Γ΄ Γυμνασίου. Γερά θεμέλια, κατανόηση αντί για αποστήθιση." },
  { t: "Λύκειο", d: "Άλγεβρα, Γεωμετρία, Μαθηματικά Προσανατολισμού και Φυσική, με στόχο τις Πανελλήνιες." },
  { t: "Διαγωνισμοί", d: "Προετοιμασία για Θαλή, Ευκλείδη, Αρχιμήδη και Ολυμπιάδα, με θέματα προηγούμενων ετών." },
];

const FEATURES = [
  { i: "🔑", t: "Προσωπικός χώρος", d: "Κάθε μαθητής μπαίνει με το δικό του κλειδί ή QR, χωρίς κωδικούς και χωρίς πραγματικό όνομα." },
  { i: "📚", t: "Σημειώσεις & λύσεις", d: "Οι σημειώσεις κάθε μαθήματος και οι λυμένες ασκήσεις, πάντα διαθέσιμες." },
  { i: "✍️", t: "Ζωντανός πίνακας", d: "Γράφουμε μαζί σε κοινό πίνακα με γραφίδα, όπως στην τάξη." },
  { i: "✅", t: "Τεστ θεωρίας", d: "Σύντομα τεστ για επανάληψη, με άμεση διόρθωση και εξήγηση." },
  { i: "🔐", t: "Escape rooms", d: "Παιχνίδια σε 3D εργαστήριο, όπου κάθε πόρτα ανοίγει μόνο με τη σωστή λύση." },
  { i: "🛡️", t: "Ασφάλεια δεδομένων", d: "Ψευδώνυμα αντί για ονόματα, συγκατάθεση γονέα και σεβασμός στον GDPR." },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentStudentId()) redirect("/me");
  const { error } = await searchParams;
  return (
    <div className="landing">
      <section className="hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mathnonymous-hero.jpg" alt="Το Mathnonymous: η θεωρία Galois, το πορτρέτο του Évariste Galois και η μονομαχία του" width={824} height={400} />
        <div className="hero-text">
          <h1>Mathnonymous</h1>
          <p>Ιδιαίτερα μαθήματα Μαθηματικών και Φυσικής για Γυμνάσιο, Λύκειο και διαγωνισμούς, με έναν προσωπικό ψηφιακό χώρο για κάθε μαθητή.</p>
          <p className="row">
            <a className="btn" href="#epikoinonia">Κλείσε ένα πρώτο μάθημα</a>
            <a className="btn secondary" href="#eisodos">Είσοδος μαθητή</a>
          </p>
        </div>
      </section>

      <h2>Μαθήματα</h2>
      <div className="tiles">
        {COURSES.map((c) => (
          <div key={c.t} className="card">
            <h3 style={{ marginTop: 0 }}>{c.t}</h3>
            <p className="muted" style={{ marginBottom: 0 }}>{c.d}</p>
          </div>
        ))}
      </div>
      <p className="muted">Μαθήματα online σε όλη την Ελλάδα ή δια ζώσης, κατόπιν συνεννόησης.</p>

      <h2>Πώς δουλεύουμε</h2>
      <div className="tiles">
        {FEATURES.map((f) => (
          <div key={f.t} className="card">
            <p style={{ fontSize: 26, margin: 0 }}>{f.i}</p>
            <h3 style={{ margin: "6px 0" }}>{f.t}</h3>
            <p className="muted" style={{ marginBottom: 0 }}>{f.d}</p>
          </div>
        ))}
      </div>

      <section className="card quote">
        <p style={{ margin: 0 }}>
          Το όνομα είναι φόρος τιμής στον <b>Évariste Galois</b>, που άλλαξε τα μαθηματικά πριν κλείσει τα 21. Πιστεύουμε ότι κάθε
          μαθητής μπορεί να ανακαλύψει τη λογική και την ομορφιά τους με τον σωστό τρόπο.
        </p>
      </section>

      <h2 id="epikoinonia">Επικοινωνία</h2>
      <p className="muted">Γράψε μου για ένα πρώτο μάθημα γνωριμίας, τιμές ή οποιαδήποτε απορία.</p>
      <ContactForm />

      <h2 id="eisodos">Είσοδος μαθητή</h2>
      <LoginForm initialError={error ? "Το QR ή ο σύνδεσμος δεν είναι πια ενεργός." : undefined} />
    </div>
  );
}
