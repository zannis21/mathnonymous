import { redirect } from "next/navigation";
import { currentStudentId } from "@/lib/session";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentStudentId()) redirect("/me");
  const { error } = await searchParams;
  return (
    <>
      <h1>Καλώς ήρθες</h1>
      <p className="muted">Μαθηματικά & Φυσική: τα μαθήματά σου, σημειώσεις, λυμένες ασκήσεις και εξάσκηση, σε ένα μέρος.</p>
      <LoginForm initialError={error ? "Το QR ή ο σύνδεσμος δεν είναι πια ενεργός." : undefined} />
    </>
  );
}
