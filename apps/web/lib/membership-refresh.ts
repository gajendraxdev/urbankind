/** Reconnect/focus refresh plus modest polling, only while the page is visible. */
export function subscribeMembershipRefresh(
  refresh: () => void,
  poll = true,
  host: {
    window: Pick<
      Window,
      "addEventListener" | "removeEventListener" | "setInterval" | "clearInterval"
    >;
    document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  } = { window, document },
) {
  const visibleRefresh = () => {
    if (!host.document.hidden) refresh();
  };
  host.window.addEventListener("focus", visibleRefresh);
  host.window.addEventListener("online", visibleRefresh);
  host.document.addEventListener("visibilitychange", visibleRefresh);
  const timer = poll ? host.window.setInterval(visibleRefresh, 20_000) : null;
  return () => {
    host.window.removeEventListener("focus", visibleRefresh);
    host.window.removeEventListener("online", visibleRefresh);
    host.document.removeEventListener("visibilitychange", visibleRefresh);
    if (timer !== null) host.window.clearInterval(timer);
  };
}
