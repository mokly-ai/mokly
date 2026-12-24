// @ts-check
/* global document, window */

/**
 * The zoom island: it applies the reader's zoom before the first paint and
 * runs the zoom control of the status bar.
 *
 * - A web page cannot set the browser's own zoom, so the island sets the CSS
 *   zoom of the root. CSS zoom scales every length but leaves the width that
 *   the media queries read, and it scales the units of the window with the
 *   page. The island therefore also multiplies each width query by the zoom
 *   and divides each `vw` and `vh` length by it. The page then takes the
 *   layout that the browser's own zoom gives it.
 * - The kept zoom applies as the head loads: the root's zoom at once, and the
 *   rules of each sheet as that sheet arrives, before the body draws.
 * - After a change of the zoom the island fires `resize` on the window, as a
 *   change of the browser's own zoom does, so the other islands measure the
 *   page again. `page-zoom.ts` gives them the zoom.
 * - Storage that throws or holds another value keeps no zoom.
 *
 * The page head runs this file with the scheme island, in one classic,
 * blocking script before any stylesheet. It is self-contained, as that
 * island is.
 */
(() => {
  /** Where the reader's zoom is kept, as a percentage. */
  const KEY = "mokly.site.zoom";
  /** The zoom steps, in percent. */
  const STEPS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300];
  /** The step of the page as it is built. */
  const FULL = 100;
  /** The narrowest layout that the site supports, in CSS pixels. */
  const NARROWEST = 320;
  /** The smallest step whose text a browser with a text floor can shrink. */
  const TEXT_FLOOR = 75;
  /** Marks the root where this script runs, so the control shows. */
  const RUNS = "data-zoom-island";
  /** The control, whose buttons carry the attribute with their action. */
  const CONTROL = ".site-statusbar-zoom";
  const ACTION = "data-zoom";
  /** A length of a width query, with the words before an upper bound. */
  const BOUND = /(max-width:\s*|width\s*<=\s*)?([\d.]+)px/g;
  /** A length in a unit of the window. */
  const WINDOW_LENGTH = /([\d.]+)(vw|vh)\b/g;

  if (!window.CSS.supports("zoom", "2")) return;
  const root = document.documentElement;

  /** The kept step. Storage that throws keeps none. */
  const kept = () => {
    try {
      const value = window.localStorage.getItem(KEY);
      return STEPS.find((step) => String(step) === value);
    } catch {
      return undefined;
    }
  };

  /**
   * Keep a step. Where storage throws, it holds for this view only.
   * @param {number} step
   */
  const keep = (step) => {
    try {
      window.localStorage.setItem(KEY, String(step));
    } catch {
      // The zoom still applies to this view.
    }
  };

  /** The step that the reader chose, and the step that the page shows. */
  let chosen = kept() ?? FULL;
  let shown = FULL;

  /** @type {boolean | undefined} */
  let floors;

  /**
   * Whether the browser draws zoomed text no smaller than a floor, as Safari
   * does at 9px. Text that stays large while its box shrinks overlaps other
   * text. The answer needs a layout, so only the steps below the floor ask.
   */
  const floorsText = () => {
    if (floors === undefined) {
      const probe = document.createElement("span");
      probe.style.cssText =
        "position:absolute;visibility:hidden;font:12px/1 monospace;zoom:0.5";
      probe.textContent = "0".repeat(20);
      document.body.append(probe);
      const half = probe.getBoundingClientRect().width;
      probe.style.zoom = "1";
      floors = half > probe.getBoundingClientRect().width * 0.6;
      probe.remove();
    }
    return floors;
  };

  /**
   * Whether the page can show a step: the window holds the narrowest layout
   * at it, and the browser can shrink the text to it.
   * @param {number} step
   */
  const fits = (step) => {
    if (step < TEXT_FLOOR) return document.body === null || !floorsText();
    return (
      step <= FULL ||
      window.matchMedia(`(min-width: ${(NARROWEST * step) / FULL}px)`).matches
    );
  };

  /** Whether the page prints, which it does without the zoom. */
  let prints = false;

  /** The largest step up to the chosen one that fits the window. */
  const fitting = () => {
    if (prints) return FULL;
    return STEPS.findLast((step) => step <= chosen && fits(step)) ?? FULL;
  };

  /** The sheets whose rules the island has read. */
  const read = new WeakSet();
  /** @type {Array<(zoom: number) => void>} Each sets one rule for a zoom. */
  const rules = [];

  /**
   * A media query at a zoom. An upper bound such as 767px ends just below
   * the next pixel, so no width falls between it and a lower bound of 768px.
   * @param {string} query
   * @param {number} zoom
   */
  const zoomQuery = (query, zoom) =>
    query.replace(BOUND, (_, upper, length) =>
      upper === undefined
        ? `${Number(length) * zoom}px`
        : `${upper}${(Number(length) + 1) * zoom - 0.02}px`,
    );

  /** @param {CSSRuleList} list */
  const readRules = (list) => {
    for (const rule of list) {
      if (rule instanceof window.CSSMediaRule) {
        const query = rule.media.mediaText;
        if (query.includes("width"))
          rules.push((zoom) => {
            rule.media.mediaText = zoom === 1 ? query : zoomQuery(query, zoom);
          });
      }
      if (rule instanceof window.CSSStyleRule) {
        for (const name of [...rule.style]) {
          const value = rule.style.getPropertyValue(name);
          if (value.search(WINDOW_LENGTH) === -1) continue;
          const priority = rule.style.getPropertyPriority(name);
          rules.push((zoom) => {
            const zoomed = value.replace(
              WINDOW_LENGTH,
              (_, length, unit) => `${Number(length) / zoom}${unit}`,
            );
            rule.style.setProperty(name, zoomed, priority);
          });
        }
      }
      if ("cssRules" in rule)
        readRules(/** @type {CSSGroupingRule} */ (rule).cssRules);
    }
  };

  /** Read each new sheet of the page, and set its rules for the zoom. */
  const readSheets = () => {
    if (shown === FULL && rules.length === 0) return;
    const known = rules.length;
    for (const sheet of document.styleSheets) {
      if (read.has(sheet)) continue;
      try {
        readRules(sheet.cssRules);
        read.add(sheet);
      } catch {
        // A sheet that a browser extension adds can refuse its rules.
      }
    }
    for (const set of rules.slice(known)) set(shown / FULL);
  };

  /** Show the step in the control, once the parser has inserted it. */
  const draw = () => {
    const at = STEPS.indexOf(shown);
    const next = STEPS[at + 1];
    const previous = STEPS[at - 1];
    for (const button of document.querySelectorAll(`[${ACTION}]`)) {
      const action = button.getAttribute(ACTION);
      if (action === "reset") {
        // The observer sees each write, so an unchanged level writes nothing.
        const level = `${shown}%`;
        if (button.textContent?.trim() !== level) button.textContent = level;
        button.setAttribute("aria-label", `Zoom to 100%, now ${shown}%`);
        continue;
      }
      const to = action === "in" ? next : previous;
      const ends = to === undefined || !fits(to);
      if (ends) button.setAttribute("aria-disabled", "true");
      else button.removeAttribute("aria-disabled");
    }
  };

  /** Zoom the page to the fitting step. Answers whether the zoom changed. */
  const apply = () => {
    const step = fitting();
    if (step === shown) return false;
    shown = step;
    root.style.zoom = step === FULL ? "" : String(step / FULL);
    const known = rules.length;
    readSheets();
    for (const set of rules.slice(0, known)) set(step / FULL);
    return true;
  };

  /** Tell the other islands to measure the page again. */
  const announce = () => window.dispatchEvent(new window.Event("resize"));

  apply();

  // While the page loads, each sheet takes the zoom as it arrives, and the
  // control shows the step as the parser inserts it. A phone can give the
  // head another width than the page's, so the step is fitted again too. The
  // load event of a linked sheet does not bubble, so the document captures
  // it.
  const arrive = () => {
    const changed = apply();
    readSheets();
    draw();
    if (changed) announce();
  };
  const observer = new window.MutationObserver(arrive);
  observer.observe(root, { childList: true, subtree: true });
  document.addEventListener("load", readSheets, true);
  document.addEventListener("DOMContentLoaded", () => {
    observer.disconnect();
    arrive();
  });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof window.Element)) return;
    const button = event.target.closest(`[${ACTION}]`);
    const control = button?.closest(CONTROL);
    if (!button || !control) return;
    const action = button.getAttribute(ACTION);
    const next =
      action === "reset"
        ? FULL
        : STEPS[STEPS.indexOf(shown) + (action === "in" ? 1 : -1)];
    if (next === undefined || !fits(next)) return;
    chosen = next;
    keep(next);
    const before = control.getBoundingClientRect().bottom;
    if (!apply()) return;
    draw();
    announce();
    // The page's height changes above the control, so the page scrolls to
    // keep the control in its place in the window.
    window.scrollBy({
      behavior: "instant",
      top: control.getBoundingClientRect().bottom - before,
    });
  });

  // This listener is the page's first, so a window that no longer fits the
  // step has its new zoom before any other island measures the page.
  window.addEventListener("resize", () => {
    apply();
    draw();
  });

  // A page shown again from the back-forward cache takes a zoom chosen on
  // another page since then.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    chosen = kept() ?? chosen;
    if (!apply()) return;
    draw();
    announce();
  });

  // The browser's own zoom does not change a printout, so neither does this.
  // The page at 100% can be shorter, so the reader's place returns after it.
  let place = 0;
  window.addEventListener("beforeprint", () => {
    place = window.scrollY;
    prints = true;
    apply();
    draw();
  });
  window.addEventListener("afterprint", () => {
    prints = false;
    if (!apply()) return;
    draw();
    window.scrollTo({ behavior: "instant", top: place });
  });

  root.setAttribute(RUNS, "");
})();
