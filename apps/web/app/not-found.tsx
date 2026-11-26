import { EmptyState } from "@/components/ui";
export default function NotFound() {
  return (
    <main className="onboarding-wrap">
      <EmptyState
        title="This corner isn’t on the map."
        description="The page may have moved, or the link may be out of date."
        href="/city"
        label="Back to your community"
      />
    </main>
  );
}
