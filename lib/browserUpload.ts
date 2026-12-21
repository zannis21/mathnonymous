import { supabaseBrowser } from "./supabaseBrowser";

// Browser-side upload straight to Supabase Storage using a one-time signed URL
// issued by a server action (so big phone photos never pass through Vercel).
export async function uploadFile(
  getUrl: (filename: string) => Promise<{ path: string; token: string }>,
  file: File | Blob,
  filename = file instanceof File ? file.name : "upload.jpg"
): Promise<string> {
  const { path, token } = await getUrl(filename);
  const { error } = await supabaseBrowser.storage.from("materials").uploadToSignedUrl(path, token, file, {
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw new Error(error.message);
  return path;
}

/** Shrinks a phone photo to at most `max` px on its long side (JPEG). Falls back to the original. */
export async function compressImage(file: File, max = 2000): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
