import { View } from "react-native";

import type { Viewport } from "@mokly/mokly";

import { TrailLabel } from "../../../components/button-parts";
import {
  favouriteFace,
  favouriteModel,
  favouriteName,
  favouritesCopy,
  isHidden,
} from "../../../fixtures/agent-favourites";
import type { SavedFavourite } from "../../../fixtures/agent-favourites";
import { effortLabels } from "../../../fixtures/agent-models";
import { Action } from "../page-parts";
import { FavouritesMenu } from "../viewer/agent-favourites-menu";

const copy = favouritesCopy;

/** The drawings of the section, which its controls lead to. */
export const favouritesPath = "product/settings/agents/favourites";
const pickerPath = favouritesPath + "/picker";

/** A row's picker and ×, side by side. */
const rowLine = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
} as const;

/**
 * The line under a hidden favourite: why the model menu leaves it out, with
 * its model ID as code, because the model list gives no label for it.
 */
function HiddenLine({ model }: { model: string }) {
  return (
    <p className="fo-note-detail fo-favourite-hidden">
      {copy.hidden.before}
      <code>{model}</code>
      {copy.hidden.after}
    </p>
  );
}

/**
 * One favourite: the picker, which names the model and its effort in muted
 * ink and opens the menu with no favourites, because the row sets one
 * favourite; then ×, named after the favourite. The list draws the handle.
 * A hidden favourite draws its picker greyed, and it still works, so a
 * pick of a listed model shows the favourite in the menu again. A line
 * under the row says why the menu leaves it out. While a removal saves, the
 * removed row stays greyed and its × says Removing… with the busy spinner;
 * every control of the section is off until the save ends.
 */
export function FavouriteRow({
  favourite,
  open,
  off,
  removing,
  viewport,
}: {
  favourite: SavedFavourite;
  open: boolean;
  off: boolean;
  removing: boolean;
  viewport: Viewport;
}) {
  const name = favouriteName(favourite);
  const instance =
    "favourite-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const hidden = isHidden(favourite);
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={rowLine}>
        <div className="fo-row-menu">
          <Action
            instance={instance}
            label={favouriteFace(favourite)}
            tone="quiet"
            size="sm"
            hasPopup="menu"
            expanded={open}
            disabled={off}
            to={open ? favouritesPath : pickerPath}
            content={
              <TrailLabel
                label={favouriteModel(favourite)}
                trail={effortLabels[favourite.effort]}
                tone="quiet"
                size="sm"
                greyed={hidden || removing}
              />
            }
          />
          {open && !hidden && (
            <FavouritesMenu
              choice={favourite}
              favourites={[]}
              viewport={viewport}
              side="below"
            />
          )}
        </div>
        <Action
          instance={instance + "-remove"}
          label={removing ? copy.removing : copy.remove(name)}
          icon="close"
          iconOnly={!removing}
          tone="quiet"
          size="sm"
          disabled={off}
          busy={removing ? copy.removingHeard(name) : undefined}
        />
      </View>
      {hidden && <HiddenLine model={favourite.model} />}
    </View>
  );
}
