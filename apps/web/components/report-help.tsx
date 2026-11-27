import { ContextHelp } from "./context-help";

const help = [
  {
    title: "A useful photo",
    items: [
      "Show the issue and its surroundings.",
      "Use a clear, recent photo.",
      "Avoid faces and private information.",
    ],
  },
  {
    title: "The right location",
    items: [
      "Move the pin to the exact spot.",
      "Add a street or nearby landmark.",
      "You can report anywhere, regardless of your home city.",
    ],
  },
  {
    title: "Before you submit",
    items: [
      "Describe one issue at a time.",
      "Explain how it affects the area.",
      "Check the photo, category and location.",
    ],
  },
];
export function ReportHelp({ step }: { step: number }) {
  const content = help[step];
  return (
    <ContextHelp label={content.title}>
      <ul>
        {content.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="fine">Your report stays private until publication checks or admin approval.</p>
      <p className="fine">
        Hazardous repairs need qualified authorities. Never put yourself at risk to take a photo.
      </p>
    </ContextHelp>
  );
}
