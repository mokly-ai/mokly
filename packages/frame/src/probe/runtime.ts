import type { FrameNavigation, InstanceBoundary } from "../frame_adapter.js";

import { canvasKey, canvasPointerInput } from "./canvas_input.js";
import { canvasPointer, type CanvasPointerState } from "./canvas_pointer.js";
import { contentBox } from "./content_box.js";
import { inspection, inspectionError } from "./inspection.js";
import type { ProbeMetadata } from "./metadata.js";
import type {
  ProbeEnvironment,
  ProbeNavigation,
  ProbeRuntimeCallback,
  ProbeRuntimeEvent,
  ProbeSubscription,
} from "./runtime_types.js";
/** One document's event core, independent of its transport and callback realm. */
export const probeRuntime = (
  win: Window,
  metadata: ProbeMetadata,
  environment: ProbeEnvironment,
  navigate: ProbeNavigation,
  send: ProbeRuntimeCallback,
  disposed = () => {},
  pointerState: CanvasPointerState = {},
) => {
  const doc = win.document,
    reader = inspection(doc, metadata);
  const controller = new environment.AbortController();
  const options = { signal: controller.signal, capture: true };
  const passive = { ...options, passive: true };
  const depths: number[] = [];
  for (const [, parent] of metadata.ranges)
    depths.push(parent === null ? 0 : depths[parent]! + 1);
  let events: readonly ProbeSubscription[] = [],
    keys: readonly string[] = [];
  let active = false,
    pending = 0,
    last = 0,
    dirty = false;
  let pointer: MouseEvent | null | false = false;
  let focusPending = false;
  let lastFocus: boolean | null | undefined;
  // Hover and click reuse the last measurement, or its error, until the
  // next geometry event, `list`, or `highlight`, because one list of a large
  // page can take longer than a frame.
  let listed: (() => readonly InstanceBoundary[]) | undefined;
  const measure = () => {
    try {
      const boundaries = reader.__list();
      listed = () => boundaries;
    } catch (error) {
      listed = () => {
        throw error;
      };
    }
    return listed();
  };
  const list = () => (listed ? listed() : measure());
  const emit = (event: Exclude<ProbeRuntimeEvent, { type: "error" }>) => {
    if (events.includes(event.type)) send(event);
  };
  const run = <T>(operation: () => T): T => {
    try {
      return operation();
    } catch (error) {
      active = false;
      throw error;
    }
  };
  const fail = (error: unknown) => {
    active = false;
    send({ type: "error", code: inspectionError(error) });
  };
  const point = (event: MouseEvent | null) => {
    let boundary: InstanceBoundary | undefined;
    let deepest = -1;
    if (event) {
      const { clientX, clientY } = event;
      // A pointer exit needs no measurement, so a kept error cannot hold it.
      for (const candidate of list()) {
        if (active && !keys.includes(candidate.key)) continue;
        for (const { id, boxes } of candidate.ranges) {
          const depth = depths[Number(id.slice(2))]!;
          if (depth <= deepest) continue;
          if (
            boxes.some(
              ({ x, y, width, height }) =>
                clientX >= x &&
                clientX <= x + width &&
                clientY >= y &&
                clientY <= y + height,
            )
          ) {
            deepest = depth;
            boundary = candidate;
          }
        }
      }
    }
    const key = boundary?.key ?? null,
      boxes = boundary?.ranges.flatMap(({ boxes }) => boxes) ?? [];
    if (boxes.length > 64) throw "limit";
    return { key, boxes };
  };
  const tick = (time: number) => {
    pending = 0;
    position.__flush(time);
    if (time - last < 1000 / 60) {
      schedule();
      return;
    }
    last = time;
    canvas.__flush();
    flushFocus();
    let hover: ReturnType<typeof point> | undefined;
    try {
      if (pointer !== false && events.includes("hover")) hover = point(pointer);
      else if (active) list();
    } catch (error) {
      pointer = false;
      fail(error);
      return;
    }
    pointer = false;
    if (dirty) {
      dirty = false;
      emit({ type: "geometry" });
    }
    if (hover) emit({ type: "hover", ...hover });
  };
  const schedule = () => {
    pending ||= environment.requestAnimationFrame(tick);
  };
  const focusChanged = () => {
    if (!events.includes("canvas-focus")) return;
    focusPending = true;
    schedule();
  };
  const flushFocus = () => {
    if (!focusPending) return;
    focusPending = false;
    const visible = doc.hasFocus()
      ? (doc.activeElement?.matches(":focus-visible") ?? false)
      : null;
    if (visible === lastFocus) return;
    lastFocus = visible;
    emit(
      visible === null
        ? { type: "canvas-blur" }
        : { type: "canvas-focus", visible },
    );
  };
  const canvas = canvasPointerInput(doc, schedule, emit);
  const position = canvasPointer(win, pointerState, schedule, emit);
  const subscribe = (subscribed: readonly ProbeSubscription[]) => {
    if (controller.signal.aborted) return;
    canvas.__subscribe(subscribed);
    const focus = subscribed.includes("canvas-focus");
    if (focus !== events.includes("canvas-focus")) {
      lastFocus = undefined;
      focusPending = focus;
      if (focus) schedule();
    }
    events = subscribed;
    position.__subscribe(events.includes("canvas-pointer"));
  };
  const changed = () => {
    listed = undefined;
    dirty = true;
    schedule();
  };
  const activate = (event: MouseEvent) => {
    let hit: ReturnType<typeof point> | undefined;
    let error: ReturnType<typeof inspectionError> | undefined;
    try {
      if (active || events.includes("click")) hit = point(event);
    } catch (failure) {
      active = false;
      error = inspectionError(failure);
    }
    let navigation: FrameNavigation | undefined;
    if (hit?.key && active) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else navigation = navigate(event);
    if (navigation && events.includes("navigation")) event.preventDefault();
    try {
      if (error) fail(error);
      if (hit?.key) emit({ type: "click", key: hit.key, boxes: hit.boxes });
    } finally {
      if (navigation) emit({ type: "navigation", navigation });
    }
  };
  // A search key loses its default action, such as the browser's own search
  // or a typed `/`, because the shell takes it and moves focus.
  const forward = (event: KeyboardEvent, shell?: boolean) => {
    const key = events.includes("canvas-key") && canvasKey(event, shell);
    if (!key) return;
    if (key === "search") event.preventDefault();
    send({ type: "canvas-key", key });
  };
  const on = <K extends keyof DocumentEventMap>(
    name: K,
    listener: (event: DocumentEventMap[K]) => void,
  ) => doc.addEventListener(name, listener, options);
  const move = (event: PointerEvent, outside = false) => {
    pointer = outside ? null : event;
    if (events.includes("hover")) schedule();
    position.move(event, outside);
  };
  doc.addEventListener("pointermove", move, passive);
  doc.addEventListener("pointerleave", (event) => move(event, true), passive);
  // A press reports at once and keeps its default action, so the press still
  // reaches the page. A mouse press counts with its primary button only.
  on("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button === 0)
      emit({ type: "canvas-press" });
  });
  on("click", activate);
  on("auxclick", activate);
  on("keydown", (event) => {
    if (event.key === "Escape" && active) {
      event.preventDefault();
      active = false;
      emit({ type: "pick-end", reason: "escape" });
    } else forward(event);
  });
  // The shell's keys wait for the document's own listeners: one that cancels
  // a key or stops it keeps the key.
  win.addEventListener(
    "keydown",
    (event) => event.defaultPrevented || forward(event, true),
    { signal: controller.signal },
  );
  doc.addEventListener(
    "scroll",
    (event) => {
      changed();
      if (event.target === doc) position.__scroll();
    },
    passive,
  );
  on("load", changed);
  win.addEventListener("resize", changed, options);
  win.addEventListener("focus", focusChanged, options);
  win.addEventListener("blur", focusChanged, options);
  doc.fonts.addEventListener("loadingdone", changed, options);
  const resize = new environment.ResizeObserver(changed),
    mutations = new environment.MutationObserver(changed);
  if (doc.body) resize.observe(doc.body);
  mutations.observe(doc, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  const dispose = () => {
    if (controller.signal.aborted) return;
    subscribe([]);
    controller.abort();
    resize.disconnect();
    mutations.disconnect();
    environment.cancelAnimationFrame(pending);
    disposed();
  };
  win.addEventListener("pagehide", dispose, options);
  return {
    __list: () => run(measure),
    __highlight: (
      requested: readonly string[],
      mode: "off" | "highlight" | "pick",
    ) =>
      run(() => {
        // Every highlight request ends the reuse, a clear and a refusal too.
        listed = undefined;
        if (mode !== "off") {
          reader.__keys(requested);
          measure();
        }
        keys = requested;
        active = mode !== "off";
      }),
    __scroll: (key: string) => run(() => reader.__scroll(key)),
    __boxModel: reader.__boxModel,
    __contentBox: () => contentBox(doc),
    __subscribe: subscribe,
    __dispose: dispose,
  };
};
