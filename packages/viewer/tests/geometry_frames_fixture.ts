/** A shell root whose window runs its animation frames on `flush`. */
export function animationFrames(): {
  flush(): void;
  resizeDisconnects(): number;
  resizeObservations(): number;
  root: HTMLElement;
} {
  let sequence = 0;
  let disconnects = 0;
  let observations = 0;
  const pending = new Map<number, FrameRequestCallback>();
  class ResizeObserver {
    disconnect() {
      disconnects += 1;
    }
    observe() {
      observations += 1;
    }
  }
  const root = {
    addEventListener() {},
    ownerDocument: {
      defaultView: {
        addEventListener() {},
        cancelAnimationFrame(id: number) {
          pending.delete(id);
        },
        removeEventListener() {},
        requestAnimationFrame(callback: FrameRequestCallback) {
          const id = ++sequence;
          pending.set(id, callback);
          return id;
        },
        ResizeObserver,
      },
    },
    removeEventListener() {},
  } as unknown as HTMLElement;
  return {
    root,
    flush() {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(performance.now());
    },
    resizeDisconnects: () => disconnects,
    resizeObservations: () => observations,
  };
}
