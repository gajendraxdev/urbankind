import { ReportForm } from "@/components/report-form";
import { PageHeading } from "@/components/ui";
export default function Report() {
  return (
    <>
      <PageHeading
        module="report"
        title="Report an issue"
        description="Add a photo, confirm the location and describe what needs attention."
      />
      <ReportForm />
    </>
  );
}
