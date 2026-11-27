"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePlatform } from "./provider";
import { Icon, type IconName } from "./icons";
import { SignOut } from "./sign-out";

export function MobileNavigation({
  items,
  className = "",
  label = "Open navigation",
  triggerLabel,
}: {
  items: readonly (readonly [string, string, IconName])[];
  className?: string;
  label?: string;
  triggerLabel?: string;
}) {
  const { user, loading } = usePlatform(),
    [open, setOpen] = useState(false),
    dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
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
        ref={trigger}
        className={`icon-button mobile-navigation-trigger ${className}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Icon name="menu" />
        {triggerLabel ? <span>{triggerLabel}</span> : null}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="navigation-dialog"
            aria-labelledby="mobile-navigation-heading"
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
          >
            <div className="location-dialog-head">
              <div>
                <p className="kicker">URBANKIND</p>
                <h2 id="mobile-navigation-heading">All sections</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close navigation"
                onClick={close}
              >
                <Icon name="close" />
              </button>
            </div>
            <nav aria-label="All sections">
              {items.map(([href, label, icon]) => (
                <Link key={href} href={href} onClick={close}>
                  <Icon name={icon} />
                  {label}
                  <Icon name="chevron" className="navigation-arrow" />
                </Link>
              ))}
              {user?.organisations.length ? (
                <Link href="/workspace" onClick={close}>
                  <Icon name="briefcase" />
                  Organisation workspace
                </Link>
              ) : null}
              {user ? (
                <Link href="/settings" onClick={close}>
                  <Icon name="settings" />
                  Settings
                </Link>
              ) : null}
              {user?.admin ? (
                <Link href="/admin" onClick={close}>
                  <Icon name="shield" />
                  Administration
                </Link>
              ) : null}
              {!user && !loading ? (
                <>
                  <Link href="/signup" onClick={close}>
                    <Icon name="user" />
                    Create an account
                  </Link>
                  <Link href="/login" onClick={close}>
                    <Icon name="chevron" />
                    Sign in
                  </Link>
                </>
              ) : null}
            </nav>
            {user ? <SignOut /> : null}
          </dialog>,
          document.body,
        )}
    </>
  );
}
