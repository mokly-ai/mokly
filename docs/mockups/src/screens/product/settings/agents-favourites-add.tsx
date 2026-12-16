import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { staticNoop } from "../../../components/static-controls";
import { Button } from "../../../entries/design/button.mockup";
import { Panel } from "../../../entries/design/panel.mockup";
import { favouritesCopy } from "../../../fixtures/agent-favourites";
import { addFavouriteEntries } from "../viewer/agent-model-rows";

/**
 * The list of Add a favourite in the Favourites section: a popover below
 * the button on a computer, and a bottom sheet on a phone.
 */

const copy = favouritesCopy;

/**
 * Where the live portal places the list of Add a favourite: below the
 * button by the package's 6px gutter, its end edge on the button's.
 */
const addPlacement: ViewStyle = {
  position: "absolute",
  top: "100%",
  right: 0,
  marginTop: 6,
  minWidth: 200,
};

/** The list of Add a favourite, in one group for each agent. */
function AddList({ marked }: { marked: boolean }) {
  const entries = addFavouriteEntries();
  return (
    <DropdownList
      label={copy.add}
      listRole="menu"
      activeId={marked ? (entries[1]?.id ?? null) : null}
      highlightVariant="ringFill"
      maxHeight={400}
      onClose={staticNoop}
      onActiveIdChange={staticNoop}
      entries={entries}
      testID="firna-responsive-menu"
    />
  );
}

/** The list open below Add a favourite on a computer. */
export function AddPopover() {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, addPlacement]}>
      <PopoverSurface label={copy.add}>
        <AddList marked />
      </PopoverSurface>
    </View>
  );
}

/**
 * The list of Add a favourite in a bottom sheet, as a phone opens a menu of
 * a settings section, titled Add a favourite, with Cancel. The pane draws it
 * in its modal slot, so the frame beneath is inert.
 */
export function AddFavouriteSheet() {
  return (
    <Panel
      moklyInstance="add-favourite-sheet"
      label={copy.add}
      header={<span className="fo-viewer-panel-title">{copy.add}</span>}
      actions={
        <Button
          moklyInstance="add-favourite-cancel"
          label="Cancel"
          tone="quiet"
          size="sm"
        />
      }
    >
      <AddList marked={false} />
    </Panel>
  );
}
