import type { CatalogueUsage } from "@mokly/model";

import type {
  Box,
  ElementBoundary,
  ElementLayers,
  FrameEvent,
  InstanceBoundary,
  InstanceBoxModel,
  MountedFrame,
} from "../frame_adapter.js";

import { FrameError } from "./frame_error.js";
import { notifyFrameListeners } from "./frame_event_listeners.js";
import { ownFrame } from "./frame_mount.js";
import { localFrameAccess } from "./same_origin_access.js";
import {
  assignedFrameResource,
  createMountAuthentication,
  type AuthenticatedDocument,
  type MountAuthentication,
} from "./same_origin_identity.js";
import { initialFrameLoad } from "./same_origin_load.js";
import { listenForFrameActivations } from "./same_origin_navigation.js";

interface LocalOperations {
  updateUsage(usage: CatalogueUsage): void;
  list(): readonly InstanceBoundary[];
  highlight(keys: readonly string[], mode: "off" | "highlight" | "pick"): void;
  scroll(key: string): void;
  boxModel(key: string): InstanceBoxModel | null;
  contentBox(): Box | null;
  listLayers(): ElementLayers;
  listElements(elements: readonly number[]): readonly ElementBoundary[];
  elementBoxModel(element: number): InstanceBoxModel | null;
  scrollToElement(element: number): void;
  pickElements(active: boolean): void;
  subscribe(enabled: boolean): void;
  canvasScroll(forward: boolean): void;
  canvasKeys(keys: readonly string[]): void;
  scrollBy(deltaY: number): void;
  inspect(on: boolean): void;
  dispose(): void;
}

/** Load/session ownership, with no probe handshake or consumer script permission. */
export function mountLocalDocument(
  frame: HTMLIFrameElement,
  url: URL,
  create: (
    doc: AuthenticatedDocument,
    emit: (event: FrameEvent) => void,
  ) => LocalOperations,
  cancellation?: AbortSignal,
  initialListener?: (event: FrameEvent) => void,
): Promise<MountedFrame> {
  const win = frame.ownerDocument.defaultView!;
  return new Promise((resolve, reject) => {
    const listeners = new Set<(event: FrameEvent) => void>(
      initialListener ? [initialListener] : [],
    );
    const controller = new AbortController();
    const signal = controller.signal;
    let initialSubscription = initialListener;
    let activationController: AbortController | undefined;
    let activationDocument: AuthenticatedDocument | undefined;
    let operationsDocument: AuthenticatedDocument | undefined;
    let documentWatch: number | undefined;
    let mountAuthentication: MountAuthentication | undefined;
    let operations: LocalOperations | undefined;
    let disposed = false;
    let release = () => {};
    // The document may load for as long as the server needs. Before acceptance,
    // a load without an authenticated document gives the mount five seconds
    // to see one.
    let timer: number | undefined;
    let accepted = false;
    // Whether this mount navigated the frame to its document, and whether it
    // did so again after a load of another document.
    let navigated = false;
    let navigatedAgain = false;
    // The runtime keeps its measurement for later picks and shares objects
    // with this realm, so the host gets copies of every event and result.
    const emit = (event: FrameEvent) =>
      notifyFrameListeners(win, listeners, structuredClone(event));
    const disposeActivation = () => {
      activationController?.abort();
      activationController = undefined;
      activationDocument = undefined;
    };
    const adoptActivationDocument = (doc: AuthenticatedDocument) => {
      if (activationDocument === doc) return;
      disposeActivation();
      activationDocument = doc;
      activationController = new AbortController();
      listenForFrameActivations(
        doc,
        activationController.signal,
        () => listeners.size > 0,
        emit,
      );
    };
    const disposeOperations = () => {
      operations?.dispose();
      operations = undefined;
      operationsDocument = undefined;
    };
    const stopDocumentWatch = () => {
      if (documentWatch === undefined) return;
      win.clearInterval(documentWatch);
      documentWatch = undefined;
    };
    const inspectReplacementDocument = () => {
      try {
        const doc = localFrameAccess(frame).document();
        const authenticated = mountAuthentication?.authenticateAssignedDocument(
          doc,
          url,
        );
        if (authenticated && authenticated !== activationDocument) {
          disposeOperations();
          adoptActivationDocument(authenticated);
        }
      } catch {
        /* The load handler owns final origin failure reporting. */
      }
    };
    // A page may render for as long as the server needs, so the fast check
    // runs for about five seconds at the browser's 4 ms clamp, then slows.
    const watchReplacementDocument = () => {
      if (documentWatch !== undefined) return;
      let fastChecks = 1250;
      inspectReplacementDocument();
      documentWatch = win.setInterval(() => {
        inspectReplacementDocument();
        if (--fastChecks !== 0 || documentWatch === undefined) return;
        win.clearInterval(documentWatch);
        documentWatch = win.setInterval(inspectReplacementDocument, 100);
      }, 0);
    };
    const disposeDocument = () => {
      stopDocumentWatch();
      disposeActivation();
      disposeOperations();
    };
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      controller.abort();
      cancellation?.removeEventListener("abort", dispose);
      disposeDocument();
      win.clearTimeout(timer);
      listeners.clear();
      initialSubscription = undefined;
      release();
      reject(new FrameError("disposed"));
    };
    const run = async <T>(operation: () => T): Promise<T> => {
      if (disposed) throw new FrameError("disposed");
      try {
        const result = operation();
        await Promise.resolve();
        if (disposed) throw new FrameError("disposed");
        return structuredClone(result);
      } catch (error) {
        throw error instanceof FrameError
          ? error
          : new FrameError(
              error === "limit" ||
                error === "missing-instance" ||
                error === "unavailable"
                ? error
                : "invalid-boundary",
            );
      }
    };
    const awaitAcceptedDocument = () => {
      win.clearTimeout(timer);
      timer = win.setTimeout(() => {
        reject(new FrameError("timeout"));
        dispose();
      }, 5000);
    };
    const adoptLoadedDocument = () => {
      const doc = localFrameAccess(frame).document();
      if (!doc || doc.defaultView?.frameElement !== frame) {
        reject(new FrameError("origin"));
        dispose();
        return;
      }
      const authenticated = mountAuthentication?.authenticateAssignedDocument(
        doc,
        url,
      );
      if (!authenticated) {
        // A reused frame can still finish an earlier navigation, such as the
        // document that the browser restores at Back. That load belongs to no
        // mount, so this mount navigates once more to its own document.
        if (!accepted && navigated && !navigatedAgain) {
          navigatedAgain = true;
          localFrameAccess(frame).replace(url);
          awaitAcceptedDocument();
          return;
        }
        if (!accepted && (navigated || assignedFrameResource(frame, url))) {
          awaitAcceptedDocument();
          return;
        }
        reject(new FrameError("origin"));
        dispose();
        return;
      }
      if (operationsDocument === authenticated) return;
      if (new URL(authenticated.URL).hash !== url.hash) {
        try {
          authenticated.defaultView.location.replace(url.href);
        } catch {
          reject(new FrameError("origin"));
          dispose();
          return;
        }
      }
      stopDocumentWatch();
      disposeOperations();
      disposeActivation();
      win.clearTimeout(timer);
      operations = create(authenticated, emit);
      operationsDocument = authenticated;
      operations.subscribe(listeners.size > 0);
      accepted = true;
      resolve({
        updateUsage: (usage) => run(() => operations!.updateUsage(usage)),
        listInstanceBoundaries: () => run(() => operations!.list()),
        highlight: (keys, mode) => run(() => operations!.highlight(keys, mode)),
        scrollTo: (key) => run(() => operations!.scroll(key)),
        boxModel: (key) => run(() => operations!.boxModel(key)),
        contentBox: () => run(() => operations!.contentBox()),
        listElements: () => run(() => operations!.listLayers()),
        listElementBoundaries: (elements) =>
          run(() => operations!.listElements(elements)),
        elementBoxModel: (element) =>
          run(() => operations!.elementBoxModel(element)),
        scrollToElement: (element) =>
          run(() => operations!.scrollToElement(element)),
        pickElements: (active) => run(() => operations!.pickElements(active)),
        canvasScroll: (forward) => run(() => operations!.canvasScroll(forward)),
        canvasKeys: (keys) => run(() => operations!.canvasKeys(keys)),
        scrollBy: (deltaY) => run(() => operations!.scrollBy(deltaY)),
        inspect: (on) => run(() => operations!.inspect(on)),
        subscribe(listener) {
          if (disposed) throw new FrameError("disposed");
          if (initialSubscription === listener) {
            initialSubscription = undefined;
            return () => {
              listeners.delete(listener);
              operations?.subscribe(listeners.size > 0);
            };
          }
          const subscription = (event: FrameEvent) => listener(event);
          listeners.add(subscription);
          operations?.subscribe(true);
          return () => {
            listeners.delete(subscription);
            operations?.subscribe(listeners.size > 0);
          };
        },
        dispose,
      });
    };
    frame.addEventListener("load", adoptLoadedDocument, { signal });
    cancellation?.addEventListener("abort", dispose, { once: true });
    if (cancellation?.aborted) {
      dispose();
      return;
    }
    frame.setAttribute("sandbox", "allow-same-origin");
    release = ownFrame(frame, dispose);
    win.addEventListener("pagehide", dispose, { signal });
    try {
      const current = localFrameAccess(frame).document();
      mountAuthentication = createMountAuthentication(frame, current, url);
      if (mountAuthentication.transferredDocument)
        adoptActivationDocument(mountAuthentication.transferredDocument);
      watchReplacementDocument();
      const action = initialFrameLoad(frame, current, url, mountAuthentication);
      if (action === "adopt") adoptLoadedDocument();
      else if (action === "replace") {
        navigated = true;
        localFrameAccess(frame).replace(url);
      }
    } catch {
      reject(new FrameError("origin"));
      dispose();
    }
  });
}
