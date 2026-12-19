import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranches, sandboxTones } from "../../../fixtures/agent-session";
import {
  machineCopy,
  machineDetail,
  pricingBranch,
} from "../../../fixtures/member-machine";
import type { MemberMachine } from "../../../fixtures/member-machine";
import {
  branches,
  listBranches,
  publicationTones,
  pullRequests,
} from "../../../fixtures/publications";
import type { PublicationRef } from "../../../fixtures/publications";

import { agentPath } from "./agent-tabs";
import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { ViewerPanelScreen } from "./screen";
import { SwitcherSearch } from "./switcher-screen";

/**
 * The branch selector of the machine-place review, open over the viewer:
 * the search, the Branches group with the agent branch that Cal's machine
 * has checked out, option B's Machines group, and the pull requests. The
 * row the reader is on says Current, and on desktop the search's keys are
 * on it.
 */

/** One row of the review's Branches group: a branch or an agent branch. */
type BranchRow =
  | PublicationRef
  | { id: string; name: string; sandbox: "live"; detail?: string };

/** Where a reference's row leads, which the review does not redraw. */
function referenceTarget(ref: PublicationRef): string {
  return ref.ready
    ? "product/viewer/standalone"
    : "product/viewer/standalone/publish";
}

/** A branch's row: its publication, or an agent branch's sandbox. */
function branchRow(ref: BranchRow, to: string | undefined): PanelRow {
  if ("sandbox" in ref)
    return {
      id: ref.id,
      title: ref.name,
      form: "reference",
      detail: ref.detail ?? agentCopy.states[ref.sandbox],
      status: sandboxTones[ref.sandbox],
      ...(to === undefined ? {} : { to }),
    };
  return {
    id: ref.id,
    title: ref.name,
    form: "reference",
    detail: ref.detail,
    status: publicationTones[ref.state],
    ...(ref.sha === undefined ? {} : { sha: ref.sha }),
    to: referenceTarget(ref),
  };
}

/** One group of rows under its label, as the switcher draws it. */
function Group({ label, rows }: { label: string; rows: readonly PanelRow[] }) {
  return (
    <section className="fo-ref-group">
      <span className="fo-group-label">{label}</span>
      <PanelList label={label} rows={rows} />
    </section>
  );
}

/** Marks the row of `current` as the reader's, and active on desktop. */
function marked(
  rows: readonly PanelRow[],
  current: string,
  viewport: Viewport,
): PanelRow[] {
  return rows.map((row) =>
    row.id === current && !row.waiting
      ? {
          id: row.id,
          title: row.title,
          ...(row.form === undefined ? {} : { form: row.form }),
          ...(row.detail === undefined ? {} : { detail: row.detail }),
          ...(row.status === undefined ? {} : { status: row.status }),
          ...(row.sha === undefined ? {} : { sha: row.sha }),
          current: true,
          mark: "Current",
          active: viewport === "desktop",
        }
      : row,
  );
}

/** A machine's row under option B, which opens the machine's own address. */
export function machineRow(machine: MemberMachine, to: string): PanelRow {
  return {
    id: machine.id,
    title: machine.label,
    form: "reference",
    detail: machineDetail(machine),
    status: "success",
    to,
  };
}

/**
 * The open branch selector. `pricing` is what the row of the agent branch
 * says and `pricingTo` where it leads, `machines` option B's Machines
 * group, which leads the list, and `current` the id of the reader's
 * row: the branch of the viewer beneath, `calummoore/sydney-v1`.
 */
export function MachineSelector({
  viewport,
  screen,
  close,
  pricing,
  pricingTo,
  machines,
  current = "sydney",
}: {
  viewport: Viewport;
  screen: string;
  close: string;
  pricing: string;
  pricingTo: string;
  machines?: readonly PanelRow[];
  current?: string;
}) {
  const listed = listBranches<BranchRow>([
    ...branches,
    ...agentBranches,
    {
      id: "pricing",
      name: pricingBranch.name,
      sandbox: "live",
      detail: pricing,
    },
  ]);
  const branchRows = listed.map((ref) =>
    branchRow(
      ref,
      ref.id === "pricing"
        ? pricingTo
        : "sandbox" in ref
          ? agentPath
          : undefined,
    ),
  );
  const pullRequestRows = pullRequests.map((ref): PanelRow => ({
    id: ref.id,
    title: ref.name,
    form: "pullRequest",
    detail: ref.detail,
    status: publicationTones[ref.state],
    ...(ref.sha === undefined ? {} : { sha: ref.sha }),
    to: "product/viewer/pull-request",
  }));
  return (
    <ViewerPanelScreen
      id="product/viewer/switcher"
      state="default"
      viewport={viewport}
      title="Branches and pull requests"
      close={close}
      screen={screen}
      search={<SwitcherSearch value="" disabled={false} viewport={viewport} />}
      keys={{ rowActive: viewport === "desktop" }}
    >
      <div className="fo-panel-stack">
        {machines && <Group label={machineCopy.group} rows={machines} />}
        <Group label="Branches" rows={marked(branchRows, current, viewport)} />
        <Group label="Pull requests" rows={pullRequestRows} />
      </div>
    </ViewerPanelScreen>
  );
}
