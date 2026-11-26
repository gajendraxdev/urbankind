import { Landing } from "@/components/landing";
import { api } from "@/lib/server-api";
import type { HomePayload } from "@/lib/types";
export default async function HomePage() {
  let home: HomePayload | null = null;
  try {
    home = await api<HomePayload>("/home");
  } catch {}
  return <Landing home={home} />;
}
