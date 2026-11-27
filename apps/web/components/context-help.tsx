"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";

/** Optional guidance stays out of the task flow, with explicit keyboard and touch access. */
export function ContextHelp({ label, children }: { label: string; children: ReactNode }) {
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  function close(restoreFocus = false) {
    setPosition(null);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!position) return;
    panel.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent | FocusEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !trigger.current?.contains(event.target as Node)
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const resize = () => close(true);
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node && panel.current?.contains(event.target))) close(true);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [position]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="context-help-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={!!position}
        aria-controls={position ? id : undefined}
        onClick={() => {
          if (position) return close();
          const rect = trigger.current!.getBoundingClientRect();
          const width = Math.min(320, window.innerWidth - 32);
          setPosition({
            width,
            left: Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)),
            top: Math.max(16, Math.min(rect.bottom + 8, window.innerHeight - 220)),
          });
        }}
      >
        <Icon name="info" />
      </button>
      {position
        ? createPortal(
            <div
              ref={panel}
              id={id}
              className="context-help-panel"
              role="dialog"
              aria-label={label}
              tabIndex={-1}
              style={{ ...position, maxHeight: `calc(100dvh - ${position.top + 16}px)` }}
            >
              <div className="context-help-header">
                <strong>{label}</strong>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close help"
                  onClick={() => close(true)}
                >
                  <Icon name="close" />
                </button>
              </div>
              <div className="context-help-body">{children}</div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
