"use client";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { usePlatform } from "@/components/provider";
import { NotificationStore } from "@/lib/notification-store";

const Context = createContext<NotificationStore | null>(null);
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = usePlatform(),
    path = usePathname(),
    ref = useRef<NotificationStore | null>(null);
  if (!ref.current) ref.current = new NotificationStore();
  const store = ref.current;
  useEffect(() => {
    store.setUser(user?.id ?? null);
    if (!user) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void store.refresh();
    };
    refresh();
    const timer = setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      store.cancel();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [store, user?.id]);
  useEffect(() => {
    void store.refresh();
  }, [store, path]);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useNotifications() {
  const store = useContext(Context),
    { user } = usePlatform();
  if (!store) throw new Error("NotificationProvider is missing");
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const visible =
    snapshot.owner === (user?.id ?? null)
      ? snapshot
      : { ...store.getServerSnapshot(), loading: !!user };
  return {
    ...visible,
    refresh: store.refresh,
    markRead: store.markRead,
    markAllRead: store.markAllRead,
  };
}
