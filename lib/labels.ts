export const KIND_LABELS: Record<string, string> = {
  lesson: "Μάθημα",
  notes: "Σημειώσεις",
  solved_exercises: "Λυμένες ασκήσεις",
  solutions: "Λύσεις",
};

export type ActionState = { error?: string; ok?: boolean; alias?: string; key?: string; url?: string; qr?: string } | undefined;

export function safeName(filename: string): string {
  return filename.normalize("NFD").replace(/[^\w.\-]/g, "_").slice(-80);
}
