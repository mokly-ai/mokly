/**
 * The host tabs of the browser harness's viewer. `fill` content fills the
 * right panel as a column: a log that scrolls itself and a composer under
 * it, and `short` content is that column with two lines in its log. `tall`
 * content is a block taller than the panel that does not scroll
 * itself. A `sheetHeight` gives the height of the compact layout's sheet.
 */

import type { ViewerHostTab } from "@mokly/viewer";

/** One host tab that a harness host gives, by its id and its label. */
export interface HarnessHostTab {
  id: string;
  label: string;
  /** The content kind of the tab's body. */
  content: "fill" | "short" | "tall";
  sheetHeight?: ViewerHostTab["sheetHeight"];
}

/** The lines of the fill content's log, more than the panel shows. */
const LINES = Array.from({ length: 80 }, (_, index) => `Turn ${index + 1}`);

/** The harness's host tab that `options` describes. */
export function harnessHostTab(options: HarnessHostTab): ViewerHostTab {
  const content =
    options.content !== "tall" ? (
      <div
        data-host-content={options.content}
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
          {LINES.slice(0, options.content === "short" ? 2 : undefined).map(
            (line) => (
              <p key={line}>{line}</p>
            ),
          )}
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
    ...(options.sheetHeight === undefined
      ? {}
      : { sheetHeight: options.sheetHeight }),
  };
}
