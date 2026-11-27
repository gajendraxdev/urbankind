import { api } from "./api";

export async function uploadImage(file: Blob) {
  if (file.size > 5_000_000) throw new Error("Choose an image smaller than 5 MB.");
  const options = await api<{ direct: boolean }>("/media/options");
  if (!options.direct) {
    const body = new FormData();
    body.set("photo", file, "photo");
    return api<{ key: string; url: string }>("/media", { method: "POST", body });
  }
  const upload = await api<{ id: string; url: string; headers: Record<string, string> }>(
    "/media/uploads",
    { method: "POST", body: JSON.stringify({ mime: file.type, size: file.size }) },
  );
  let response: Response;
  try {
    response = await fetch(upload.url, {
      method: "PUT",
      headers: upload.headers,
      body: file,
      credentials: "omit",
      signal: AbortSignal.timeout(60000),
    });
  } catch (error) {
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))
      throw new Error("The photo upload timed out. Please try again.");
    if (error instanceof TypeError)
      throw new Error("We couldn’t connect to image storage. Please try again.");
    throw error;
  }
  if (!response.ok) throw new Error("The photo upload did not finish. Please try again.");
  // Keys become usable only after server-side validation and normalization.
  return api<{ key: string; url: string }>(`/media/uploads/${upload.id}/complete`, {
    method: "POST",
    body: "{}",
  });
}
