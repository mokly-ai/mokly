import type { FrameAdapter, MountedFrame } from "../frame_adapter.js";
import { origin } from "../probe/values.js";

import { earlierReady } from "./earlier_probe.js";
import { FrameError } from "./frame_error.js";
import { mountedFrameListeners } from "./frame_event_listeners.js";
import { frameUrl, ownFrame } from "./frame_mount.js";
import {
  frameOpening,
  hostedFrameUrl,
  loadFrame,
  trackFrameLoads,
} from "./frame_navigation.js";
import {
  frameEvents,
  frameUsage,
  knownKey,
  wireEvents,
} from "./frame_usage.js";
import { messageCanvasKeys } from "./message_canvas_keys.js";
import { elementPickState, messageElements } from "./message_elements.js";
import { messageHandshake, sessionNonce } from "./message_handshake.js";
import { messageInspect, messageInspection } from "./message_inspection.js";
import { messageLive } from "./message_live.js";
import { messageReturn } from "./message_return.js";
import { messageStateChannel } from "./message_state_channel.js";
import { messageTransport } from "./message_transport.js";
import { deliveredFrameEvent } from "./probe_events.js";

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
  const hostedUrl = hostedFrameUrl(frameOrigin, resolveUrl);
  return {
    opening: frameOpening(hostedUrl),
    async mount(frame, view) {
      trackFrameLoads(frame);
      view.signal?.throwIfAborted();
      const win = frame.ownerDocument.defaultView;
      if (!win) throw new FrameError("origin");
      const url = hostedUrl(frame, view, win.location.origin);
      let usage = frameUsage(view.usage);
      const { canvasInput } = view;
      let canvasScroll = view.canvasScroll;
      // A mount asks only for events that its wire version knows.
      // Version 4 keeps its own scroll. Versions 4 and 5 keep their links.
      const permitted = () =>
        wireEvents(
          frameEvents(usage, canvasInput, canvasScroll),
          transport.version,
        );
      let allowedEvents: ReturnType<typeof permitted> = [];
      const nonce = sessionNonce(win);
      let loaded = false,
        ready = false,
        disposed = false;
      let release: ReturnType<typeof ownFrame> = () => {};
      let resolveReady: (mounted: MountedFrame) => void;
      let rejectReady: (error: FrameError) => void;
      const completion = new Promise<MountedFrame>((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
      });
      const listeners = mountedFrameListeners(
        win,
        view.onEvent,
        () => subscribed(),
        () => disposed,
      );
      const { notify } = listeners;
      const elementPick = elementPickState();
      const dispose = (
        code: "disposed" | "timeout" | "version" = "disposed",
        again = false,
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
        handshake.end();
        returned.end();
        live.clear();
        win.removeEventListener("message", receive);
        frame.removeEventListener("load", load);
        transport.dispose(code);
        release(code, again);
        if (!ready) rejectReady(new FrameError(code));
        if (code === "timeout") notify({ type: "error", code });
        listeners.clear();
      };
      const post = (json: string) => {
        if (!frame.contentWindow) throw new FrameError("unavailable");
        frame.contentWindow.postMessage(json, frameOrigin);
      };
      const transport = messageTransport(
        win,
        nonce,
        post,
        () => (returned.open ? lost() : dispose("timeout")),
        {
          sent: elementPick.sent,
          replied(type, id, reply): void {
            elementPick.replied(type, id, reply);
            live.replied(type, reply);
          },
          settled: (): void => channel.flush(),
          disposed: (code): void => channel.dispose(code),
        },
      );
      const lost = () => dispose("disposed", true);
      const live = messageLive(win, transport, () => disposed, notify, dispose);
      // The document may load for as long as the server needs.
      const handshake = messageHandshake(win, nonce, transport, post, dispose);
      const returned = messageReturn(win, transport, lost);
      const channel = messageStateChannel(transport);
      const subscription = channel.kind();
      const canvasKeys = messageCanvasKeys(
        channel,
        () => transport.version,
        view,
      );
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
        () => usage,
      );
      const subscribeEvents = () =>
        subscription(() => ({
          body: {
            type: "subscribe",
            events: listeners.listening ? allowedEvents : [],
          },
        }));
      const reportFailure = (error: unknown) => {
        if (!disposed)
          notify({
            type: "error",
            code: error instanceof FrameError ? error.code : "unavailable",
          });
      };
      const subscribed = () => void subscribeEvents().catch(reportFailure);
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
          const response = listeners.listening
            ? await subscribeEvents()
            : undefined;
          if (response && disposed) throw new FrameError("disposed");
        },
        canvasKeys: canvasKeys.update,
        startLive: live.start,
        subscribe: listeners.subscribe,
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
        if (message.type === "ready") returned.answered();
        if (!ready) {
          if (loaded && message.type === "ready") {
            ready = true;
            handshake.end();
            // Element methods require the session ids added in version 7.
            if (transport.version >= 6)
              Object.assign(
                mounted,
                messageInspect(channel, () => disposed),
                transport.version >= 7 ? elements.methods : {},
              );
            if (transport.version >= 9)
              mounted.scrollBy = async (deltaY) =>
                transport.send({ type: "scroll-by", deltaY });
            void canvasKeys.start().catch(reportFailure);
            if (listeners.listening) subscribed();
            resolveReady(mounted);
          }
          return;
        }
        if (message.type === "live-state") return live.receive(message.state);
        if (message.type === "pick-end" || message.type === "error")
          elementPick.ended();
        if (message.type === "error" && message.requestId === null)
          notify({ type: "error", code: message.code });
        const frameEvent = deliveredFrameEvent(message, {
          listening: listeners.listening,
          allowed: allowedEvents,
          canvasKeys: canvasKeys.current(),
          usage,
          frameOrigin,
        });
        if (frameEvent) notify(frameEvent);
      };
      const load = () => {
        if (loaded) {
          dispose();
          return;
        }
        loaded = true;
        handshake.greet();
      };
      const unload = () => dispose();
      release = ownFrame(frame, unload, {
        leave: returned.leave,
        back() {
          if (ready) returned.ask();
          else if (loaded) handshake.greet();
          // The browser stopped the load when the page left.
          else loadFrame(frame, url.href, true);
        },
      });
      view.signal?.addEventListener("abort", unload, { once: true });
      win.addEventListener("message", receive);
      frame.addEventListener("load", load);
      try {
        loadFrame(frame, url.href);
      } catch {
        dispose();
      }
      return completion;
    },
  };
}
