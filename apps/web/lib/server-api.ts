import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import "server-only";
import { ApiError, api as request } from "./api";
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
