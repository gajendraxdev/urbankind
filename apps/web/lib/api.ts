export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function base() {
  if (typeof window === "undefined") return process.env.API_URL ?? "http://127.0.0.1:4000";
  return "/backend";
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (typeof window !== "undefined") {
    const city = document.cookie
      .split("; ")
      .find((v) => v.startsWith("uk_city="))
      ?.split("=")[1];
    if (city) headers.set("x-city", decodeURIComponent(city));
  }
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${base()}${path}`, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  let body: { ok?: boolean; data?: T; error?: { code?: string; message?: string } } = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  if (!response.ok || body.ok === false) {
    throw new ApiError(
      response.status || 500,
      body.error?.code ?? "internal",
      body.error?.message ?? "The request failed.",
    );
  }
  return body.data as T;
}
