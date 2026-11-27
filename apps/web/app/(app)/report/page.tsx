import { ReportForm } from "@/components/report-form";
import { PageHeading } from "@/components/ui";
export default function Report() {
  return (
    <>
      <PageHeading
        module="report"
        eyebrow="MAKE THE FIRST SMALL MOVE"
        title="What did you notice?"
        description="A photo, a location and a few words. Help your community see what needs a little care."
      />
      <ReportForm />
    </>
  );
}
