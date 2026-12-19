import { publication } from "../../../fixtures/publications";
import { TextBar } from "../placeholders";

import { paletteBranches, palettePullRequests } from "./palette-rows";
import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { RefGroup } from "./rows";

/**
 * The groups of the command palette's results: a label over the rows of one
 * kind. The branch groups are the switcher's own, with the same rows and the
 * same destinations.
 */

/** One placeholder row, in the loaded row's frame, while a read runs. */
export const waitingRow: PanelRow = {
  id: "waiting",
  title: "",
  detail: "",
  waiting: true,
};

/**
 * One group: its label over its rows. The tool's own labels read in
 * uppercase mono. A `name` label is a name that a person wrote, such as a
 * branch or a catalogue section, so it keeps its own case. While a read runs,
 * `waiting` is the label's width, and the label draws as a bar.
 */
export function PaletteGroup({
  label,
  rows,
  name = false,
  waiting,
}: {
  label: string;
  rows: readonly PanelRow[];
  name?: boolean;
  waiting?: string;
}) {
  return (
    <section className="fo-ref-group">
      {waiting === undefined ? (
        <span
          className={name ? "fo-group-label fo-palette-name" : "fo-group-label"}
        >
          {label}
        </span>
      ) : (
        <span className="fo-group-label" aria-hidden="true">
          <TextBar width={waiting} />
        </span>
      )}
      <PanelList label={label || "Loading"} rows={rows} />
    </section>
  );
}

/** Where a branch row leads, as in the switcher. */
const destinations = {
  destination: "product/viewer/standalone",
  building: "product/viewer/standalone/publish/publishing",
  unpublished: "product/viewer/standalone/publish",
  agent: "product/viewer/standalone/agent",
} as const;

/** Where a pull request row leads, as in the switcher. */
const pullRequestDestinations = {
  destination: "product/viewer/pull-request",
  building: "product/viewer/pull-request/publishing",
  unpublished: "product/viewer/standalone/publish/pull-request",
} as const;

/**
 * The branch groups: the branches, then the pull requests. `names` keeps only
 * the named branches, in that order, for All. The branch the reader is on
 * says Current. While the read runs, each group draws one placeholder row.
 */
export function paletteRefGroups(
  options: {
    waiting?: boolean;
    label?: string;
    names?: readonly string[];
    pullRequests?: boolean;
    active?: string | undefined;
  } = {},
) {
  if (options.waiting)
    return (
      <>
        <RefGroup kind="branch" label="Branches" waiting="6em" />
        <RefGroup kind="pullRequest" label="Pull requests" waiting="9em" />
      </>
    );
  const names = options.names;
  const branches =
    names === undefined
      ? paletteBranches
      : names.flatMap((name) =>
          paletteBranches.filter((branch) => branch.name === name),
        );
  return (
    <>
      <RefGroup
        kind="branch"
        label={options.label ?? "Branches"}
        refs={branches}
        {...destinations}
        {...(names === undefined ? { current: publication.branch } : {})}
        {...(options.active === undefined ? {} : { active: options.active })}
      />
      {options.pullRequests !== false && (
        <RefGroup
          kind="pullRequest"
          label="Pull requests"
          refs={palettePullRequests}
          {...pullRequestDestinations}
        />
      )}
    </>
  );
}
