import { SortableList } from "@firna/ui/sortable-list";

import type { Viewport } from "@mokly/mokly";

import { staticNoop } from "../../../components/static-controls";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import {
  favouriteName,
  favouritesCopy,
  pickedRow,
  removedRow,
  sectionFavourites,
  takenModel,
} from "../../../fixtures/agent-favourites";
import type {
  FavouritesState,
  SavedFavourite,
} from "../../../fixtures/agent-favourites";
import { favouriteLimit } from "../../../fixtures/agent-models";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Section } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";

import { FavouriteRow, favouritesPath } from "./agents-favourite-row";
import { AddPopover } from "./agents-favourites-add";

/**
 * The Favourites section of the personal Agents pane, under Logins, as
 * Conductive's Favourites section: up to five full choices that the model
 * menu lists first, in this order. It is the only place that adds, orders
 * and removes them, and each change saves at once.
 */

const copy = favouritesCopy;

const addPath = favouritesPath + "/add";

/** The width of Add a favourite at a section row's size, in px. */
const addWidth = 136;

/**
 * The favourites in the order of the menu, each with its handle. While a
 * removal saves, every handle is off.
 */
function FavouriteList({
  list,
  state,
  viewport,
}: {
  list: readonly SavedFavourite[];
  state: FavouritesState;
  viewport: Viewport;
}) {
  const saving = state === "saving";
  return (
    <SortableList
      accessibilityLabel={copy.section}
      items={[...list]}
      itemKey={(favourite) => favourite.model + ":" + favourite.effort}
      itemLabel={(favourite) => favouriteName(favourite)}
      handle="start"
      size="sm"
      itemDisabled={() => saving}
      onReorder={staticNoop}
      renderItem={(favourite, index) => (
        <FavouriteRow
          favourite={favourite}
          open={state === "picker" && index === pickedRow}
          off={saving}
          removing={saving && index === removedRow}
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
 * above it and the reference beneath it. While a removal saves, the
 * removed row stays with its × busy, and Add a favourite is off.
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
            disabled={full || state === "saving"}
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
