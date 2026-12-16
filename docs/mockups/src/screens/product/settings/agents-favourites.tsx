import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { SortableList } from "@firna/ui/sortable-list";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import type { Viewport } from "@mokly/mokly";

import { TrailLabel } from "../../../components/button-parts";
import { staticNoop } from "../../../components/static-controls";
import { Button } from "../../../entries/design/button.mockup";
import { Panel } from "../../../entries/design/panel.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import {
  favouritesCopy,
  pickedRow,
  sectionFavourites,
  takenModel,
} from "../../../fixtures/agent-favourites";
import type { FavouritesState } from "../../../fixtures/agent-favourites";
import {
  choiceName,
  effortLabels,
  favouriteLimit,
  modelLabel,
  modelMenuCopy,
} from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Section } from "../page-parts";
import { FavouritesMenu } from "../viewer/agent-favourites-menu";
import { addFavouriteEntries } from "../viewer/agent-model-rows";

/**
 * The Favourites section of the personal Agents pane, under Logins, as
 * Conductive's Favourites section: up to five full choices that the model
 * menu lists first, in this order. It is the only place that adds, orders
 * and removes them, and each change saves at once.
 */

const copy = favouritesCopy;

/** The drawings of the section, which its controls lead to. */
export const favouritesPath = "product/settings/agents/favourites";
const addPath = favouritesPath + "/add";
const pickerPath = favouritesPath + "/picker";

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
function AddPopover() {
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

/**
 * One favourite: the picker, which names the model and its effort in muted
 * ink and opens the menu with no favourites, because the row sets one
 * favourite; then ×, named after the favourite. The list draws the handle.
 */
function FavouriteRow({
  favourite,
  open,
  viewport,
}: {
  favourite: ModelChoice;
  open: boolean;
  viewport: Viewport;
}) {
  const name = choiceName(favourite);
  const instance =
    "favourite-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <div className="fo-row-menu">
        <Action
          instance={instance}
          label={modelMenuCopy.face(favourite)}
          tone="quiet"
          size="sm"
          hasPopup="menu"
          expanded={open}
          to={open ? favouritesPath : pickerPath}
          content={
            <TrailLabel
              label={modelLabel(favourite)}
              trail={effortLabels[favourite.effort]}
              tone="quiet"
              size="sm"
            />
          }
        />
        {open && (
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
        label={copy.remove(name)}
        icon="close"
        iconOnly
        tone="quiet"
        size="sm"
      />
    </View>
  );
}

/** The favourites in the order of the menu, each with its handle. */
function FavouriteList({
  list,
  state,
  viewport,
}: {
  list: readonly ModelChoice[];
  state: FavouritesState;
  viewport: Viewport;
}) {
  return (
    <SortableList
      accessibilityLabel={copy.section}
      items={[...list]}
      itemKey={(favourite) => favourite.model + ":" + favourite.effort}
      itemLabel={(favourite) => choiceName(favourite)}
      handle="start"
      size="sm"
      onReorder={staticNoop}
      renderItem={(favourite, index) => (
        <FavouriteRow
          favourite={favourite}
          open={state === "picker" && index === pickedRow}
          viewport={viewport}
        />
      )}
    />
  );
}

/**
 * The section in one of its states. With no favourite, a muted line takes
 * the list's place. A pick of Add a favourite that added nothing leaves a
 * line under the list that says why, and Add a favourite is off while the
 * list holds five, with a line that says so. A failed save keeps the saved
 * list, with the cause above it and the reference beneath it.
 */
export function FavouritesSection({
  state,
  viewport,
}: {
  state: FavouritesState;
  viewport: Viewport;
}) {
  const list = sectionFavourites[state];
  const full = list.length >= favouriteLimit;
  const adding = state === "add";
  const rows = <FavouriteList list={list} state={state} viewport={viewport} />;
  return (
    <Section
      title={copy.section}
      description={copy.intro}
      action={
        <div className="fo-row-menu">
          <Action
            instance="favourites-add"
            label={copy.add}
            icon="start"
            size="sm"
            hasPopup="menu"
            expanded={adding}
            disabled={full}
            to={adding ? favouritesPath : addPath}
          />
          {adding && viewport === "desktop" && <AddPopover />}
        </div>
      }
    >
      {list.length === 0 ? (
        <p className="fo-note-detail">{copy.empty}</p>
      ) : state === "failed" ? (
        <WriteFailure
          moklyInstance="favourites-failure"
          cause={copy.notSaved}
          reference={failureReference}
          control={rows}
        />
      ) : (
        rows
      )}
      {state === "no-free-effort" && (
        <p className="fo-note-detail" role="status">
          {copy.noFreeEffort(takenModel)}
        </p>
      )}
      {full && <p className="fo-note-detail">{copy.limit}</p>}
    </Section>
  );
}
