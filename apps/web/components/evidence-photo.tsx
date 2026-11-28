"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { PhotoCredit } from "./photo-credit";
import { Photo } from "./photo";

export function EvidencePhoto({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <>
      <button
        type="button"
        className="evidence-photo"
        ref={trigger}
        onClick={() => setOpen(true)}
        aria-label="Expand photo"
      >
        <Photo className="detail-photo" src={src} alt={alt} size="detail" loading="eager" />
        <span>
          <Icon name="search" />
          View full photo
        </span>
      </button>
      <PhotoCredit src={src} />
      {open
        ? createPortal(
            <dialog
              ref={dialog}
              className="photo-viewer"
              aria-labelledby={id}
              onCancel={(event) => {
                event.preventDefault();
                close();
              }}
              onClick={(event) => {
                if (event.target === event.currentTarget) close();
              }}
            >
              <header>
                <h2 id={id}>Photo</h2>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close photo"
                  onClick={close}
                >
                  <Icon name="close" />
                </button>
              </header>
              <img src={src} alt={alt} />
              <PhotoCredit src={src} />
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
