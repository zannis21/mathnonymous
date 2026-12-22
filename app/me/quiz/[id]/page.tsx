import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { renderMath } from "@/lib/math";
import { canTakeQuiz } from "@/lib/quiz";
import QuizRunner from "./QuizRunner";
import { requireConsent } from "@/lib/consent";

export const dynamic = "force-dynamic";

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  await requireConsent(sid);
  const { id } = await params;
  if (!(await canTakeQuiz(id, sid))) notFound();

  const s = db();
  const [{ data: quiz }, { data: qs }] = await Promise.all([
    s.from("quizzes").select("title, description").eq("id", id).single(),
    // The correct answer is NOT sent to the browser.
    s.from("quiz_questions").select("id, prompt, options").eq("quiz_id", id).order("position"),
  ]);
  const questions = ((qs ?? []) as { id: string; prompt: string; options: string[] }[]).map((q) => ({
    id: q.id,
    promptHtml: renderMath(q.prompt),
    optionsHtml: q.options.map(renderMath),
  }));

  return (
    <>
      <p><a href="/me">← Ο χώρος μου</a></p>
      <h1>{quiz?.title}</h1>
      {quiz?.description && <p className="muted">{quiz.description}</p>}
      {questions.length ? <QuizRunner quizId={id} questions={questions} /> : <p className="card muted">Το τεστ δεν έχει ερωτήσεις ακόμα.</p>}
    </>
  );
}
