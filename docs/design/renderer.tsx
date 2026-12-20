import { domBackendCss } from "@firna/ui";

import type { RenderInput } from "@mokly/mokly";

import { LibraryHost } from "./specs/library/host.js";
import { DesignRenderedScheme } from "./specs/parts/appearance.js";

/** Supply the design appearance and the standalone library frame. */
export default function render(input: RenderInput) {
  const sample =
    input.entry.kind === "component" &&
    input.entry.path.startsWith("viewer-design/library/");
  return (
    <DesignRenderedScheme scheme={input.colorScheme}>
      <style>{domBackendCss}</style>
      <div
        data-color-scheme={input.colorScheme}
        data-example-renderer={input.viewport}
        lang="en"
      >
        {sample ? (
          <LibraryHost input={input}>{input.node}</LibraryHost>
        ) : (
          input.node
        )}
      </div>
    </DesignRenderedScheme>
  );
}
