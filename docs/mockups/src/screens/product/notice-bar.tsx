import { SharedUiThemeProvider } from "@firna/ui/theme";
import { staticUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";

import { operatorNotice } from "../../fixtures/operator-switches";
import { useMockupRenderContext } from "../../render-context";

import { Icon } from "./icons";
import { Action } from "./page-parts";

/**
 * The operator's notice: one bar at the top of every page of a signed-in
 * person, above everything, in the inverted ink of the scheme, with the
 * warning glyph before its text and Close at its end. Close is the quiet
 * registered Button in the theme of the other scheme, so its glyph takes the
 * bar's ink. The bar takes its own room and pushes the page down, so it
 * covers nothing. The application draws the same parts in
 * `components/operator-notice.tsx`.
 */
export function NoticeBar() {
  const { colorScheme } = useMockupRenderContext();
  const inverse = staticUiTheme(colorScheme === "light" ? "dark" : "light");
  return (
    <section className="fo-operator-notice" role="status">
      <span className="fo-operator-notice-glyph">
        <Icon name="problem" size={16} />
      </span>
      <p className="fo-operator-notice-text">{operatorNotice.text}</p>
      <span className="fo-operator-notice-close">
        <SharedUiThemeProvider theme={inverse}>
          <Action
            instance="operator-notice-close"
            label={operatorNotice.close}
            icon="close"
            iconOnly
            tone="quiet"
            size="sm"
          />
        </SharedUiThemeProvider>
      </span>
    </section>
  );
}
