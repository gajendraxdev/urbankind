import { api, ApiError } from "./api.ts";

export type NotificationItem = {
  id: number;
  title: string;
  href: string;
  kind: string;
  read: boolean;
  created_at: string;
};
export type NotificationPage = {
  notifications: NotificationItem[];
  unreadCount: number;
  latestId: number | null;
};
type Snapshot = NotificationPage & { owner: string | null; loading: boolean; error: string | null };
type Request = (path: string, init?: RequestInit) => Promise<unknown>;
const empty: Snapshot = {
  notifications: [],
  unreadCount: 0,
  latestId: null,
  owner: null,
  loading: false,
  error: null,
};

/** One account-scoped store for the badge and inbox; late responses never cross accounts. */
export class NotificationStore {
  private state: Snapshot = empty;
  private listeners = new Set<() => void>();
  private generation = 0;
  private controller: AbortController | null = null;
  private inFlight: Promise<void> | null = null;
  private mutation: Promise<void> = Promise.resolve();
  private mutating = false;
  private account = 0;
  constructor(privateRequest: Request = api) {
    this.request = privateRequest;
  }
  private request: Request;
  getSnapshot = () => this.state;
  getServerSnapshot = () => empty;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(state: Snapshot) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
  cancel = () => {
    this.generation++;
    this.controller?.abort();
    this.controller = null;
    this.inFlight = null;
  };
  setUser = (owner: string | null) => {
    if (owner === this.state.owner) return;
    this.cancel();
    this.account++;
    this.mutating = false;
    this.mutation = Promise.resolve();
    this.update({ ...empty, owner, loading: !!owner });
  };
  refresh = (): Promise<void> => {
    const owner = this.state.owner;
    if (!owner || this.mutating) return Promise.resolve();
    if (this.inFlight) return this.inFlight;
    const generation = ++this.generation,
      controller = new AbortController();
    this.controller = controller;
    const pending = (async () => {
      try {
        const page = (await Promise.resolve().then(() =>
          this.request("/notifications", {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          }),
        )) as NotificationPage;
        if (generation === this.generation && owner === this.state.owner)
          this.update({ ...page, owner, loading: false, error: null });
      } catch (error) {
        if (generation !== this.generation || owner !== this.state.owner) return;
        if (error instanceof ApiError && error.status === 401)
          this.update({ ...empty, owner, error: "Sign in again to load notifications." });
        else
          this.update({
            ...this.state,
            loading: false,
            error: "Could not refresh notifications. Please retry.",
          });
      } finally {
        if (generation === this.generation) {
          this.inFlight = null;
          this.controller = null;
        }
      }
    })();
    this.inFlight = pending;
    return pending;
  };
  private change(path: string, body: unknown, id?: number) {
    const owner = this.state.owner,
      account = this.account;
    const operation = this.mutation
      .catch(() => {})
      .then(async () => {
        if (!owner || this.account !== account) return;
        this.mutating = true;
        this.cancel();
        try {
          const result = (await this.request(path, {
            method: "POST",
            body: JSON.stringify(body),
            keepalive: true,
            signal: AbortSignal.timeout(10000),
          })) as { unreadCount: number; throughId?: number | null };
          if (this.account !== account) return;
          this.update({
            ...this.state,
            loading: false,
            error: null,
            unreadCount: result.unreadCount,
            notifications: this.state.notifications.map((n) =>
              n.id === id ||
              (id === undefined && result.throughId != null && n.id <= result.throughId)
                ? { ...n, read: true }
                : n,
            ),
          });
        } catch (error) {
          if (this.account === account)
            this.update({
              ...this.state,
              loading: false,
              error: "Could not mark notifications as read. Please retry.",
            });
          throw error;
        } finally {
          if (this.account === account) this.mutating = false;
        }
        if (this.account === account) await this.refresh();
      });
    this.mutation = operation;
    return operation;
  }
  markRead = (id: number) => this.change(`/notifications/${id}/read`, {}, id);
  markAllRead = () =>
    this.state.latestId === null
      ? Promise.resolve()
      : this.change("/notifications/read", { throughId: this.state.latestId });
}
