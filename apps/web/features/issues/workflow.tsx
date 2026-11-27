"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TakeAction } from "./take-action";
import { PhotoInsights } from "./photo-insights";
import type { Issue, Mission } from "@/lib/types";
export function IssueWorkflow({
  issue,
  owns = false,
  confirmed = false,
  canVerify = false,
  missions = [],
}: {
  issue: Issue;
  owns?: boolean;
  confirmed?: boolean;
  canVerify?: boolean;
  missions?: Mission[];
}) {
  const router = useRouter();
  useEffect(() => {
    if (!["queued", "processing"].includes(issue.analysisStatus)) return;
    let tries = 0;
    const id = setInterval(() => {
      if (++tries > 24) {
        clearInterval(id);
        return;
      }
      router.refresh();
    }, 5000);
    return () => clearInterval(id);
  }, [issue.analysisStatus, router]);
  if (issue.publicationStatus !== "published") return null;
  return (
    <div className="detail-actions">
      <TakeAction
        issue={issue}
        owns={owns}
        confirmed={confirmed}
        canVerify={canVerify}
        missions={missions}
      />
      {!issue.demo ? <PhotoInsights issue={issue} owns={owns} /> : null}
    </div>
  );
}
