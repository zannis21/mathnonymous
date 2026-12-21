export type Pt = [number, number, number]; // x, y (relative to page width), pressure 0..1
export type Role = "teacher" | "student";
export type Stroke = { id: string; author: Role; color: string; width: number; points: Pt[] };
export type BoardPage = { id: string; title: string | null; imageUrl: string | null; createdAt: string };
