import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";

/**
 * The composer's model menu while it is open. The live menu is Firna's
 * responsive menu, which portals from an effect and draws nothing in static
 * markup, so this drawing composes its public parts: the popover surface and
 * the list in the package's surface chrome, on a phone too, because the
 * responsive menu draws an anchored popover on the web at every width. The
 * list holds two groups, the models and then the efforts, with the
 * composer's choice, Opus at High, marked. A pick changes its own part of the
 * choice and closes the menu.
 */

const copy = agentCopy.composer;

/**
 * Where the live portal places the menu over the composer's foot, which
 * leaves no room below it: above the face by the package's 6px gutter, its
 * start edge on the face's.
 */
const placement: ViewStyle = {
  bottom: "100%",
  left: 0,
  marginBottom: 6,
  minWidth: 200,
};

/** One group's heading and its choices, the chosen one marked. */
function group(
  id: string,
  heading: string,
  choices: readonly string[],
  chosen: string,
): DropdownListEntry[] {
  return [
    { id, label: heading, type: "section" },
    ...choices.map((choice): DropdownListEntry => ({
      id: id + ":" + choice,
      label: choice,
      type: "item",
      selected: choice === chosen,
      onPress: staticNoop,
    })),
  ];
}

/** The menu's rows: the models under Model, then the efforts under Effort. */
const entries: DropdownListEntry[] = [
  ...group("model", copy.menu.model, copy.menu.models, copy.model),
  ...group("effort", copy.menu.effort, copy.menu.efforts, copy.effort),
];

/**
 * The open menu, named as its face is. As it opens, the keyboard's row is
 * the first chosen one, the model, as the live menu sets it.
 */
export function ModelMenuPopover() {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, placement]}>
      <PopoverSurface label={copy.modelName}>
        <DropdownList
          label={copy.modelName}
          listRole="menu"
          activeId={"model:" + copy.model}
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
