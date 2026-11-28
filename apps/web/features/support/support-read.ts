/** Invalidating private data also invalidates every response already in flight. */
export class SupportRead {
  private controller: AbortController | null = null;

  begin() {
    this.invalidate();
    const controller = new AbortController();
    this.controller = controller;
    return controller;
  }

  accepts(controller: AbortController) {
    return this.controller === controller && !controller.signal.aborted;
  }

  finish(controller: AbortController) {
    if (!this.accepts(controller)) return false;
    this.controller = null;
    return true;
  }

  invalidate() {
    this.controller?.abort();
    this.controller = null;
  }
}
