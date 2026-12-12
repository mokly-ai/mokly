/**
 * The host tabs of the browser harness's viewer. `fill` content fills the
 * right panel as a column: a log that scrolls itself and a composer under
 * it. `tall` content is a block taller than the panel that does not scroll
 * itself. A `width` gives the right panel the tab's width while the tab is
 * current, and a `sheetHeight` the height of the compact layout's sheet.
 */

import type { ViewerHostTab } from "@mokly/viewer";

/** One host tab that a harness host gives, by its id and its label. */
export interface HarnessHostTab {
  id: string;
  label: string;
  /** The content kind of the tab's body. */
  content: "fill" | "tall";
  width?: number;
  sheetHeight?: ViewerHostTab["sheetHeight"];
}

/** The lines of the fill content's log, more than the panel shows. */
const LINES = Array.from({ length: 80 }, (_, index) => `Turn ${index + 1}`);

/** The harness's host tab that `options` describes. */
export function harnessHostTab(options: HarnessHostTab): ViewerHostTab {
  const content =
    options.content === "fill" ? (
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
          {options.label} composer
        </div>
      </div>
    ) : (
      <div data-host-content="tall" style={{ flex: "none", height: 2400 }}>
        Tall content
      </div>
    );
  return {
    id: options.id,
    label: options.label,
    icon: <svg data-host-glyph={options.id} height="19" width="19" />,
    content,
    ...(options.width === undefined ? {} : { width: options.width }),
    ...(options.sheetHeight === undefined
      ? {}
      : { sheetHeight: options.sheetHeight }),
  };
}
