// Example renderer adapter proving the consumer contract against the real
// Firna stack: it wraps every React render in the shared @firna/ui theme for
// the view's colour scheme. Firna's web controls write inline styles through
// its own DOM backend. The backend's reset and focus rules are one static
// stylesheet, which this renderer returns as a `style` element, so that the
// sidecar collects it and the core places it in the document head before the
// configured stylesheets. The configured stylesheets colour the plain HTML
// around the components in each scheme. It imports hosts and parts only,
// never a whole screen registry: every document links the stylesheet bundled
// from the renderer's imports.

import { domBackendCss } from "@firna/ui";
import { createSharedUiTheme, SharedUiThemeProvider } from "@firna/ui/theme";
import type { CSSProperties, ReactNode } from "react";

import type { RenderInput } from "@mokly/mokly";

import { darkTokens, tokens } from "./theme.js";

const themes = {
  dark: createSharedUiTheme(darkTokens),
  light: createSharedUiTheme(tokens),
};

/**
 * A component's document takes the size of its content, so that the canvas
 * can size the component's frame to the component. The wrapper shrinks to the
 * content's width. As a new block formatting context, it also holds the
 * vertical margins of the component's root, which otherwise collapse through
 * it. A screen keeps the viewport's width, in which its layout centres.
 * The example's HTML screens use native HTML components, so each React
 * component render here is the component's own document.
 */
const contentSize: CSSProperties = {
  display: "flow-root",
  width: "fit-content",
};

export default function render(input: RenderInput): ReactNode {
  return (
    <SharedUiThemeProvider theme={themes[input.colorScheme]}>
      <style>{domBackendCss}</style>
      <div
        data-color-scheme={input.colorScheme}
        data-example-renderer={input.viewport}
        lang="en"
        style={input.entry.kind === "component" ? contentSize : undefined}
      >
        {input.node}
      </div>
    </SharedUiThemeProvider>
  );
}
