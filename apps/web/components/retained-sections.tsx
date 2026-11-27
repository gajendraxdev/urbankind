"use client";
import { useEffect, useState, type ReactNode } from "react";

/** Lazily mount sections once, retaining their form state while another section is active. */
export function RetainedSections({
  value,
  id,
  resetKeys = {},
  children,
}: {
  value: string;
  id: string;
  resetKeys?: Readonly<Record<string, number>>;
  children: (section: string) => ReactNode;
}) {
  const [visited, setVisited] = useState([value]);
  const sections = visited.includes(value) ? visited : [...visited, value];
  useEffect(() => {
    setVisited((previous) => (previous.includes(value) ? previous : [...previous, value]));
  }, [value]);
  return (
    <div className="workspace-section" id={id} role="tabpanel" aria-label={value}>
      {sections.map((section) => (
        <div key={`${section}:${resetKeys[section] ?? 0}`} hidden={section !== value}>
          {children(section)}
        </div>
      ))}
    </div>
  );
}
