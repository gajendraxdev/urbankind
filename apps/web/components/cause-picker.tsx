"use client";
import { InputControl } from "@/components/form-validation";

import { useEffect, useRef, useState } from "react";
import { causeGroups, parseCauses, serializeCauses } from "@/lib/causes";
import { Icon } from "./icons";
import { ContextHelp } from "./context-help";

export function CausePicker({ defaultValue = "" }: { defaultValue?: string }) {
  const [choice, setChoice] = useState(() => parseCauses(defaultValue));
  const additionalInput = useRef<HTMLInputElement>(null);
  const value = serializeCauses(choice.selected, choice.additional);
  const selectedText = serializeCauses(choice.selected, "");
  const remaining = Math.max(0, 200 - selectedText.length - (selectedText ? 2 : 0));
  useEffect(() => {
    additionalInput.current?.setCustomValidity(
      value.length > 200 ? "Shorten your additional causes before saving." : "",
    );
  }, [value]);
  return (
    <fieldset className="cause-picker">
      <legend>
        <span className="heading-title-row">
          Causes you care about (optional)
          <ContextHelp label="Choosing your causes">
            <p>
              Choose any that matter to you. You can change these choices from your profile anytime.
            </p>
          </ContextHelp>
        </span>
      </legend>
      {causeGroups.map((group) => (
        <fieldset className="cause-group" key={group.label}>
          <legend>{group.label}</legend>
          <div className="cause-options">
            {group.options.map((option) => {
              const checked = choice.selected.includes(option.label);
              const unavailable =
                !checked &&
                serializeCauses([...choice.selected, option.label], choice.additional).length > 200;
              return (
                <label
                  className="cause-chip"
                  data-selected={checked}
                  data-disabled={unavailable}
                  key={option.label}
                >
                  <InputControl
                    type="checkbox"
                    checked={checked}
                    disabled={unavailable}
                    onChange={() =>
                      setChoice((current) => ({
                        ...current,
                        selected: checked
                          ? current.selected.filter((label) => label !== option.label)
                          : [...current.selected, option.label],
                      }))
                    }
                  />
                  <Icon name={option.icon} />
                  <span>{option.label}</span>
                  <Icon name={checked ? "check" : "plus"} className="cause-toggle" />
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <label className="field cause-additional">
        Another cause (optional)
        <InputControl
          ref={additionalInput}
          errorName="interests"
          value={choice.additional}
          maxLength={remaining}
          placeholder="Add a cause that matters to you"
          onChange={(event) =>
            setChoice((current) => ({ ...current, additional: event.target.value }))
          }
        />
      </label>
      <InputControl type="hidden" name="interests" value={value} />
      <p className="fine" aria-live="polite">
        {choice.selected.length
          ? `${choice.selected.length} ${choice.selected.length === 1 ? "cause" : "causes"} selected${choice.additional.trim() ? ", plus your own" : ""}.`
          : choice.additional.trim()
            ? "Your own causes are included."
            : "You can also skip this for now."}
        {value.length > 160 && value.length <= 200
          ? ` ${200 - value.length} characters available for your choices.`
          : ""}
      </p>
      {value.length > 200 ? (
        <p className="banner bad" role="alert">
          Your existing entries are kept. Shorten your additional causes before saving.
        </p>
      ) : null}
    </fieldset>
  );
}
