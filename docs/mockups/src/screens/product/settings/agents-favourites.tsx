import { SortableList } from "@firna/ui/sortable-list";
import { View } from "react-native";

import type { Viewport } from "@mokly/mokly";

import { TrailLabel } from "../../../components/button-parts";
import { staticNoop } from "../../../components/static-controls";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import {
  favouriteFace,
  favouriteModel,
  favouriteName,
  favouritesCopy,
  isHidden,
  pickedRow,
  sectionFavourites,
  takenModel,
} from "../../../fixtures/agent-favourites";
import type {
  FavouritesState,
  SavedFavourite,
} from "../../../fixtures/agent-favourites";
import { effortLabels, favouriteLimit } from "../../../fixtures/agent-models";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Section } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";
import { FavouritesMenu } from "../viewer/agent-favourites-menu";

import { AddPopover } from "./agents-favourites-add";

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

/** The width of Add a favourite at a section row's size, in px. */
const addWidth = 136;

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
 * under the row says why the menu leaves it out.
 */
function FavouriteRow({
  favourite,
  open,
  viewport,
}: {
  favourite: SavedFavourite;
  open: boolean;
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
            to={open ? favouritesPath : pickerPath}
            content={
              <TrailLabel
                label={favouriteModel(favourite)}
                trail={effortLabels[favourite.effort]}
                tone="quiet"
                size="sm"
                greyed={hidden}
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
          label={copy.remove(name)}
          icon="close"
          iconOnly
          tone="quiet"
          size="sm"
        />
      </View>
      {hidden && <HiddenLine model={favourite.model} />}
    </View>
  );
}

/** The favourites in the order of the menu, each with its handle. */
function FavouriteList({
  list,
  state,
  viewport,
}: {
  list: readonly SavedFavourite[];
  state: FavouritesState;
  viewport: Viewport;
}) {
  return (
    <SortableList
      accessibilityLabel={copy.section}
      items={[...list]}
      itemKey={(favourite) => favourite.model + ":" + favourite.effort}
      itemLabel={(favourite) => favouriteName(favourite)}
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
 * list, or the empty line after a refused first favourite, with the cause
 * above it and the reference beneath it.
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
  // One failure frame stands around either the list or the empty line.
  const body =
    list.length === 0 ? (
      <p className="fo-note-detail">{copy.empty}</p>
    ) : (
      <FavouriteList list={list} state={state} viewport={viewport} />
    );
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
      {state === "failed" || state === "failed-empty" ? (
        <WriteFailure
          moklyInstance="favourites-failure"
          cause={copy.notSaved}
          reference={failureReference}
          control={body}
        />
      ) : (
        body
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

/**
 * The section while the pane reads the logins, the favourites and the model
 * list together: its title and line stay as text, Add a favourite waits in
 * its box, and one bar stands for the list. The pane's one waiting region
 * holds it, so it names no wait of its own.
 */
export function FavouritesWait() {
  return (
    <Section
      title={copy.section}
      description={copy.intro}
      action={<ControlPlaceholder size="sm" width={addWidth} />}
    >
      <TextBar className="fo-note-detail" width="16em" />
    </Section>
  );
}
