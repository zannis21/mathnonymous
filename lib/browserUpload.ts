import { createClient } from "@supabase/supabase-js";

// Browser-side upload straight to Supabase Storage using a one-time signed URL
// issued by a server action (so big phone photos never pass through Vercel).
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://missing.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing"
);

export async function uploadFile(
  getUrl: (filename: string) => Promise<{ path: string; token: string }>,
  file: File
): Promise<string> {
  const { path, token } = await getUrl(file.name);
  const { error } = await supabase.storage.from("materials").uploadToSignedUrl(path, token, file, {
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw new Error(error.message);
  return path;
}

