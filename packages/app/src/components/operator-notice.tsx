import { SharedUiThemeProvider } from "@firna/ui/theme";
import {
  noticeUiTheme,
  paletteUiTheme,
} from "@mokly-cloud/tokens/shared-ui-theme";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

import {
  closedNoticeKey,
  readClosedNotice,
  writeClosedNotice,
} from "../data/closed-notice";
import { useConfigurationRead } from "../data/configuration-provider";
import { operatorNotice } from "../data/operator-switches";
import { useSession } from "../session/context";
import { useReaderScheme } from "../theme/scheme";

import { Action } from "./action";
import { Icon } from "./icons";

/** The words of the notice bar that the app writes itself. */
export const noticeBarCopy = { close: "Close notice" } as const;

/** The root property that carries the bar's height to the page beneath it. */
const heightProperty = "--fo-notice-height";

/**
 * Report the bar's height on the document root while it shows, so the
 * viewer, which fills the window, takes it off its own height. The bar takes
 * its own room in the page's flow and covers nothing.
 */
function useReportedHeight(element: HTMLElement | null): void {
  useLayoutEffect(() => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const root = element.ownerDocument.documentElement;
    const report = () =>
      root.style.setProperty(heightProperty, element.offsetHeight + "px");
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty(heightProperty);
    };
  }, [element]);
}

/**
 * The operator's notice: one bar at the top of every page of a signed-in
 * person, above everything, in the operator's color, with a warning glyph
 * before its text and Close at its end. Close is the quiet registered Button
 * in the notice's theme, so its glyph takes the bar's ink. The text is plain
 * text. A closed notice stays closed in this browser until a notice with
 * another `id` comes. A notice that a reader cannot close has no Close, and it
 * shows also where the reader closed it before. No notice shows while the
 * answer is read or after a failed read.
 */
export function OperatorNoticeBar() {
  const { state } = useConfigurationRead();
  const session = useSession().state;
  const [closed, setClosed] = useState(readClosedNotice);
  const [element, setElement] = useState<HTMLElement | null>(null);
  const notice = operatorNotice(state);
  const dismissible = notice?.dismissible !== false;
  const shown =
    session.status === "signed-in" &&
    notice !== undefined &&
    !(dismissible && notice.id === closed);
  useReportedHeight(shown ? element : null);
  const close = useCallback(() => {
    if (!notice) return;
    writeClosedNotice(notice.id);
    setClosed(notice.id);
  }, [notice]);
  useClosedElsewhere(setClosed);
  const scheme = useReaderScheme();
  const color = notice?.color;
  const theme = useMemo(
    () =>
      noticeUiTheme(
        paletteUiTheme(scheme === "light" ? "dark" : "light"),
        color,
      ),
    [scheme, color],
  );
  if (!shown) return null;
  return (
    <section
      ref={setElement}
      className="fo-operator-notice"
      data-color={color}
      role="status"
      data-testid="operator-notice"
    >
      <span className="fo-operator-notice-glyph">
        <Icon name="problem" size={16} />
      </span>
      <p className="fo-operator-notice-text">{notice.text}</p>
      {dismissible ? (
        <span className="fo-operator-notice-close">
          <SharedUiThemeProvider theme={theme}>
            <Action
              label={noticeBarCopy.close}
              icon="close"
              iconOnly
              tone="quiet"
              size="sm"
              onPress={close}
              testID="operator-notice-close"
            />
          </SharedUiThemeProvider>
        </span>
      ) : null}
    </section>
  );
}

/** Follow a notice that the reader closes in another tab of this browser. */
function useClosedElsewhere(setClosed: (id: string | undefined) => void) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === closedNoticeKey) setClosed(event.newValue ?? undefined);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setClosed]);
}
