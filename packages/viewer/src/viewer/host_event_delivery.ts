/**
 * Host events in the order of their frame events. An event that waits for a
 * value, such as the description of its element, holds every later event
 * behind it. An event that waits for nothing, while no event waits, reaches
 * the host at once.
 */
export class OrderedDelivery {
  private tail: Promise<void> | undefined;

  run<T>(waiting: Promise<T> | null, deliver: (value: T | null) => void): void {
    const previous = this.tail;
    if (!previous && !waiting) {
      deliver(null);
      return;
    }
    const delivered = (async () => {
      await previous;
      deliver(waiting ? await waiting : null);
    })();
    const tail = delivered.catch((error: unknown) => {
      // A host callback's exception stays uncaught, as from a frame event,
      // and the later events still come.
      queueMicrotask(() => {
        throw error;
      });
    });
    this.tail = tail;
    void tail.then(() => {
      if (this.tail === tail) this.tail = undefined;
    });
  }
}
