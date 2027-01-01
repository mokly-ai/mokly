import { domNode, pageDocument, targetOf } from "../dom_methods.js";
import { linkEvent, type LinkEvent } from "../navigation/external.js";
import type { PageMutation, PageWindow } from "../page_types.js";

import { canvasFocus } from "./canvas_focus.js";
import { canvasPointerInput } from "./canvas_input.js";
import { canvasKeyInput } from "./canvas_keys.js";
import { canvasPointer } from "./canvas_pointer.js";
import { contentBox } from "./content_box.js";
import { changesLayers } from "./elements.js";
import { inspection, inspectionError } from "./inspection.js";
import type { ProbeMetadata } from "./metadata.js";
import { runtimeElementRequests } from "./runtime_elements.js";
import { runtimePoint } from "./runtime_hit.js";
import type {
  ProbeEnvironment,
  ProbeNavigation,
  ProbeRuntimeCallback,
  ProbeRuntimeEvent,
  ProbeRuntimeOptions,
  ProbeSubscription,
} from "./runtime_types.js";

/** One document's event core, independent of its transport and callback realm. */
export const probeRuntime = (
  win: PageWindow,
  metadata: ProbeMetadata,
  environment: ProbeEnvironment,
  navigate: ProbeNavigation,
  send: ProbeRuntimeCallback,
  {
    elements,
    layersChanged = false,
    onDispose,
    pointerState = {},
    earlierCanvasKeys,
  }: ProbeRuntimeOptions = {},
) => {
  const doc = pageDocument(win.document),
    node = doc.getRootNode(),
    reader = inspection(doc, metadata, () => (pickingElement = false));
  const controller = new environment.AbortController();
  const options = { signal: controller.signal, capture: true };
  const passive = { ...options, passive: true };
  let events: readonly ProbeSubscription[] = [],
    keys: readonly string[] = [];
  // `layersChanged`, from the options, marks a `layers` event that waits.
  // A failed read clears only `active`, and a good list sets it from `held`.
  let held = false,
    active = false,
    pickingElement = false,
    inspecting = false,
    pending = 0,
    last = 0,
    dirty = false;
  let pointer: MouseEvent | null | false = false;
  const emit = (event: Exclude<ProbeRuntimeEvent, { type: "error" }>) => {
    if (events.includes(event.type)) send(event);
  };
  const run = <T>(operation: () => T): T => {
    try {
      return operation();
    } catch (error) {
      handleInstanceBoxLimit(error);
      active = false;
      throw error;
    }
  };
  const handleInstanceBoxLimit = (error: unknown) => {
    if (!pickingElement || error !== "limit" || metadata.error) return false;
    held = active = false;
    return true;
  };
  const fail = (error: unknown) => {
    if (handleInstanceBoxLimit(error)) return;
    active = false;
    pickingElement = false;
    send({ type: "error", code: inspectionError(error) });
  };
  const point = runtimePoint(
    doc,
    reader,
    elements,
    () => flushMutations(),
    handleInstanceBoxLimit,
  );
  const tick = (time: number) => {
    pending = 0;
    position.__flush(time);
    canvas.__flush();
    if (time - last < 1000 / 60) {
      schedule();
      return;
    }
    last = time;
    focus.__flush();
    let hover: ReturnType<typeof point> | undefined;
    try {
      if (pointer !== false && events.includes("hover"))
        hover = point(pointer, held ? keys : undefined);
      else if (active) reader.__cached();
    } catch (error) {
      // The page still changed, so its other events follow the error.
      fail(error);
    }
    pointer = false;
    if (dirty) {
      dirty = false;
      emit({ type: "geometry" });
    }
    if (layersChanged) {
      layersChanged = false;
      emit({ type: "layers" });
    }
    if (hover) emit({ type: "hover", ...hover });
  };
  const schedule = () => {
    pending ||= environment.requestAnimationFrame(tick);
  };
  const focus = canvasFocus(doc, schedule, emit);
  const canvas = canvasPointerInput(win, doc, environment, schedule, emit);
  const position = canvasPointer(win, doc, pointerState, schedule, emit);
  const subscribe = (subscribed: readonly ProbeSubscription[]) => {
    if (controller.signal.aborted) return;
    canvas.__subscribe(subscribed);
    focus.__subscribe(subscribed.includes("canvas-focus"));
    events = subscribed;
    position.__subscribe(events.includes("canvas-pointer"));
  };
  const changed = () => {
    reader.__invalidate();
    dirty = true;
    schedule();
  };
  const takesInput = (event: MouseEvent) =>
    inspecting && !event.metaKey && !event.ctrlKey && !event.shiftKey;
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const activate = (event: MouseEvent) => {
    if (event.type === "auxclick" && event.button === 2) return;
    let hit: ReturnType<typeof point> | undefined;
    let error: ReturnType<typeof inspectionError> | undefined;
    try {
      if (held || pickingElement || events.includes("click"))
        hit = point(event, held ? keys : undefined);
    } catch (failure) {
      active = false;
      error = inspectionError(failure);
    }
    let link: LinkEvent | undefined;
    if (
      (event.type === "click" && takesInput(event)) ||
      (hit?.key && held) ||
      (pickingElement && hit?.element !== undefined)
    )
      stop(event);
    else link = linkEvent(event, node, navigate);
    if (link && events.includes(link.type)) event.preventDefault();
    try {
      if (error) fail(error);
      if (hit && (hit.key !== null || (!held && hit.element !== undefined)))
        emit({ type: "click", ...hit });
    } finally {
      if (link) emit(link);
    }
  };
  const keyboard = canvasKeyInput(send, earlierCanvasKeys);
  const forward = (event: KeyboardEvent, capture: boolean) => {
    if (events.includes("canvas-key")) keyboard.__forward(event, capture);
  };
  const on = <K extends keyof DocumentEventMap>(
    name: K,
    listener: (event: DocumentEventMap[K]) => void,
  ) => doc.addEventListener(name, listener, options);
  const move = (event: PointerEvent, outside = false) => {
    pointer = outside ? null : event;
    if (events.includes("hover")) schedule();
    position.__move(event, outside);
  };
  doc.addEventListener("pointermove", move, passive);
  doc.addEventListener("pointerleave", (event) => move(event, true), passive);
  win.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (takesInput(event)) stop(event);
      emit({ type: "canvas-press" });
    },
    options,
  );
  win.addEventListener("click", activate, options);
  win.addEventListener("auxclick", activate, options);
  on("keydown", (event) => {
    if (event.key === "Escape" && (held || pickingElement)) {
      event.preventDefault();
      held = active = pickingElement = false;
      emit({ type: "pick-end", reason: "escape" });
    } else forward(event, true);
  });
  // The shell's keys wait for the document's own listeners: one that cancels
  // a key or stops it keeps the key.
  win.addEventListener("keydown", (event) => forward(event, false), {
    signal: controller.signal,
  });
  doc.addEventListener(
    "scroll",
    (event) => {
      changed();
      if (targetOf(event) === node) position.__scroll();
    },
    passive,
  );
  on("load", changed);
  win.addEventListener("resize", changed, options);
  win.addEventListener("focus", focus.__changed, options);
  win.addEventListener("blur", focus.__changed, options);
  doc.fonts.addEventListener("loadingdone", changed, options);
  const mutated = (records: readonly PageMutation[]) => {
    if (elements) {
      if (records.some(({ type }) => type === "childList"))
        elements.__invalidate();
      if (records.some((record) => changesLayers(doc, record)))
        layersChanged = true;
    }
    changed();
  };
  const resize = new environment.ResizeObserver(changed),
    mutations = new environment.MutationObserver(mutated);
  if (doc.body) resize.observe(domNode(doc.body));
  mutations.observe(domNode(node), {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  if (layersChanged) schedule();
  const flushMutations = () => {
    const records = mutations.takeRecords();
    if (records.length) mutated(records);
  };
  const dispose = () => {
    if (controller.signal.aborted) return;
    subscribe([]);
    controller.abort();
    resize.disconnect();
    mutations.disconnect();
    environment.cancelAnimationFrame(pending);
    onDispose?.();
  };
  // A page that the browser keeps can return, and its runtime with it.
  const hide = (event: PageTransitionEvent) => event.persisted || dispose();
  win.addEventListener("pagehide", hide, options);
  return {
    __list() {
      const boundaries = run(reader.__list);
      active = held;
      return boundaries;
    },
    __highlight: (
      requested: readonly string[],
      mode: "off" | "highlight" | "pick",
    ) =>
      run(() => {
        // Every highlight request ends the reuse, a clear and a refusal too.
        reader.__invalidate();
        held = false;
        if (mode !== "off") {
          reader.__keys(requested);
          reader.__list();
        }
        keys = requested;
        held = active = mode !== "off";
      }),
    __scroll: (key: string) => run(() => reader.__scroll(key)),
    // A browser can return a promise here, which no caller may clone.
    __scrollBy(top: number) {
      win.scrollBy({ top, behavior: "instant" });
    },
    __boxModel: reader.__boxModel,
    __contentBox: () => contentBox(doc),
    ...runtimeElementRequests(
      elements,
      metadata,
      () => {
        flushMutations();
        reader.__ranges();
      },
      (picking) => (pickingElement = picking),
    ),
    __inspect(on: boolean) {
      inspecting = on;
    },
    __canvasKeys: keyboard.__setKeys,
    __subscribe: subscribe,
    __dispose: dispose,
  };
};
