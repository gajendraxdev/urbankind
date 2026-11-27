import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import "server-only";
import { ApiError, api as request } from "./api";
import { cache } from "react";
import type { Me } from "./types";
import { resolvePublicViewer } from "./public-session";

// Best-effort identity for public layouts, independent of protected-route middleware.
export const publicViewer = cache(async () => {
  const jar = await cookies();
  return resolvePublicViewer(!!jar.get("uk_session")?.value, () =>
    request<Me>("/me", { headers: { cookie: jar.toString() }, signal: AbortSignal.timeout(5000) }),
  );
});
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const jar = await cookies();
  const headers = new Headers(init?.headers);
  headers.set("cookie", jar.toString());
  headers.set("x-city", jar.get("uk_city")?.value ?? "pune");
  try {
    return await request<T>(path, { ...init, headers });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
