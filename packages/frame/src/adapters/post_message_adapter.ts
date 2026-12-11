import type {
  FrameAdapter,
  FrameEvent,
  MountedFrame,
} from "../frame_adapter.js";
import { externalUrl } from "../navigation/external.js";
import { hostOrigin, origin } from "../probe/values.js";

import { earlierHandshake, earlierReady } from "./earlier_probe.js";
import { FrameError } from "./frame_error.js";
import { notifyFrameListeners } from "./frame_event_listeners.js";
import { frameUrl, ownFrame } from "./frame_mount.js";
import {
  frameEvents,
  frameUsage,
  knownKey,
  wireEvents,
} from "./frame_usage.js";
import { elementPickState, messageElements } from "./message_elements.js";
import { messageInspection } from "./message_inspection.js";
import { messageStateChannel } from "./message_state_channel.js";
import { messageTransport } from "./message_transport.js";
import { probeFrameEvent } from "./probe_events.js";

/** Explicit opt-in for a separately hosted, nonopaque consumer document. */
export function postMessageAdapter(options: {
  frameOrigin: string;
}): FrameAdapter {
  return createPostMessageAdapter(options.frameOrigin, frameUrl);
}

/** The cross-origin adapter that mounts the address `resolveUrl` gives. */
export function createPostMessageAdapter(
  frameOrigin: string,
  resolveUrl: typeof frameUrl,
): FrameAdapter {
  if (!origin(frameOrigin)) throw new FrameError("origin");
  return {
    async mount(frame, view) {
      view.signal?.throwIfAborted();
      const win = frame.ownerDocument.defaultView;
      if (
        !win ||
        !hostOrigin(win.location.origin) ||
        frameOrigin === win.location.origin
      )
        throw new FrameError("origin");
      const url = resolveUrl(frame, view, frameOrigin);
      let usage = frameUsage(view.usage);
      const { canvasInput } = view;
      let canvasScroll = view.canvasScroll;
      // The events that the mount asks for, of those that the session's
      // wire version knows. A version 4 page keeps its own scroll, and a
      // page of version 5 or 4 keeps its own external links.
      const permitted = () =>
        wireEvents(
          frameEvents(usage, canvasInput, canvasScroll),
          transport.version,
        );
      let allowedEvents: ReturnType<typeof permitted> = [];
      url.searchParams.set("mokly-host", win.location.origin);
      const bytes = win.crypto.getRandomValues(new Uint8Array(16));
      const nonce = [...bytes]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      const listeners = new Set<(event: FrameEvent) => void>(
        view.onEvent ? [view.onEvent] : [],
      );
      let initialSubscription = view.onEvent;
      let loaded = false,
        ready = false,
        disposed = false;
      // The document may load for as long as the server needs. Its reply has
      // five seconds after the load.
      let timer: number | undefined;
      let release = () => {};
      let resolveReady: (mounted: MountedFrame) => void;
      let rejectReady: (error: FrameError) => void;
      const completion = new Promise<MountedFrame>((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
      });
      const notify = (event: FrameEvent) =>
        notifyFrameListeners(win, listeners, event);
      const elementPick = elementPickState();
      const dispose = (
        code: "disposed" | "timeout" | "version" = "disposed",
      ) => {
        if (disposed) return;
        if (ready) {
          try {
            transport.send({ type: "dispose" });
          } catch {
            /* The document may already have unloaded. */
          }
        }
        disposed = true;
        elementPick.reset();
        view.signal?.removeEventListener("abort", unload);
        win.clearTimeout(timer);
        win.removeEventListener("message", receive);
        win.removeEventListener("pagehide", unload);
        frame.removeEventListener("load", load);
        transport.dispose(code);
        release();
        if (!ready) rejectReady(new FrameError(code));
        if (code === "timeout") notify({ type: "error", code });
        listeners.clear();
        initialSubscription = undefined;
      };
      const post = (json: string) => {
        if (!frame.contentWindow) throw new FrameError("unavailable");
        frame.contentWindow.postMessage(json, frameOrigin);
      };
      const transport = messageTransport(
        win,
        nonce,
        post,
        () => dispose("timeout"),
        {
          sent: elementPick.sent,
          replied: elementPick.replied,
          settled: (): void => channel.flush(),
          disposed: (code): void => channel.dispose(code),
        },
      );
      const channel = messageStateChannel(transport);
      const subscription = channel.kind();
      const inspecting = channel.kind();
      allowedEvents = permitted();
      const inspectionFailure = () => (disposed ? "disposed" : usage.error);
      const check = (keys: readonly string[]) => {
        const error = inspectionFailure();
        if (error) throw new FrameError(error);
        if (keys.some((key) => !knownKey(usage, key)))
          throw new FrameError("missing-instance");
      };
      const elements = messageElements(
        transport,
        inspectionFailure,
        elementPick,
        channel,
      );
      const subscribeEvents = () =>
        subscription(() => ({
          body: {
            type: "subscribe",
            events: listeners.size ? allowedEvents : [],
          },
        }));
      const subscribed = () => {
        void subscribeEvents().catch((error: unknown) => {
          if (!disposed)
            notify({
              type: "error",
              code: error instanceof FrameError ? error.code : "unavailable",
            });
        });
      };
      const mounted: MountedFrame = {
        ...messageInspection(
          transport,
          channel,
          check,
          () => usage,
          () => disposed,
        ),
        async updateUsage(next) {
          if (disposed) throw new FrameError("disposed");
          usage = frameUsage(next);
          allowedEvents = permitted();
          await Promise.all(
            channel.group(() => [
              elements.stop(),
              mounted.highlight([], "off"),
              subscribeEvents(),
            ]),
          );
          if (disposed) throw new FrameError("disposed");
        },
        async canvasScroll(forward) {
          if (disposed) throw new FrameError("disposed");
          canvasScroll = forward;
          allowedEvents = permitted();
          const response = listeners.size ? await subscribeEvents() : undefined;
          if (response && disposed) throw new FrameError("disposed");
        },
        subscribe(listener) {
          if (disposed) throw new FrameError("disposed");
          if (initialSubscription === listener) {
            initialSubscription = undefined;
            return () => {
              if (listeners.delete(listener) && !listeners.size && !disposed)
                subscribed();
            };
          }
          const subscription = (event: FrameEvent) => listener(event);
          const first = !listeners.size;
          listeners.add(subscription);
          if (first) subscribed();
          return () => {
            if (listeners.delete(subscription) && !listeners.size && !disposed)
              subscribed();
          };
        },
        dispose: () => dispose(),
      };
      const receive = (event: MessageEvent<unknown>) => {
        if (
          disposed ||
          event.source !== frame.contentWindow ||
          event.origin !== frameOrigin ||
          event.ports.length
        )
          return;
        if (loaded && !ready) {
          const earlier = earlierReady(event.data, nonce);
          if (earlier === 3) {
            dispose("version");
            return;
          }
          if (earlier !== undefined) {
            transport.useVersion(earlier);
            allowedEvents = permitted();
          }
        }
        const message = transport.receive(event.data);
        if (!message) return;
        if (!ready) {
          if (loaded && message.type === "ready") {
            ready = true;
            win.clearTimeout(timer);
            if (transport.version === 6) {
              Object.assign(mounted, elements.methods, {
                async inspect(on: boolean) {
                  const reply = await inspecting(() => ({
                    body: { type: "inspect", on },
                  }));
                  if (reply && disposed) throw new FrameError("disposed");
                },
              });
            }
            if (listeners.size) subscribed();
            resolveReady(mounted);
          }
          return;
        }
        if (message.type === "pick-end" || message.type === "error")
          elementPick.ended();
        if (message.type === "error" && message.requestId === null)
          notify({ type: "error", code: message.code });
        if (
          !listeners.size ||
          !allowedEvents.some((type) => type === message.type)
        )
          return;
        if (
          (message.type === "hover" || message.type === "click") &&
          message.key !== null &&
          !knownKey(usage, message.key)
        ) {
          notify({ type: "error", code: "invalid-message" });
          return;
        }
        // A link to the frame's own origin is no external link.
        if (
          message.type === "external-link" &&
          !externalUrl(message.url, frameOrigin)
        ) {
          notify({ type: "error", code: "invalid-message" });
          return;
        }
        const frameEvent = probeFrameEvent(message);
        if (frameEvent) notify(frameEvent);
      };
      const load = () => {
        if (loaded) {
          dispose();
          return;
        }
        loaded = true;
        timer = win.setTimeout(() => dispose("timeout"), 5000);
        try {
          transport.send({ type: "hello" });
          // A page that an earlier Mokly built answers only its own version.
          for (const message of earlierHandshake(nonce)) post(message);
        } catch {
          dispose();
        }
      };
      const unload = () => dispose();
      release = ownFrame(frame, unload);
      view.signal?.addEventListener("abort", unload, { once: true });
      win.addEventListener("message", receive);
      win.addEventListener("pagehide", unload);
      frame.addEventListener("load", load);
      frame.setAttribute("sandbox", "allow-same-origin allow-scripts");
      try {
        if (!frame.contentWindow) throw new FrameError("unavailable");
        frame.contentWindow.location.replace(url.href);
      } catch {
        dispose();
      }
      return completion;
    },
  };
}
