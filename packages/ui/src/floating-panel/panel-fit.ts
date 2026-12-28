/**
 * The height of the right panel, which fits its content. The stylesheet lays
 * the panel out at its content's height, up to its full height. This module
 * animates each change of that height, such as a change of tab or of a tab's
 * content: the panel keeps no height of its own, and only while it moves does
 * an animation hold its height. A change that the reader makes by hand, with
 * the window, the panel's width, or a part that settles the panel, applies at
 * once, as every change does under reduced motion.
 */

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import type { PanelRoom } from "./panel-room.js";

/** The time of one change of height, in milliseconds. */
const DURATION = 200;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** The room, which the stylesheets of the parts in the panel read. */
const ROOM = "--mbk-panel-room";

/** The mark of a panel whose height moves, which hides its scroll bars. */
const MOVING = "data-float-moving";

/** The panel's height and what the reader sets by hand, in pixels. */
interface Place {
  height: number;
  /** The panel's full height, which the area that holds it sets. */
  limit: number;
  width: number;
}

class PanelFit {
  readonly #observer: ResizeObserver;
  readonly #onRoom: (room: number | undefined) => void;
  readonly #panel: HTMLElement;
  #area: Element | undefined;
  #motion: Animation | undefined;
  #place: Place | undefined;

  constructor(panel: HTMLElement, onRoom: (room: number | undefined) => void) {
    this.#panel = panel;
    this.#onRoom = onRoom;
    this.#observer = new ResizeObserver(() => this.#update());
    this.#observer.observe(panel);
    this.#update();
  }

  /** Turn a panel on its way to a height that a render changed. */
  retarget() {
    if (this.#motion) this.#update();
  }

  /** Take the height of the drawn content at once. */
  settle() {
    this.#place = this.#measure();
    this.#stop();
  }

  disconnect() {
    this.#stop();
    this.#observer.disconnect();
  }

  #update() {
    const last = this.#place;
    const next = this.#measure();
    this.#place = next;
    if (!last || !next) {
      this.#stop();
      return;
    }
    if (
      last.limit !== next.limit ||
      last.width !== next.width ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      this.#stop();
      return;
    }
    if (last.height === next.height) return;
    const from = this.#motion ? this.#panel.offsetHeight : last.height;
    this.#stop();
    if (from !== next.height) this.#start(from, next.height);
  }

  /** The panel's place at its content's height, or none for a sheet. */
  #measure(): Place | undefined {
    const panel = this.#panel;
    const area = panel.offsetParent;
    if (!area || getComputedStyle(panel).maxHeight === "none") {
      panel.style.removeProperty(ROOM);
      this.#onRoom(undefined);
      return undefined;
    }
    // A closed sheet has no area, so a panel can meet its area later.
    if (area !== this.#area) {
      if (this.#area) this.#observer.unobserve(this.#area);
      this.#area = area;
      this.#observer.observe(area);
    }
    const limit = area.clientHeight - 2 * panel.offsetTop;
    const body = panel.querySelector<HTMLElement>(":scope > .mbk-float-body");
    const room = Math.max(0, limit - (body?.offsetTop ?? 0));
    // The stylesheets take the room before the height is read, so a change of
    // the room and the height that follows from it are one change.
    panel.style.setProperty(ROOM, `${room}px`);
    this.#onRoom(room);
    // An important height beats the height that a running animation holds.
    if (this.#motion) panel.style.setProperty("height", "auto", "important");
    const place = {
      height: panel.offsetHeight,
      limit,
      width: panel.offsetWidth,
    };
    if (this.#motion) panel.style.removeProperty("height");
    return place;
  }

  #start(from: number, to: number) {
    // The panel's own height changes each frame, so its observer waits.
    this.#observer.unobserve(this.#panel);
    this.#panel.setAttribute(MOVING, "");
    this.#motion = this.#panel.animate(
      [{ height: `${from}px` }, { height: `${to}px` }],
      { duration: DURATION, easing: EASING },
    );
    this.#motion.onfinish = () => this.#stop();
  }

  /** End a motion, and observe the panel again, which reads its height. */
  #stop() {
    if (!this.#motion) return;
    this.#motion.onfinish = null;
    this.#motion.cancel();
    this.#motion = undefined;
    this.#panel.removeAttribute(MOVING);
    this.#observer.observe(this.#panel);
  }
}

/**
 * Animate the height of a `fitted` panel, and return what it gives to the
 * parts in it. A host that
 * runs no layout, such as a test's document, keeps the stylesheet's height.
 */
export function usePanelFit(
  panel: RefObject<HTMLElement | null>,
  fitted: boolean,
): PanelRoom {
  const fit = useRef<PanelFit | undefined>(undefined);
  const [room, setRoom] = useState<number>();
  useLayoutEffect(() => {
    const element = panel.current;
    if (!fitted || !element || typeof ResizeObserver === "undefined") return;
    if (typeof element.animate !== "function") return;
    const current = new PanelFit(element, setRoom);
    fit.current = current;
    return () => {
      fit.current = undefined;
      current.disconnect();
    };
  }, [fitted, panel]);
  useLayoutEffect(() => fit.current?.retarget());
  return useMemo(() => ({ room, settle: () => fit.current?.settle() }), [room]);
}
