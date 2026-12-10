import { domBackendCss } from "@firna/ui";
import { createSharedUiTheme, SharedUiThemeProvider } from "@firna/ui/theme";

import type { RenderInput } from "@mokly/mokly";

import { darkTokens, tokens } from "../../theme.js";

const themes = {
  light: createSharedUiTheme(tokens),
  dark: createSharedUiTheme(darkTokens),
};

export default function render(input: RenderInput) {
  return (
    <SharedUiThemeProvider theme={themes[input.colorScheme]}>
      <style>{domBackendCss}</style>
      <div
        data-color-scheme={input.colorScheme}
        data-example-renderer={input.viewport}
        lang="en"
        style={
          input.entry.kind === "component"
            ? { display: "flow-root", width: "fit-content" }
            : undefined
        }
      >
        {input.node}
      </div>
    </SharedUiThemeProvider>
  );
}
