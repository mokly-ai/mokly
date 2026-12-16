import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import type { Viewport } from "@mokly/mokly";

import { staticNoop } from "../../../components/static-controls";
import type { LoginAgent } from "../../../fixtures/agent-logins";
import { modelMenuCopy } from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";

import {
  allModelsEntries,
  backEntry,
  divider,
  effortEntries,
  menuEntries,
} from "./agent-model-rows";

/**
 * The model menu with favourites, drawn open beside its picker, as
 * Conductive's `FavouritesMenu` draws it. The live menu is Firna's
 * responsive menu, which portals from an effect and draws nothing in static
 * markup, so this drawing composes its public parts: the popover surface and
 * the list in the package's surface chrome. A submenu opens beside the menu
 * on a computer, and in place of the menu with Back at its top on a phone,
 * which has no room beside it.
 */

const copy = modelMenuCopy;

/** Which part of the menu is open: the menu alone, or one submenu. */
export type MenuView = "menu" | "all-models" | "effort";

/** Where the menu opens: above a composer's face, or below a picker. */
export type MenuSide = "above" | "below";

/**
 * The height of each entry of Firna's list, from its row styles: a row's
 * 8px above and below its 18px line, a line's 1px with 4px on each side,
 * and a group's heading.
 */
const heights = { item: 34, footer: 34, divider: 9, section: 23 } as const;

/** The height of a list's entries before the entry `id`, or of them all. */
function heightTo(entries: readonly DropdownListEntry[], id?: string): number {
  const stop = entries.findIndex((entry) => entry.id === id);
  return entries
    .slice(0, stop < 0 ? entries.length : stop)
    .reduce((sum, entry) => sum + heights[entry.type], 0);
}

/** Where the live portal places the menu by its picker. */
function sideStyle(side: MenuSide): ViewStyle {
  return side === "above"
    ? { bottom: "100%", left: 0, marginBottom: 6 }
    : { top: "100%", left: 0, marginTop: 6 };
}

/** One surface of the menu, with its list, the keyboard's row `active`. */
function Surface({
  label,
  entries,
  active,
  width,
}: {
  label: string;
  entries: DropdownListEntry[];
  active: string | null;
  width: number;
}) {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, { position: "relative", minWidth: width }]}>
      <PopoverSurface label={label}>
        <DropdownList
          label={label}
          listRole="menu"
          activeId={active}
          maxHeight={400}
          onClose={staticNoop}
          onActiveIdChange={staticNoop}
          entries={entries}
          testID="firna-responsive-menu"
        />
      </PopoverSurface>
    </View>
  );
}

/** The ID of the row that a list marks, as the keyboard's row on opening. */
function marked(entries: readonly DropdownListEntry[]): string | null {
  const found = entries.find(
    (entry) => entry.type === "item" && entry.selected === true,
  );
  return (
    found?.id ?? entries.find((entry) => entry.type === "item")?.id ?? null
  );
}

/**
 * The open model menu. `favourites` are the member's, which the menu lists
 * first; with none, it starts with All models. `sessionAgent` is the agent
 * of a session with messages, whose other agent's models open a new
 * session; a draft gives none. `view` names the open submenu.
 */
export function FavouritesMenu({
  choice,
  favourites,
  sessionAgent,
  view = "menu",
  viewport,
  side = "above",
}: {
  choice: ModelChoice;
  favourites: readonly ModelChoice[];
  sessionAgent?: LoginAgent;
  view?: MenuView;
  viewport: Viewport;
  side?: MenuSide;
}) {
  const menu = menuEntries(choice, {
    favourites,
    ...(sessionAgent === undefined ? {} : { sessionAgent }),
  });
  const place: ViewStyle = { position: "absolute", ...sideStyle(side) };
  if (view === "menu")
    return (
      <View style={place}>
        <Surface
          label={copy.name}
          entries={menu}
          active={marked(menu)}
          width={200}
        />
      </View>
    );
  const label = view === "effort" ? copy.effort : copy.allModels;
  const submenu =
    view === "effort"
      ? effortEntries(choice)
      : allModelsEntries(choice, sessionAgent);
  if (viewport === "mobile")
    return (
      <View style={place}>
        <Surface
          label={label}
          entries={[backEntry(), divider("back-end"), ...submenu]}
          active={marked(submenu)}
          width={200}
        />
      </View>
    );
  // The submenu starts level with its row, unless it would then pass the
  // bottom of a menu that opens above its picker, where it ends level with
  // the menu instead.
  const offset = heightTo(menu, view);
  const fits = side === "below" || offset + heightTo(submenu) <= heightTo(menu);
  return (
    <View
      style={[
        place,
        {
          flexDirection: "row",
          gap: 4,
          alignItems: fits ? "flex-start" : "flex-end",
        },
      ]}
    >
      <Surface label={copy.name} entries={menu} active={view} width={200} />
      <View style={fits ? { marginTop: offset } : {}}>
        <Surface
          label={label}
          entries={submenu}
          active={marked(submenu)}
          width={168}
        />
      </View>
    </View>
  );
}
