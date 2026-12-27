import { AccessRetry } from "./access-retry";

/**
 * What the reads of a sandbox, the access check and the viewer that shows its
 * live screens tell each other. One viewer page has one. It stands outside
 * React, so each event counts in the order in which it comes, also when React
 * applies several in one update. Each sandbox goes by its `liveScreensKey`.
 */
export class LiveScreens {
  readonly retry = new AccessRetry();
  private installed: string | undefined;
  private readonly watchers = new Set<() => void>();

  /** The viewer now shows the live screens of this sandbox, or of none. */
  install(sandbox: string | undefined) {
    this.installed = sandbox;
    for (const watcher of [...this.watchers]) watcher();
  }

  /** Whether the reader sees the live screens of this sandbox. */
  shows(sandbox: string | undefined): boolean {
    return sandbox !== undefined && sandbox === this.installed;
  }

  /** Hear each install, after which `shows` gives the new answer. */
  watch(watcher: () => void): () => void {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  }
}
