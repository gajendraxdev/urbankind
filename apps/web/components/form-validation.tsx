"use client";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useImperativeHandle,
  useMemo,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type FormHTMLAttributes,
  type InputHTMLAttributes,
  type Ref,
  type TextareaHTMLAttributes,
} from "react";
import { ApiError } from "@/lib/api";
import { fieldLengthHint, fieldValidationMessage } from "@/lib/field-validation";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type FieldIssue = {
  id: string;
  label: string;
  message: string;
  target: HTMLElement;
  value: string;
};
export type ValidationController = {
  validate: () => boolean;
  showFieldErrors: (errors: Record<string, string>) => boolean;
  showServerErrors: (error: unknown) => boolean;
  clear: () => void;
  clearField: (id: string) => void;
};
type Group = { target: HTMLElement; name: string; label: string; message?: string };
const Context = createContext<{
  issues: FieldIssue[];
  controller?: ValidationController;
  registerGroup?: (group: Group) => () => void;
}>({
  issues: [],
});
export function useFormValidation() {
  return useContext(Context).controller;
}
export function useFieldIssue(id: string) {
  return useContext(Context).issues.find((issue) => issue.id === id);
}
export function FieldError({ id }: { id: string }) {
  const issue = useFieldIssue(id);
  return issue ? (
    <span id={`${id}-error`} className="field-error" aria-hidden="true">
      {issue.message}
    </span>
  ) : null;
}
function controls(form: HTMLFormElement, includeDisabled = false) {
  return Array.from(form.elements).filter(
    (element): element is Control =>
      (element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement) &&
      (includeDisabled ? element.type !== "hidden" : element.willValidate) &&
      !element.closest("[hidden]"),
  );
}
function fieldValue(control: Control) {
  return (
    control.value +
    (control instanceof HTMLInputElement && ["checkbox", "radio"].includes(control.type)
      ? ":" + control.checked
      : "")
  );
}
function message(control: Control) {
  const v = control.validity;
  return fieldValidationMessage({
    value: control.value,
    type: control.type,
    required: control.required,
    checked: control instanceof HTMLInputElement ? control.checked : undefined,
    minLength: "minLength" in control ? control.minLength : undefined,
    maxLength: "maxLength" in control ? control.maxLength : undefined,
    min: "min" in control ? control.min : undefined,
    max: "max" in control ? control.max : undefined,
    badInput: v.badInput,
    typeMismatch: v.typeMismatch,
    patternMismatch: v.patternMismatch,
    stepMismatch: v.stepMismatch,
    rangeUnderflow: v.rangeUnderflow,
    rangeOverflow: v.rangeOverflow,
    valueMissing: v.valueMissing,
    customError: v.customError ? control.validationMessage : undefined,
    patternMessage: control.dataset.patternMessage,
  });
}
function issueFor(control: Control, text: string): FieldIssue {
  const target =
    control instanceof HTMLSelectElement
      ? (control.closest(".custom-select")?.querySelector<HTMLElement>('[role="combobox"]') ??
        control)
      : control;
  const label =
    control.getAttribute("aria-label") ||
    Array.from(control.labels?.[0]?.childNodes ?? [])
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent?.trim())
      .filter(Boolean)
      .join(" ") ||
    control.name ||
    "Field";
  return { id: control.id, label, message: text, target, value: fieldValue(control) };
}
function focus(issue: FieldIssue) {
  if (!issue.target.isConnected) return;
  const target =
    issue.target instanceof HTMLFormElement
      ? (issue.target.querySelector<HTMLElement>(".form-error-summary") ?? issue.target)
      : issue.target;
  let parent = issue.target.parentElement;
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    parent = parent.parentElement;
  }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center", behavior: "auto" });
}
type Props = Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & {
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    validation: ValidationController,
  ) => void | Promise<void>;
  validationRef?: Ref<ValidationController>;
  validateOnSubmit?: boolean;
};

/** All validation is visible in the document; mobile browser popups are not required. */
export const ValidatedForm = forwardRef<HTMLFormElement, Props>(function ValidatedForm(
  {
    children,
    onSubmit,
    onChange,
    onBlur,
    onReset,
    validationRef,
    validateOnSubmit = true,
    ...props
  },
  forwardedRef,
) {
  const form = useRef<HTMLFormElement>(null),
    [issues, setIssues] = useState<FieldIssue[]>([]),
    prefix = useId();
  const groups = useRef(new Map<string, Group>());
  const registerGroup = useCallback((group: Group) => {
    groups.current.set(group.target.id, group);
    return () => {
      groups.current.delete(group.target.id);
    };
  }, []);
  useImperativeHandle(forwardedRef, () => form.current!);
  const allControls = useCallback(
    (includeDisabled = false) => {
      if (!form.current) return [];
      return controls(form.current, includeDisabled).map((control, index) => {
        if (!control.id) control.id = `${prefix}-field-${index}`;
        return control;
      });
    },
    [prefix],
  );
  const reveal = useCallback((next: FieldIssue[]) => {
    setIssues(next);
    if (next[0]) requestAnimationFrame(() => focus(next[0]));
    return next.length === 0;
  }, []);
  const showFieldErrors = useCallback(
    (errors: Record<string, string>) => {
      const fields = allControls(true),
        next: FieldIssue[] = [],
        unmatched: string[] = [];
      for (const [name, text] of Object.entries(errors)) {
        let grouped = false;
        const matches = fields.filter((control) => {
          const key = control.dataset.errorName ?? control.name;
          return key && (key === name || name.endsWith("." + key));
        });
        for (const control of matches)
          if (!next.some((issue) => issue.id === control.id)) next.push(issueFor(control, text));
        if (!matches.length)
          for (const group of groups.current.values())
            if (
              name === group.name ||
              name.endsWith("." + group.name) ||
              name.startsWith(group.name + ".") ||
              name.includes("." + group.name + ".")
            ) {
              grouped = true;
              if (!next.some((issue) => issue.id === group.target.id))
                next.push({
                  id: group.target.id,
                  target: group.target,
                  label: group.label,
                  message: text,
                  value: "",
                });
            }
        if (!grouped && !matches.length) unmatched.push(text);
      }
      if (unmatched.length && form.current)
        next.push({
          id: `${prefix}-form-error`,
          target: form.current,
          label: "Other details",
          message: [...new Set(unmatched)].join(" "),
          value: "",
        });
      if (next.length) reveal(next);
      return next.length > 0;
    },
    [allControls, reveal, prefix],
  );
  const controller = useMemo<ValidationController>(
    () => ({
      validate: () =>
        reveal([
          ...allControls().flatMap((control) => {
            const error = message(control);
            return error ? [issueFor(control, error)] : [];
          }),
          ...Array.from(groups.current.values())
            .filter((group) => group.message && !group.target.closest("[hidden]"))
            .map((group) => ({
              id: group.target.id,
              target: group.target,
              label: group.label,
              message: group.message!,
              value: "",
            })),
        ]),
      showFieldErrors,
      showServerErrors: (error) => {
        if (!(error instanceof ApiError) || !error.details) return false;
        const fields: Record<string, string> = {};
        const general = error.details.formErrors ?? [];
        if (general.length) fields[""] = general.join(" ");
        for (const issue of error.details.issues ?? [])
          if (issue.path.length) fields[issue.path.join(".")] = issue.message;
        if (!Object.keys(fields).length)
          for (const [name, messages] of Object.entries(error.details.fieldErrors ?? {}))
            if (messages[0]) fields[name] = messages[0];
        return showFieldErrors(fields);
      },
      clear: () => setIssues([]),
      clearField: (id) => setIssues((current) => current.filter((issue) => issue.id !== id)),
    }),
    [allControls, reveal, showFieldErrors],
  );
  useImperativeHandle(validationRef, () => controller, [controller]);
  function recheck(event: FormEvent<HTMLFormElement>, changed = false) {
    const target = event.target;
    if (!(
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ))
      return;
    setIssues((current) =>
      current.flatMap((issue) => {
        if (changed && issue.id !== target.id && issue.target.contains(target)) return [];
        if (issue.id !== target.id || issue.value === fieldValue(target)) return [issue];
        const error = message(target);
        return error ? [issueFor(target, error)] : [];
      }),
    );
  }
  return (
    <Context.Provider value={{ issues, controller, registerGroup }}>
      <form
        {...props}
        ref={form}
        id={props.id ?? `${prefix}-form`}
        tabIndex={props.tabIndex ?? -1}
        aria-invalid={issues.some((issue) => issue.target === form.current) || undefined}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!validateOnSubmit || controller.validate()) void onSubmit(event, controller);
        }}
        onChange={(event) => {
          recheck(event, true);
          onChange?.(event);
        }}
        onBlur={(event) => {
          recheck(event);
          onBlur?.(event);
        }}
        onReset={(event) => {
          controller.clear();
          onReset?.(event);
        }}
      >
        {issues.length ? (
          <div className="form-error-summary" role="alert" tabIndex={-1}>
            <strong>Please check {issues.length === 1 ? "this field" : "these fields"}.</strong>
            <ul>
              {issues.slice(0, 8).map((issue) => (
                <li key={issue.id}>
                  <a
                    href={`#${issue.target.id || issue.id}`}
                    onClick={(event) => {
                      event.preventDefault();
                      focus(issue);
                    }}
                  >
                    {issue.label}: {issue.message}
                  </a>
                </li>
              ))}
            </ul>
            {issues.length > 8 ? <p>Other fields are highlighted below.</p> : null}
          </div>
        ) : null}
        {children}
      </form>
    </Context.Provider>
  );
});

export function ValidationGroup({
  children,
  name,
  label,
  error,
  className,
  as = "div",
  value,
}: {
  children: React.ReactNode;
  name: string;
  label: string;
  error?: string;
  className?: string;
  as?: "div" | "fieldset";
  value?: string;
}) {
  const id = useId(),
    target = useRef<HTMLElement | null>(null),
    context = useContext(Context),
    issue = useFieldIssue(id),
    Tag = as;
  useEffect(() => {
    if (target.current)
      return context.registerGroup?.({ target: target.current, name, label, message: error });
  }, [context.registerGroup, name, label, error]);
  useEffect(() => {
    context.controller?.clearField(id);
  }, [value, context.controller, id]);
  return (
    <Tag
      ref={(element: HTMLDivElement | HTMLFieldSetElement | null) => {
        target.current = element;
      }}
      id={id}
      className={className}
      data-validation-group={name}
      aria-label={label}
      tabIndex={-1}
      aria-invalid={!!issue || undefined}
      aria-describedby={issue ? `${id}-error` : undefined}
    >
      {children}
      <FieldError id={id} />
    </Tag>
  );
}

type Extras = { errorName?: string; hint?: string; patternMessage?: string };
export function InputControl({
  id,
  ref,
  errorName,
  hint,
  patternMessage,
  "aria-describedby": describedBy,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & Extras & { ref?: Ref<HTMLInputElement> }) {
  const generated = useId(),
    controlId = id ?? generated,
    issue = useFieldIssue(controlId);
  const validation = useFormValidation();
  useEffect(() => () => validation?.clearField(controlId), [validation, controlId]);
  const text =
    hint ??
    (props.type === "number"
      ? props.min !== undefined && props.max !== undefined
        ? `From ${props.min} to ${props.max}.`
        : undefined
      : fieldLengthHint(props.minLength, props.maxLength));
  return (
    <>
      <input
        {...props}
        ref={ref}
        id={controlId}
        data-error-name={errorName}
        data-pattern-message={patternMessage}
        aria-invalid={!!issue || props["aria-invalid"] || undefined}
        aria-describedby={
          [describedBy, text ? `${controlId}-hint` : null, issue ? `${controlId}-error` : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
      />
      {text ? (
        <small className="field-hint" id={`${controlId}-hint`} aria-hidden="true">
          {text}
        </small>
      ) : null}
      <FieldError id={controlId} />
    </>
  );
}
export function TextAreaControl({
  id,
  ref,
  errorName,
  hint,
  "aria-describedby": describedBy,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> &
  Omit<Extras, "patternMessage"> & { ref?: Ref<HTMLTextAreaElement> }) {
  const generated = useId(),
    controlId = id ?? generated,
    issue = useFieldIssue(controlId),
    text = hint ?? fieldLengthHint(props.minLength, props.maxLength);
  const validation = useFormValidation();
  useEffect(() => () => validation?.clearField(controlId), [validation, controlId]);
  return (
    <>
      <textarea
        {...props}
        ref={ref}
        id={controlId}
        data-error-name={errorName}
        aria-invalid={!!issue || props["aria-invalid"] || undefined}
        aria-describedby={
          [describedBy, text ? `${controlId}-hint` : null, issue ? `${controlId}-error` : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
      />
      {text ? (
        <small className="field-hint" id={`${controlId}-hint`} aria-hidden="true">
          {text}
        </small>
      ) : null}
      <FieldError id={controlId} />
    </>
  );
}
