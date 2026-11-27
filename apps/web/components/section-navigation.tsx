"use client";
import { Select } from "./select";

/** Keyboard-operable sections with a compact mobile equivalent. */
export function SectionNavigation({
  options,
  value,
  onChange,
  label,
  panelId,
}: {
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  panelId: string;
}) {
  return (
    <div className="section-navigation">
      <div className="section-navigation-desktop" role="tablist" aria-label={label}>
        {options.map((option, index) => (
          <button
            key={option}
            type="button"
            role="tab"
            id={`${panelId}-tab-${index}`}
            aria-selected={value === option}
            aria-controls={panelId}
            tabIndex={value === option ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? options.length - 1
                    : (index + (event.key === "ArrowRight" ? 1 : -1) + options.length) %
                      options.length;
              const buttons =
                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]',
                );
              onChange(options[next]);
              buttons?.[next]?.focus();
            }}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="section-navigation-mobile">
        <Select aria-label={label} value={value} onValueChange={onChange}>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
