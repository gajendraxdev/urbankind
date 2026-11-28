"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { FieldError, useFieldIssue, useFormValidation } from "./form-validation";

type Option = { value: string; label: string; disabled?: boolean };
function text(node: ReactNode): string {
  return Children.toArray(node)
    .map((child): string => {
      if (isValidElement<{ children?: ReactNode }>(child)) return text(child.props.children);
      return String(child);
    })
    .join("");
}

/** One styled listbox for settings and civic forms; the native backing field
 * preserves FormData, required validation, disabled fieldsets and form reset. */
export function Select({
  children,
  value,
  defaultValue,
  onValueChange,
  name,
  required,
  disabled,
  renderOption,
  "aria-label": label,
}: {
  children: ReactNode;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  renderOption?: (value: string, label: string) => ReactNode;
  "aria-label": string;
}) {
  const options = Children.toArray(children)
    .filter(isValidElement)
    .map((child) => {
      const props = child.props as { value?: string; children: ReactNode; disabled?: boolean };
      return {
        value: String(props.value ?? text(props.children)),
        label: text(props.children),
        disabled: props.disabled,
      } satisfies Option;
    });
  const initial = defaultValue ?? options.find((o) => !o.disabled)?.value ?? "";
  const [localValue, setLocalValue] = useState(initial);
  const selectedValue = value ?? localValue;
  const selectedIndex = options.findIndex((o) => o.value === selectedValue);
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<CSSProperties>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const native = useRef<HTMLSelectElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ value: "", time: 0 });
  const id = useId();
  const fieldId = `${id}-control`,
    issue = useFieldIssue(fieldId),
    validation = useFormValidation();

  function show(last = false) {
    if (!trigger.current || trigger.current.matches(":disabled") || !options.length) return;
    const eligible = options.map((o, i) => (!o.disabled ? i : -1)).filter((i) => i >= 0);
    setActive(
      selectedIndex >= 0 && !options[selectedIndex].disabled
        ? selectedIndex
        : ((last ? eligible.at(-1) : eligible[0]) ?? 0),
    );
    setOpen(true);
  }
  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled || trigger.current?.matches(":disabled")) return;
    setLocalValue(option.value);
    setInvalid(false);
    validation?.clearField(fieldId);
    onValueChange?.(option.value);
    setOpen(false);
    trigger.current?.focus();
  }
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const eligible = options.map((o, i) => (!o.disabled ? i : -1)).filter((i) => i >= 0);
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (["Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (open) choose(active);
      else show();
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        show(event.key === "ArrowUp" || event.key === "End");
        return;
      }
      const index = eligible.indexOf(active);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? eligible.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + eligible.length) % eligible.length;
      setActive(eligible[next] ?? 0);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = Date.now();
      const query =
        (now - search.current.time > 700 ? "" : search.current.value) + event.key.toLowerCase();
      search.current = { value: query, time: now };
      const prefix = [...query].every((c) => c === query[0]) ? query[0] : query;
      const start = open ? active : selectedIndex;
      const match = [
        ...eligible.filter((i) => i > start),
        ...eligible.filter((i) => i <= start),
      ].find((i) => options[i].label.toLowerCase().startsWith(prefix));
      if (match !== undefined) {
        if (!open) show();
        setActive(match);
      }
    }
  }

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      if (!trigger.current) return;
      if (trigger.current.matches(":disabled")) {
        setOpen(false);
        return;
      }
      const rect = trigger.current.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      if (rect.bottom < 0 || rect.top > viewportHeight) {
        setOpen(false);
        return;
      }
      const below = viewportHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const up = below < 200 && above > below;
      const maxHeight = Math.max(48, Math.min(300, up ? above : below));
      setPosition({
        position: "fixed",
        width: Math.min(rect.width, window.innerWidth - 24),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - rect.width - 12)),
        maxHeight,
        ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    const observer = new MutationObserver(place);
    const fieldset = trigger.current?.closest("fieldset");
    if (fieldset) observer.observe(fieldset, { attributes: true, attributeFilter: ["disabled"] });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [open, disabled]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    const list = menu.current;
    const option = list?.querySelector<HTMLElement>(`[id="${id}-option-${active}"]`);
    // Scroll only the menu. scrollIntoView can also move the page while the
    // portal's first position is being measured.
    if (list && option) {
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
      else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
    }
    return () => document.removeEventListener("pointerdown", close);
  }, [open, active, id]);

  useEffect(() => {
    const form = native.current?.form;
    const reset = () => {
      setLocalValue(initial);
      setOpen(false);
      setInvalid(false);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initial]);

  return (
    <span className="custom-select">
      <button
        ref={trigger}
        type="button"
        className="select-trigger"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? `${id}-listbox` : undefined}
        aria-activedescendant={open ? `${id}-option-${active}` : undefined}
        aria-required={required || undefined}
        id={`${id}-trigger`}
        aria-invalid={!!issue || invalid || undefined}
        aria-describedby={issue ? `${fieldId}-error` : invalid ? `${id}-error` : undefined}
        disabled={disabled || !options.length}
        data-open={open}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          if (!menu.current?.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <span>
          {selectedIndex >= 0
            ? (renderOption?.(selectedValue, options[selectedIndex].label) ??
              options[selectedIndex].label)
            : "Choose an option"}
        </span>
        <Icon name="chevron-down" className="select-chevron" />
      </button>
      <select
        id={fieldId}
        ref={native}
        className="select-native"
        aria-hidden="true"
        tabIndex={-1}
        name={name}
        value={selectedValue}
        required={required}
        disabled={disabled}
        onChange={(event) => {
          setLocalValue(event.target.value);
          onValueChange?.(event.target.value);
        }}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          trigger.current?.focus();
          show();
        }}
      >
        {children}
      </select>
      <FieldError id={fieldId} />
      {invalid && !issue ? (
        <span id={`${id}-error`} className="select-error" role="alert">
          Please choose {label.toLowerCase()}.
        </span>
      ) : null}
      {open &&
        createPortal(
          <div
            ref={menu}
            id={`${id}-listbox`}
            role="listbox"
            aria-label={label}
            className="select-menu"
            style={position}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={option.value === selectedValue}
                aria-disabled={option.disabled || undefined}
                className="select-option"
                data-active={index === active}
                onPointerMove={() => !option.disabled && setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  choose(index);
                }}
              >
                <span>{renderOption?.(option.value, option.label) ?? option.label}</span>
                {option.value === selectedValue ? <Icon name="check" /> : null}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </span>
  );
}
