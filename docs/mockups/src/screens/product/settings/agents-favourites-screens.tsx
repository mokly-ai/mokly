import type { Viewport } from "@mokly/mokly";

import type { FavouritesState } from "../../../fixtures/agent-favourites";

import { favouritesPath } from "./agents-favourite-row";
import { FavouritesSection } from "./agents-favourites";
import { AddFavouriteSheet } from "./agents-favourites-add";
import { AgentsPane } from "./agents-pane";

/**
 * Cal's Agents pane with its Favourites section under Logins, in each state
 * of the section. Each is one named screen component that renders in both
 * viewports. A phone opens the list of Add a favourite as a bottom sheet in
 * the pane's modal slot.
 */

/** Cal's pane with the section in one state, at its own drawing. */
function FavouritesPane({
  state,
  viewport,
  screen,
}: {
  state: FavouritesState;
  viewport: Viewport;
  screen: string;
}) {
  const sheet = state === "add" && viewport === "mobile";
  return (
    <AgentsPane
      scope="personal"
      state="default"
      viewport={viewport}
      screen={screen}
      after={<FavouritesSection state={state} viewport={viewport} />}
      {...(sheet ? { modal: <AddFavouriteSheet /> } : {})}
    />
  );
}

/**
 * Cal's four favourites, in the order of the menu: each with its handle,
 * its picker and ×, and Add a favourite.
 */
// status: "ahead" (agent sessions, Claude and Codex)
export function SettingsAgentsFavouritesScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane state="saved" viewport={viewport} screen={favouritesPath} />
  );
}

/** Cal removed every favourite: the line in place of the list. */
export function SettingsAgentsFavouritesEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="empty"
      viewport={viewport}
      screen={favouritesPath + "/empty"}
    />
  );
}

/** Add a favourite open: every model in one group for each agent. */
export function SettingsAgentsFavouritesAddScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="add"
      viewport={viewport}
      screen={favouritesPath + "/add"}
    />
  );
}

/** Five favourites: Add a favourite is off, and a line says why. */
export function SettingsAgentsFavouritesFullScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="full"
      viewport={viewport}
      screen={favouritesPath + "/limit"}
    />
  );
}

/** A move that the account did not save: the saved list stays. */
export function SettingsAgentsFavouritesFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="failed"
      viewport={viewport}
      screen={favouritesPath + "/failed"}
    />
  );
}

/**
 * Cal's first favourite, which the account did not save: the empty line
 * stays, with the cause above it and Details beneath it.
 */
export function SettingsAgentsFavouritesFailedEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="failed-empty"
      viewport={viewport}
      screen={favouritesPath + "/failed-empty"}
    />
  );
}

/**
 * Cal picked Haiku 5.5 in Add a favourite while Haiku 5.5 is a favourite at
 * each of its efforts: the pick added nothing, and a line says why.
 */
export function SettingsAgentsFavouritesTakenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="no-free-effort"
      viewport={viewport}
      screen={favouritesPath + "/no-free-effort"}
    />
  );
}

/**
 * The picker of GPT-6.2 Sol High open: the menu with no favourites, All
 * models then Effort, because the row sets one favourite.
 */
export function SettingsAgentsFavouritesPickerScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="picker"
      viewport={viewport}
      screen={favouritesPath + "/picker"}
    />
  );
}

/**
 * The model list no longer holds Opus 5.1, so Cal's old Opus 5.1 Max stays
 * saved and the model menu leaves it out: its row is greyed, with a line
 * under it that names the model ID. Its handle, its picker and × work.
 */
export function SettingsAgentsFavouritesHiddenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="hidden"
      viewport={viewport}
      screen={favouritesPath + "/hidden"}
    />
  );
}

/**
 * Cal removed Opus 5.5 Max, and the account still saves the list: the row
 * stays greyed with its × busy, and the handles, the pickers, the other ×
 * and Add a favourite are off until the save ends.
 */
export function SettingsAgentsFavouritesSavingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FavouritesPane
      state="saving"
      viewport={viewport}
      screen={favouritesPath + "/saving"}
    />
  );
}
