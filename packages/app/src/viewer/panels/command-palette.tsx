import { useToast } from "@firna/ui/toast";
import { useState } from "react";

import { AppLink } from "../../components/app-link";
import { useCompact } from "../../layout/viewport";
import { ViewerPanel } from "../panel";

import { HistoryPanel } from "./history";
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
  const [readsRefs, setReadsRefs] = useState(false);
  const listsRefs = input.tab === "search" || input.tab === "switcher";
  if (listsRefs && !readsRefs) setReadsRefs(true);
  const refs = useRefsRead(input.projectId, listsRefs || readsRefs);
  const field = {
    label: paletteTitle,
    placeholder: palettePlaceholder(input.tab, compact),
  };
  const shared = { query, onQuery: setQuery, field };
  const { toast } = useToast();
  const actions = paletteActions(input.actions, (copied) =>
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
