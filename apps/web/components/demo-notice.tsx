import { api } from "@/lib/server-api";

export async function DemoNotice() {
  const status = await api<{ enabled: boolean }>("/demo/status").catch(() => null);
  return status?.enabled ? (
    <p className="banner demo-notice">
      <strong>Demo examples are visible.</strong> Items marked Demo use fictional people, activity
      and illustrative photos. They do not count towards real community impact.
    </p>
  ) : null;
}
