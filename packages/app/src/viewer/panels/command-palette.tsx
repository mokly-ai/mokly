import { useToast } from "@firna/ui/toast";
import { useState } from "react";

import { AppLink } from "../../components/app-link";
import { useCompact } from "../../layout/viewport";
import { ViewerPanel } from "../panel";
import { useShareLinkCopy } from "../share-link";
import type { ShareLinkInput } from "../share-link";

import { HistoryPanel } from "./history";
import { useHistoryRead } from "./history-read";
import { ActionsTab, paletteActions } from "./palette-actions";
import type { PaletteActionInput } from "./palette-actions";
import { AllTab } from "./palette-all";
import { ScreensTab } from "./palette-screens";
import type { PaletteScreens } from "./palette-screens";
import {
  palettePlaceholder,
  paletteTabLabels,
  paletteTabs,
  paletteTitle,
} from "./palette-tabs";
import type { PaletteTab } from "./palette-tabs";
import { useRefsRead } from "./refs-read";
import type { RefPlace } from "./refs-read";
import { SwitcherPanel } from "./switcher";

/** Everything the palette lists, and what each of its rows does. */
export interface PaletteInput {
  /** The open tab, which the address names. */
  tab: PaletteTab;
  /** The address of the palette open on a tab. */
  tabHref: (tab: PaletteTab) => string;
  /** Open another tab, in place of the open one. */
  onTab: (tab: PaletteTab) => void;
  onClose: () => void;
  projectId: string;
  /** Where the reference rows lead, and the reference the reader is on. */
  place: RefPlace;
  /** The entry the stage shows, and the reference whose history it lists. */
  history: {
    currentId?: string;
    currentBuildId?: string;
    refLabel?: string;
    publicationRef?: RefPlace["current"];
  };
  screens: PaletteScreens;
  /** The selected entry of the catalogue, whose row says Current. */
  selected: string | undefined;
  /** Select an entry and close the palette. */
  onSelectScreen: (path: string) => void;
  actions: PaletteActionInput;
  /**
   * The read of Share's link, which Copy link copies. Absent where the viewer
   * offers no Share, so Copy link does not show.
   */
  share?: ShareLinkInput;
  /** Where Set up publishing goes, for a reader who administers the project. */
  setUpPublishing?: string;
}

/** The pointer card's fixed height, and the compact sheet's. */
const height = { pointer: "min(480px, 76vh)", compact: "78vh" };

/**
 * The tabs under the field, each a link to the palette open on that tab, in
 * the order All, Branches, History, Screens and Actions. The open tab is the
 * current page.
 */
function PaletteTabs({ input }: { input: PaletteInput }) {
  return (
    <nav className="fo-palette-tabs" aria-label="Search in">
      {paletteTabs.map((tab) => (
        <AppLink
          key={tab}
          href={input.tabHref(tab)}
          className="fo-palette-tab"
          current={tab === input.tab}
          onPress={() => input.onTab(tab)}
        >
          {paletteTabLabels[tab]}
        </AppLink>
      ))}
    </nav>
  );
}

/**
 * The command palette over the viewer: one search over the branches and pull
 * requests, the history of the open branch, the screens of its catalogue and
 * the viewer's actions, in tabs. It is one viewer panel, named Search, a card
 * of a fixed height near the top of a pointer surface and the bottom sheet of
 * a compact one. The search's text is the palette's, so it stays as the
 * reader changes the tab, and each tab's own field takes the focus on a
 * pointer surface. The references are read once a tab lists them, and kept
 * for every tab after.
 */
export function CommandPalette({ input }: { input: PaletteInput }) {
  const compact = useCompact();
  const [query, setQuery] = useState("");
  // Each read starts once a tab lists it, and stays for the palette's life:
  // the references for All and Branches, the history for All and History.
  const [reads, setReads] = useState({ refs: false, history: false });
  const listsRefs = input.tab === "search" || input.tab === "switcher";
  const listsHistory = input.tab === "search" || input.tab === "history";
  if ((listsRefs && !reads.refs) || (listsHistory && !reads.history))
    setReads({
      refs: reads.refs || listsRefs,
      history: reads.history || listsHistory,
    });
  const refs = useRefsRead(input.projectId, listsRefs || reads.refs);
  const history = useHistoryRead(
    {
      ...input.history,
      projectId: input.projectId,
      workspaceSlug: input.place.workspaceSlug,
      projectSlug: input.place.projectSlug,
      onFollow: input.place.onFollow,
    },
    listsHistory || reads.history,
  );
  const field = {
    label: paletteTitle,
    placeholder: palettePlaceholder(input.tab, compact),
  };
  const shared = { query, onQuery: setQuery, field };
  const { toast } = useToast();
  // Share's link is read as the palette opens, so that a press of Copy link
  // copies it at once, inside the press, and then closes the palette.
  const copy = useShareLinkCopy(input.share);
  const copyLink = copy
    ? () => {
        const copied = copy();
        input.onClose();
        return copied;
      }
    : undefined;
  const actions = paletteActions({ ...input.actions, copyLink }, (copied) =>
    toast(
      copied
        ? { title: "Link copied", tone: "success", variant: "solid" }
        : { title: "Copying didn’t work here", tone: "error" },
    ),
  );
  return (
    <ViewerPanel
      id={input.tab}
      title={paletteTitle}
      wide
      top="14vh"
      height={height}
      className="fo-command-palette"
      onClose={input.onClose}
    >
      <PaletteTabs input={input} />
      <div className="fo-palette-results fo-panel-stack">
        {input.tab === "search" && (
          <AllTab
            {...shared}
            refs={refs}
            input={{
              place: input.place,
              history: history.state.status === "ready" ? history.rows : [],
              screens: input.screens,
              selected: input.selected,
              onSelect: input.onSelectScreen,
              actions,
            }}
          />
        )}
        {input.tab === "switcher" && (
          <SwitcherPanel
            {...shared}
            refs={refs}
            place={input.place}
            setUpPublishing={input.setUpPublishing}
          />
        )}
        {input.tab === "history" && (
          <HistoryPanel
            {...shared}
            {...input.history}
            history={history}
            projectId={input.projectId}
            workspaceSlug={input.place.workspaceSlug}
            projectSlug={input.place.projectSlug}
            onFollow={input.place.onFollow}
            onChoose={() => input.onTab("switcher")}
          />
        )}
        {input.tab === "screens" && (
          <ScreensTab
            {...shared}
            screens={input.screens}
            selected={input.selected}
            onSelect={input.onSelectScreen}
          />
        )}
        {input.tab === "actions" && (
          <ActionsTab {...shared} actions={actions} />
        )}
      </div>
    </ViewerPanel>
  );
}
