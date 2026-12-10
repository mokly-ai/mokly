import type { ElementCheck, FrameNavigation } from "../frame_adapter.js";
import { externalLinkActivation } from "../navigation/external.js";

import { canvasKey, canvasPointerInput } from "./canvas_input.js";
import { contentBox } from "./content_box.js";
import { inspection, inspectionError } from "./inspection.js";
import type { ProbeMetadata } from "./metadata.js";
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
  win: Window,
  metadata: ProbeMetadata,
  environment: ProbeEnvironment,
  navigate: ProbeNavigation,
  send: ProbeRuntimeCallback,
  { elements, onDispose }: ProbeRuntimeOptions = {},
) => {
  const doc = win.document,
    reader = inspection(doc, metadata, () => (pickingElement = false));
  const controller = new environment.AbortController();
  const options = { signal: controller.signal, capture: true };
  let events: readonly ProbeSubscription[] = [],
    keys: readonly string[] = [];
  let active = false,
    pickingElement = false,
    inspecting = false,
    pending = 0,
    last = 0,
    dirty = false;
  let pointer: MouseEvent | null | false = false;
  let focusPending = false;
  let lastFocus: boolean | null | undefined;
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
  const handleInstanceBoxLimit = (error: unknown) => {
    if (!pickingElement || error !== "limit" || metadata.error) return false;
    active = false;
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
    if (time - last < 1000 / 60) {
      schedule();
      return;
    }
    last = time;
    canvas.__flush();
    flushFocus();
    let hover: ReturnType<typeof point>[0] | undefined;
    try {
      if (pointer !== false && events.includes("hover"))
        [hover] = point(pointer, active ? keys : undefined);
      else if (active) reader.__cached();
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
  const canvas = canvasPointerInput(
    win,
    environment.AbortController,
    schedule,
    emit,
  );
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
    let hit: ReturnType<typeof point>[0] | undefined;
    let numbered: number | undefined;
    let error: ReturnType<typeof inspectionError> | undefined;
    try {
      if (active || pickingElement || events.includes("click"))
        [hit, numbered] = point(event, active ? keys : undefined);
    } catch (failure) {
      active = false;
      error = inspectionError(failure);
    }
    let navigation: FrameNavigation | undefined;
    let external: string | undefined;
    if (
      (event.type === "click" && takesInput(event)) ||
      (hit?.key && active) ||
      (pickingElement && numbered !== undefined)
    )
      stop(event);
    else {
      navigation = navigate(event);
      if (!navigation) external = externalLinkActivation(event, doc);
    }
    if (
      (navigation && events.includes("navigation")) ||
      (external && events.includes("external-link"))
    )
      event.preventDefault();
    try {
      if (error) fail(error);
      if (hit && (hit.key !== null || (!active && hit.element !== undefined)))
        emit({ type: "click", ...hit });
    } finally {
      if (navigation) emit({ type: "navigation", navigation });
      else if (external) emit({ type: "external-link", url: external });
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
  const move = (event: MouseEvent | null) => {
    pointer = event;
    if (events.includes("hover")) schedule();
  };
  on("pointermove", move);
  on("pointerleave", () => move(null));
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
    if (event.key === "Escape" && (active || pickingElement)) {
      event.preventDefault();
      active = false;
      pickingElement = false;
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
  on("scroll", changed);
  on("load", changed);
  win.addEventListener("resize", changed, options);
  win.addEventListener("focus", focusChanged, options);
  win.addEventListener("blur", focusChanged, options);
  doc.fonts.addEventListener("loadingdone", changed, options);
  const mutated = (records: MutationRecord[]) => {
    if (elements && records.some(({ type }) => type === "childList"))
      elements.invalidate();
    changed();
  };
  const resize = new environment.ResizeObserver(changed),
    mutations = new environment.MutationObserver(mutated);
  if (doc.body) resize.observe(doc.body);
  mutations.observe(doc, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  const flushMutations = () => {
    const records = mutations.takeRecords();
    if (records.length) mutated(records);
  };
  const elementRequest = () => {
    if (!elements) throw "unavailable";
    flushMutations();
    reader.__ranges();
    return elements;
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
  win.addEventListener("pagehide", dispose, options);
  return {
    __list: () => run(reader.__list),
    __highlight: (
      requested: readonly string[],
      mode: "off" | "highlight" | "pick",
    ) =>
      run(() => {
        // Every highlight request ends the reuse, a clear and a refusal too.
        reader.__invalidate();
        if (mode !== "off") {
          reader.__keys(requested);
          reader.__list();
        }
        keys = requested;
        active = mode !== "off";
      }),
    __scroll: (key: string) => run(() => reader.__scroll(key)),
    __boxModel: reader.__boxModel,
    __contentBox: () => contentBox(doc),
    __checkElements: (check: ElementCheck) => {
      if (!elements) throw "unavailable";
      elements.check(check, elementRequest);
    },
    __listElements: (requested: readonly number[]) =>
      elementRequest().list(requested),
    __elementBoxModel: (element: number) => elementRequest().boxModel(element),
    __scrollToElement: (element: number) => elementRequest().scroll(element),
    __pickElements(enabled: boolean) {
      if (!enabled) pickingElement = false;
      elementRequest().checked();
      pickingElement = enabled;
    },
    __inspect(on: boolean) {
      inspecting = on;
    },
    __subscribe: subscribe,
    __dispose: dispose,
  };
};
