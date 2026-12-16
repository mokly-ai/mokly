import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { staticNoop } from "../../../components/static-controls";
import {
  localCopy,
  newWorktree,
  shownCheckout,
} from "../../../fixtures/local-mode";
import { AgentGlyph } from "../agent-icons";
import { LocalGlyph } from "../local-icons";
import type { LocalGlyphName } from "../local-icons";
import { Action } from "../page-parts";

// status: "ahead" (local mode, agent sessions)

/**
 * The start place picker under a draft's composer: where Claude works,
 * Local checkout, New worktree or Cloud, as the app last chose it for this
 * repository, and for New worktree its start branch. The face opens a menu
 * above it. Cloud needs a sign-in, a matched project, the reader's right to
 * start agents, a connected repository and GitHub, and the branch on GitHub.
 * While one of them is missing, its row is disabled and says in one line
 * what makes it available, and the face falls back to Local checkout.
 */

const copy = localCopy.start;

/** Where a session's work goes. */
export type StartPlace = "local" | "worktree" | "cloud";

/** Why Cloud is not available, each with the one line that says what fixes it. */
export type CloudOff = keyof typeof copy.cloudOff;

/** Whether Cloud is available: signed in to a matched project, or why not. */
export type CloudAccess = "available" | CloudOff;

/** What the Cloud row says under its name, by its access. */
function cloudDetail(cloud: CloudAccess): string {
  return cloud === "available" ? copy.cloudDetail : copy.cloudOff[cloud];
}

/** The words and glyph of each place. */
const places = {
  local: { label: copy.local, glyph: "local" },
  worktree: { label: copy.worktree, glyph: "worktree" },
  cloud: { label: copy.cloud, glyph: "cloud" },
} as const satisfies Record<
  StartPlace,
  { label: string; glyph: LocalGlyphName }
>;

/**
 * Where the menu stands: above the face by the package's 6px gutter, its
 * start edge on the face's, as the composer's model menu stands.
 */
const placement: ViewStyle = {
  bottom: "100%",
  left: 0,
  marginBottom: 6,
  minWidth: 260,
  position: "absolute",
};

/** The row under the composer, at the composer's inset. */
const row: ViewStyle = {
  alignItems: "center",
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  paddingBottom: 12,
  paddingHorizontal: 16,
};

/** The face and its menu stand in one box, which the menu takes its place from. */
const anchor: ViewStyle = { position: "relative", flexShrink: 0 };

/** The rows of the open menu, the chosen place marked. */
function entries(chosen: StartPlace, cloud: CloudAccess): DropdownListEntry[] {
  const detail = {
    local: copy.localDetail(shownCheckout.branch),
    worktree: copy.worktreeDetail,
    cloud: cloudDetail(cloud),
  } as const satisfies Record<StartPlace, string>;
  return (["local", "worktree", "cloud"] as const).map((place) => ({
    id: place,
    label: places[place].label,
    secondary: detail[place],
    type: "item",
    selected: place === chosen,
    leading: ({ color }: { color: string }) => (
      <LocalGlyph name={places[place].glyph} color={color} />
    ),
    onPress: staticNoop,
    ...(place === "cloud" && cloud !== "available" ? { disabled: true } : {}),
  }));
}

/** The open menu, named as its face is, its keys on the chosen row. */
function PlaceMenu({
  chosen,
  cloud,
}: {
  chosen: StartPlace;
  cloud: CloudAccess;
}) {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, placement]}>
      <PopoverSurface label={copy.place}>
        <DropdownList
          label={copy.place}
          listRole="menu"
          activeId={chosen}
          maxHeight={400}
          onClose={staticNoop}
          onActiveIdChange={staticNoop}
          entries={entries(chosen, cloud)}
          testID="firna-responsive-menu"
        />
      </PopoverSurface>
    </View>
  );
}

/** The face of the picker: the place's glyph, its name and the chevron. */
function PlaceFace({
  chosen,
  open,
  to,
}: {
  chosen: StartPlace;
  open: boolean;
  to?: string;
}) {
  const place = places[chosen];
  return (
    <Action
      instance="local-start-place"
      label={copy.place + ": " + place.label}
      tone="quiet"
      size="sm"
      singleLine
      hasPopup="menu"
      expanded={open}
      {...(to === undefined ? {} : { to })}
      content={
        <span className="fo-canvas-pill-content">
          <LocalGlyph name={place.glyph} size={14} />
          {place.label}
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/** New worktree's start branch, which opens the branch list. */
function StartBranch() {
  return (
    <Action
      instance="local-start-branch"
      label={copy.startFrom + " " + newWorktree.from}
      tone="quiet"
      size="sm"
      singleLine
      content={
        <span className="fo-canvas-pill-content">
          <AgentGlyph name="branch" size={14} />
          <code>{newWorktree.from}</code>
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/**
 * The picker's row: the face, with its menu open or not, and New worktree's
 * start branch beside it. `to` is the drawing that a press on the face
 * leads to.
 */
export function StartPlacePicker({
  chosen,
  open = false,
  cloud = "available",
  to,
}: {
  chosen: StartPlace;
  open?: boolean;
  cloud?: CloudAccess;
  to?: string;
}) {
  return (
    <View style={row}>
      <View style={anchor}>
        <PlaceFace
          chosen={chosen}
          open={open}
          {...(to === undefined ? {} : { to })}
        />
        {open && <PlaceMenu chosen={chosen} cloud={cloud} />}
      </View>
      {chosen === "worktree" && <StartBranch />}
    </View>
  );
}
