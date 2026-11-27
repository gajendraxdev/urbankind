import { AppChrome } from "@/components/chrome";
import { publicViewer } from "@/lib/server-api";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const signedIn = !!(await publicViewer());
  return <AppChrome signedIn={signedIn}>{children}</AppChrome>;
}
