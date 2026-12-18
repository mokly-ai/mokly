import type {
  LocalCheckout,
  LocalRepository,
} from "../../../desktop/src/local-bridge";
import { localPath } from "../navigation/local-path";
import type { PanelRow } from "../viewer/panels/panel-rows";

import { checkoutName, checkoutRowState, homeRelative } from "./host-view";
import { repositoryCheckout } from "./start-rule";

/** What a row that opens a checkout does, and the folder that is `~`. */
export interface LocalRowPlace {
  homeFolder: string;
  /** Write the address of a checkout. */
  open: (checkoutId: string) => void;
}

/** A row's own fields, before what a press on it does. */
type RowFields = Pick<PanelRow, "id" | "title" | "form" | "detail" | "status">;

/** A row that leads to a checkout, with the press that opens it. */
function leading(
  row: RowFields,
  checkoutId: string,
  place: LocalRowPlace,
): PanelRow {
  return {
    ...row,
    href: localPath(checkoutId),
    onFollow: () => place.open(checkoutId),
  };
}

/** The key of a checkout's row, which no reference row's key can equal. */
export function checkoutRowId(checkoutId: string): string {
  return "local:" + checkoutId;
}

/**
 * The Local group's row of one checkout: its branch in mono, or its folder's
 * last segment in sans, then whether its screens are live and its folder,
 * with that state's tone on its dot. The checkout the reader is on says
 * Current; every other row opens its checkout.
 */
function checkoutRow(
  checkout: LocalCheckout,
  currentId: string,
  place: LocalRowPlace,
): PanelRow {
  const state = checkoutRowState(checkout.host, checkout.id === currentId);
  const name = checkoutName(checkout);
  const row: RowFields = {
    id: checkoutRowId(checkout.id),
    title: name.name,
    form: name.branch ? "reference" : "plain",
    detail:
      state.word + " · " + homeRelative(checkout.folder, place.homeFolder),
    status: state.tone,
  };
  return checkout.id === currentId
    ? { ...row, current: true, mark: "Current" }
    : leading(row, checkout.id, place);
}

/** The Local group's rows, one for each checkout, in the repository's order. */
export function checkoutRows(
  repository: LocalRepository,
  currentId: string,
  place: LocalRowPlace,
): PanelRow[] {
  return repository.checkouts.map((checkout) =>
    checkoutRow(checkout, currentId, place),
  );
}

/**
 * The Repositories panel's rows: each repository with its folder. The one
 * that holds the shown checkout says Current. Another repository opens the
 * last checkout of it that the window showed, else its main worktree, and a
 * repository with no checkout is a row that opens nothing.
 */
export function repositoryRows(
  repositories: readonly LocalRepository[],
  currentFolder: string,
  remembered: Readonly<Record<string, string>>,
  place: LocalRowPlace,
): PanelRow[] {
  return repositories.map((repository) => {
    const row: RowFields = {
      id: "repository:" + repository.folder,
      title: repository.name,
      detail: homeRelative(repository.folder, place.homeFolder),
    };
    if (repository.folder === currentFolder)
      return { ...row, current: true, mark: "Current" };
    const target = repositoryCheckout(
      repository,
      remembered[repository.folder],
    );
    return target === undefined ? row : leading(row, target, place);
  });
}
