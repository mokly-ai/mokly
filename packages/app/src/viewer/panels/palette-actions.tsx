import { Copy, GitCompare, Moon, Sun } from "lucide-react-native";
import type { ReactNode } from "react";

import { AgentIcon } from "../../components/agent-icons";
import { Icon } from "../../components/icons";
import { StateMessage } from "../../components/page-parts";
import { site } from "../../config";
import { Glyph, ShareGlyph } from "../glyphs";
import type { ViewerScheme, ViewerView } from "../host";

import { feedbackCopy } from "./feedback-copy";
import { paletteNoMatch } from "./palette-tabs";
import type { PanelRow } from "./panel-rows";
import { matching } from "./ref-rows";
import { SearchList } from "./search-list";
import type { ListField, ListGroup } from "./search-list";

/**
 * What the viewer offers that the palette's actions do. An action whose
 * control the viewer does not offer here is absent, so its row does not show.
 */
export interface PaletteActionInput {
  /** New branch's +, for a reader who can start a branch here. */
  newBranch?: () => void;
  /** Share, while there is a publication to share. */
  share?: () => void;
  /**
   * Copy the link that Share's Copy link copies, and answer whether the
   * browser took it. Absent where Share is not offered.
   */
  copyLink?: () => Promise<boolean>;
  view: ViewerView;
  /** Whether this publication has a comparison, which Changes lists. */
  comparable: boolean;
  onView: (view: ViewerView) => void;
  projects: () => void;
  settings: () => void;
  scheme: ViewerScheme;
  onTheme: (scheme: ViewerScheme) => void;
  feedback: () => void;
  signOut: () => void;
}

/** One action's row: its glyph and its label, choosing what it does. */
function actionRow(
  id: string,
  title: string,
  glyph: ReactNode,
  onChoose: () => void,
): PanelRow {
  return { id: "action:" + id, title, glyph, onChoose };
}

/**
 * A row that leaves for the site, as the account menu's Docs and Changelog
 * do: a link in this tab, or a new tab with Meta or Control.
 */
function siteRow(id: string, title: string, href: string): PanelRow {
  return {
    id: "action:" + id,
    title,
    glyph: <Icon name="external" />,
    href,
    onFollow: () => window.location.assign(href),
  };
}

/** The actions of This branch that the viewer offers. */
function branchActions(
  input: PaletteActionInput,
  copied: (copied: boolean) => void,
): PanelRow[] {
  const rows: PanelRow[] = [];
  if (input.newBranch)
    rows.push(
      actionRow(
        "new-branch",
        "New branch",
        <Icon name="start" />,
        input.newBranch,
      ),
    );
  if (input.share)
    rows.push(actionRow("share", "Share", <ShareGlyph />, input.share));
  const copyLink = input.copyLink;
  if (copyLink)
    rows.push(
      actionRow("copy-link", "Copy link", <Glyph shape={Copy} />, () => {
        void copyLink().then(copied);
      }),
    );
  if (input.view === "changes")
    rows.push(
      actionRow("view", "Show all screens", <Glyph shape={GitCompare} />, () =>
        input.onView("all"),
      ),
    );
  else if (input.comparable)
    rows.push(
      actionRow("view", "Show changes only", <Glyph shape={GitCompare} />, () =>
        input.onView("changes"),
      ),
    );
  return rows;
}

/**
 * The viewer's actions, in groups: This branch, Project and Account. Each
 * does what the same control of the viewer does, and shows only where the
 * viewer offers that control. Send feedback has no other control. `copied`
 * says whether Copy link copied.
 */
export function paletteActions(
  input: PaletteActionInput,
  copied: (copied: boolean) => void = () => undefined,
): ListGroup[] {
  const dark = input.scheme === "dark";
  return [
    { label: "This branch", rows: branchActions(input, copied) },
    {
      label: "Project",
      rows: [
        actionRow(
          "switch-project",
          "Switch project",
          <Icon name="project" />,
          input.projects,
        ),
        actionRow(
          "settings",
          "Settings",
          <Icon name="settings" />,
          input.settings,
        ),
      ],
    },
    {
      label: "Account",
      rows: [
        actionRow(
          "theme",
          dark ? "Switch to light theme" : "Switch to dark theme",
          <Glyph shape={dark ? Sun : Moon} />,
          () => input.onTheme(dark ? "light" : "dark"),
        ),
        siteRow("docs", "Docs", site.docs),
        siteRow("changelog", "Changelog", site.changelog),
        actionRow(
          "feedback",
          feedbackCopy.title,
          <AgentIcon name="message" />,
          input.feedback,
        ),
        actionRow(
          "sign-out",
          "Sign out",
          <Icon name="signOut" />,
          input.signOut,
        ),
      ],
    },
  ];
}

/** The groups' actions whose label holds the search. */
export function matchingActions(
  groups: readonly ListGroup[],
  query: string,
): ListGroup[] {
  return groups.map((group) => ({
    ...group,
    rows: matching(group.rows, query),
  }));
}

/** The command palette's Actions tab, with the keys of `SearchList`. */
export function ActionsTab({
  actions,
  query,
  onQuery,
  field,
}: {
  actions: readonly ListGroup[];
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
}) {
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={matchingActions(actions, query)}
      listName="Actions"
    >
      {({ listbox, rows }) =>
        rows > 0 ? (
          listbox
        ) : (
          <StateMessage title={paletteNoMatch.actions.title}>
            {paletteNoMatch.actions.line}
          </StateMessage>
        )
      }
    </SearchList>
  );
}
