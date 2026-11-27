import { AppChrome } from "@/components/chrome";
import { publicViewer } from "@/lib/server-api";
import { DemoNotice } from "@/components/demo-notice";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const signedIn = !!(await publicViewer());
  return (
    <AppChrome signedIn={signedIn}>
      <DemoNotice />
      {children}
    </AppChrome>
  );
}
