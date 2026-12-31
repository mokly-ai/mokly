/**
 * The elements of one canvas frame and the state of each one's load, and
 * the standby under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md): the
 * element that loads the next screen's page behind the live page, its mount,
 * and its state. `frame_elements.ts` gives each element its number,
 * `frame_standby.ts` mounts a standby, and `frame_mount_hook.ts` takes it at
 * the switch.
 */

import type {
  FrameEvent,
  FrameMount,
  FrameOpening,
  MountedFrame,
} from "@mokly/frame";
import { cancelFrameMount } from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { runCleanup } from "./cleanup.js";
import type { LiveScreenFrame } from "./live_screens.js";

/** The state of the current load of an element's page. */
export type FrameLoadState = "failed" | "loading" | "painted" | "ready";

/**
 * One element of a frame, keyed by its number, and the state of its current
 * load. The element keeps its record from standby to live element to
 * picture, so its paint goes with it.
 */
export interface FrameElement {
  /** The number of the element, its React key. */
  readonly generation: number;
  /** The screen whose page the element loads. */
  page: string | undefined;
  state: FrameLoadState;
  /** Whether the canvas showed the frame after the page of this load painted. */
  seen: boolean;
  /** The seen document while new mounts load, until one of them is ready. */
  seenDocument?: Document | undefined;
  /** The attributes that the element opened with, which a picture keeps. */
  src: string | undefined;
  sandbox: FrameOpening["sandbox"] | undefined;
}

/**
 * An element that the reader saw: its page painted with the `src` that the
 * element opened with, in a frame that the canvas showed. Only such an
 * element becomes a picture, so a standby that painted behind the cover and
 * a page that painted only in a hidden frame never do.
 */
export interface FramePicture extends FrameElement {
  state: "painted";
  seen: true;
  src: string;
}

/** Whether `element` showed its page, so it can stay as a picture. */
export function shownElement(element: FrameElement): element is FramePicture {
  return (
    element.state === "painted" && element.seen && element.src !== undefined
  );
}

/**
 * Start a load of the element's page with a new mount. The returned function
 * ends the load once the mount is ready. The page stays seen when this mount
 * and those that it replaced kept its document, as same-origin mounts of
 * other fragments do.
 */
export function startPageLoad(
  record: FrameElement,
  element: HTMLIFrameElement,
): () => void {
  if (record.seen) record.seenDocument = element.contentDocument ?? undefined;
  record.state = "loading";
  record.seen = false;
  return () => {
    const seen = record.seenDocument;
    record.seenDocument = undefined;
    if (seen && element.contentDocument === seen) record.seen = true;
  };
}

/** A new element with the number `generation` that loads `page`. */
export function newFrameElement(
  generation: number,
  page: string | undefined,
): FrameElement {
  return {
    generation,
    page,
    state: "loading",
    seen: false,
    src: undefined,
    sandbox: undefined,
  };
}

/** The page that a frame's standby should load. */
export interface FrameStandbyTarget {
  /** Names the standby and each of its loads: another key loads again. */
  key: string;
  /** The standby of the owner that the frame's standby belongs to. */
  id: number;
  page: string;
  source: string;
  /** The `detailId` of the page's family when the standby loaded. */
  detailId: string | undefined;
  /** The live document of the page, where the frame runs it live. */
  screen?: LiveScreenFrame | undefined;
}

/** The canvas settings with which a document forwards its input. */
type CanvasSettings = Required<Pick<FrameMount, "canvasKeys" | "canvasScroll">>;

/**
 * One standby of a frame, which its element and its mount share. Before the
 * switch no session exists, so no listener of the shell hears its mount.
 */
export interface FrameStandby extends FrameElement, FrameStandbyTarget {
  page: string;
  /** The attributes of the element, once the frame asked the adapter. */
  opening?: { value: FrameOpening | undefined };
  /** The element, which stays recorded when React detaches the ref. */
  element: HTMLIFrameElement | undefined;
  readonly ref: (element: HTMLIFrameElement | null) => void;
  /** Ends the mount, and at the switch the session that takes it. */
  readonly controller: AbortController;
  /** Ends what watches the mount before the switch. */
  readonly watch: AbortController;
  mount: Promise<MountedFrame> | undefined;
  mounted: MountedFrame | undefined;
  /** The usage with which the adapter mounted the page: pending. */
  readonly usage: CatalogueUsage;
  /** The canvas settings at the mount, when the mount forwards canvas input. */
  settings: CanvasSettings | undefined;
  /** The mount's receiver, which drops each event until the switch. */
  readonly receiver: (event: FrameEvent) => void;
  /** The session's receiver, from the switch on. */
  forward: ((event: FrameEvent) => void) | undefined;
  /** Whether the live element is the standby's element. */
  claimed: boolean;
  /** Whether a session took the mount at the switch. */
  adopted: boolean;
  /** How many effects hold the standby, and whether it was let go. */
  holders: number;
  released: boolean;
}

const pendingUsage: CatalogueUsage = { status: "pending" };

/** A new standby of `target` whose element has the number `generation`. */
export function newFrameStandby(
  target: FrameStandbyTarget,
  generation: number,
): FrameStandby {
  const standby: FrameStandby = {
    ...target,
    generation,
    element: undefined,
    ref: (element) => {
      if (element) standby.element = element;
    },
    controller: new AbortController(),
    watch: new AbortController(),
    mount: undefined,
    mounted: undefined,
    usage: pendingUsage,
    settings: undefined,
    receiver: (event) => standby.forward?.(event),
    forward: undefined,
    state: "loading",
    seen: false,
    src: undefined,
    sandbox: undefined,
    claimed: false,
    adopted: false,
    holders: 0,
    released: false,
  };
  return standby;
}

/** Whether a live element can still take the standby. */
export function standbyUsable(standby: FrameStandby): boolean {
  return standby.state !== "failed" && !standby.released;
}

/**
 * Whether the load of a standby may still report: a released standby
 * reports nothing, so a late end or paint of its load changes no standby
 * that replaced it.
 */
export function standbyReports(standby: FrameStandby): boolean {
  return !standby.released;
}

/**
 * Take the standby at the switch, when the live element is its element and
 * shows its page. The live element then owns the element in any case. It
 * takes the mount only of a standby that has not failed, and no event of the
 * mount reaches the shell before this call.
 */
export function takeStandby(
  standby: FrameStandby | undefined,
  element: HTMLIFrameElement,
  source: string,
): FrameStandby | undefined {
  if (!standby || standby.element !== element) return;
  standby.claimed = true;
  if (
    standby.adopted ||
    !standbyUsable(standby) ||
    !standby.mount ||
    standby.source !== source
  )
    return;
  standby.adopted = true;
  standby.watch.abort();
  return standby;
}

/**
 * Let a standby go that no session took: its mount ends, also one that
 * settles later, and its page goes with its element.
 */
export function releaseStandby(standby: FrameStandby): void {
  if (standby.adopted || standby.released) return;
  standby.released = true;
  const { element, mounted } = standby;
  runCleanup([
    () => standby.controller.abort(),
    () => standby.watch.abort(),
    () => mounted?.dispose(),
    () => {
      if (element && !standby.claimed) cancelFrameMount(element);
    },
  ]);
}
