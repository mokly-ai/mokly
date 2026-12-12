/**
 * The session tab row of the Agent tab: a navigation region with one tab for
 * each session that the reader shows, then the host's controls at the row's
 * end, such as New session and the session history. The shown tab stands on
 * the surface with a hairline and holds the host's close control, and the
 * other tabs shorten their titles first. A tab selects its session through
 * `onSelect`. In a static depiction that runs no script, a tab with an
 * address is a link, and `interactive={false}` draws a tab without one as a
 * picture of itself. The shown tab is the current one.
 */

import type { ReactNode } from "react";

import { AgentGlyph, filled } from "../agent-shared/agent-shared.js";

/** One tab of the row. */
export interface AgentSessionTab {
  /** The session's key, which `current` and `onSelect` name. */
  key: string;
  /** The session's title, or the host's word for a draft. */
  title: string;
  /**
   * The host's glyph before the title: a chat glyph, or a running glyph
   * while the session's turn runs.
   */
  glyph: ReactNode;
  /** The address of a static depiction, which draws the tab as a link. */
  href?: string | undefined;
}

/** A tab's glyph and title, which shortens with an ellipsis. */
function TabFace({ tab }: { tab: AgentSessionTab }) {
  return (
    <>
      <AgentGlyph>{tab.glyph}</AgentGlyph>
      <span className="mbk-agent-tab-title mbk-reset">{tab.title}</span>
    </>
  );
}

/** A tab as a link, a button, or the picture of a static depiction. */
function TabControl({
  interactive,
  onSelect,
  shown,
  tab,
}: {
  interactive: boolean;
  onSelect: ((key: string) => void) | undefined;
  shown: boolean;
  tab: AgentSessionTab;
}) {
  if (tab.href !== undefined)
    return (
      <a
        aria-current={shown ? "page" : undefined}
        className="mbk-agent-tab-link mbk-reset"
        href={tab.href}
      >
        <TabFace tab={tab} />
      </a>
    );
  if (!interactive)
    return (
      <span
        aria-current={shown ? "page" : undefined}
        aria-label={tab.title}
        className="mbk-agent-tab-link mbk-reset"
        role="img"
      >
        <TabFace tab={tab} />
      </span>
    );
  return (
    <button
      aria-current={shown ? "true" : undefined}
      className="mbk-agent-tab-link mbk-reset"
      onClick={() => onSelect?.(tab.key)}
      type="button"
    >
      <TabFace tab={tab} />
    </button>
  );
}

export function AgentSessionTabs({
  close,
  current,
  end,
  interactive = true,
  label,
  onSelect,
  tabs,
}: {
  /** The host's control that closes the shown tab, which only it holds. */
  close?: ReactNode;
  /** The key of the shown tab. */
  current: string;
  /** The host's controls at the row's end, such as New session. */
  end?: ReactNode;
  /**
   * Whether a tab without an address is a button, as it is by default. A
   * static depiction sets `false`, which draws it as a picture of itself.
   */
  interactive?: boolean;
  /** The row's accessible name, such as `Sessions`. */
  label: string;
  /** Receives the key of each tab that the reader chooses. */
  onSelect?: ((key: string) => void) | undefined;
  /** The tabs in the row's order. */
  tabs: readonly AgentSessionTab[];
}) {
  return (
    <nav aria-label={label} className="mbk-agent-tabs mbk-reset">
      <ul className="mbk-agent-tab-list mbk-reset">
        {tabs.map((tab) => {
          const shown = tab.key === current;
          return (
            <li
              className="mbk-agent-tab-item mbk-reset"
              data-current={shown ? "" : undefined}
              key={tab.key}
            >
              <TabControl
                interactive={interactive}
                onSelect={onSelect}
                shown={shown}
                tab={tab}
              />
              {shown && close}
            </li>
          );
        })}
      </ul>
      {filled(end) && (
        <span className="mbk-agent-tabs-end mbk-reset">{end}</span>
      )}
    </nav>
  );
}
