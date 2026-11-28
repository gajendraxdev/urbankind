import { OrganisationWorkspace } from "@/features/organisations/workspace";
import { Suspense } from "react";
export default function Workspace() {
  return (
    <Suspense fallback={<div className="skeleton" />}>
      <OrganisationWorkspace />
    </Suspense>
  );
}
