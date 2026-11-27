import { api } from "./api.ts";

export type UploadStage = "preparing" | "uploading" | "processing";
export async function uploadImage(
  file: Blob,
  options: { onStage?: (stage: UploadStage) => void; signal?: AbortSignal } = {},
) {
  if (file.size > 5_000_000) throw new Error("Choose an image smaller than 5 MB.");
  const signal = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(60000)])
    : AbortSignal.timeout(60000);
  options.onStage?.("preparing");
  const storage = await api<{ direct: boolean }>("/media/options", { signal });
  if (!storage.direct) {
    options.onStage?.("uploading");
    const body = new FormData();
    body.set("photo", file, "photo");
    return api<{ key: string; url: string }>("/media", { method: "POST", body, signal });
  }
  const upload = await api<{ id: string; url: string; headers: Record<string, string> }>(
    "/media/uploads",
    { method: "POST", body: JSON.stringify({ mime: file.type, size: file.size }), signal },
  );
  let response: Response;
  options.onStage?.("uploading");
  try {
    response = await fetch(upload.url, {
      method: "PUT",
      headers: upload.headers,
      body: file,
      credentials: "omit",
      signal,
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
  options.onStage?.("processing");
  return api<{ key: string; url: string }>(`/media/uploads/${upload.id}/complete`, {
    method: "POST",
    body: "{}",
    signal,
  });
}
