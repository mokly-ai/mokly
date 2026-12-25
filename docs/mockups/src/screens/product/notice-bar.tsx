import { SharedUiThemeProvider } from "@firna/ui/theme";
import {
  noticeUiTheme,
  staticUiTheme,
} from "@mokly-cloud/tokens/shared-ui-theme";

import { closeNotice, operatorNotices } from "../../fixtures/operator-notices";
import type { NoticeColor } from "../../fixtures/operator-notices";
import { useMockupRenderContext } from "../../render-context";

import { Icon } from "./icons";
import { Action } from "./page-parts";

/**
 * The operator's notice: one bar at the top of every page of a signed-in
 * person, above everything, in the operator's color, with the warning glyph
 * before its text and Close at its end. The neutral bar takes the inverted ink
 * of the scheme. Close is the quiet registered Button in the notice's theme, so
 * its glyph takes the bar's ink. A notice that a reader cannot close has no
 * Close. The bar takes its own room and pushes the page down, so it covers
 * nothing. The application draws the same parts in
 * `components/operator-notice.tsx`.
 */
export function NoticeBar({ color }: { color: NoticeColor }) {
  const { colorScheme } = useMockupRenderContext();
  const notice = operatorNotices[color];
  const theme = noticeUiTheme(
    staticUiTheme(colorScheme === "light" ? "dark" : "light"),
    color,
  );
  return (
    <section className="fo-operator-notice" data-color={color} role="status">
      <span className="fo-operator-notice-glyph">
        <Icon name="problem" size={16} />
      </span>
      <p className="fo-operator-notice-text">{notice.text}</p>
      {notice.dismissible ? (
        <span className="fo-operator-notice-close">
          <SharedUiThemeProvider theme={theme}>
            <Action
              instance="operator-notice-close"
              label={closeNotice}
              icon="close"
              iconOnly
              tone="quiet"
              size="sm"
            />
          </SharedUiThemeProvider>
        </span>
      ) : null}
    </section>
  );
}
