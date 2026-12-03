/**
 * The host tab of the browser harness's viewer. `fill` content fills the
 * right panel as a column: a log that scrolls itself and a composer under
 * it. `tall` content is a block taller than the panel that does not scroll
 * itself, with an end marker after it. `long` content is the `fill`
 * content under a label too long for a phone's dock.
 */

import type { ViewerHostTab } from "@mokly/viewer";

import { LONG_LABEL } from "./browser_host_tab_label.js";

/** The content kinds that a harness host can give its tab. */
export type HarnessHostTab = "fill" | "long" | "tall";

/** The lines of the fill content's log, more than the panel shows. */
const LINES = Array.from({ length: 80 }, (_, index) => `Turn ${index + 1}`);

/** The harness's Agent tab with the content that `kind` names. */
export function harnessHostTab(kind: HarnessHostTab): ViewerHostTab {
  const content =
    kind !== "tall" ? (
      <div
        data-host-content="fill"
        style={{
          display: "flex",
          flex: 1,
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <div
          data-host-log=""
          style={{ flex: 1, minHeight: 0, overflow: "auto" }}
        >
          {LINES.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div data-host-composer="" style={{ flex: "none", height: 56 }}>
          Composer
        </div>
      </div>
    ) : (
      <div data-host-content="tall" style={{ flex: "none" }}>
        <div style={{ height: 2400 }}>Tall content</div>
        <p data-host-end="">End of the content</p>
      </div>
    );
  return {
    id: "agent",
    label: kind === "long" ? LONG_LABEL : "Agent",
    icon: <svg data-agent-glyph="" height="19" width="19" />,
    content,
  };
}
