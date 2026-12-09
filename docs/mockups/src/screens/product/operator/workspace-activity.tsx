import { operatorWorkspace } from "../../../fixtures/operator-workspace";
import type { ScreenState } from "../../../fixtures/product-states";
import { Section } from "../page-parts";

import type { RecordColumn } from "./parts";
import { NoneYet, RecordTable } from "./parts";

/**
 * The columns of both activity tables: the branch or pull request, the
 * commit, how it ended and when. A build or a publication is a record here;
 * its output and its screens stay with the customer.
 */
function columns(result: string): readonly RecordColumn[] {
  return [
    { key: "reference", label: "Reference", flex: 2 },
    { key: "commit", label: "Commit", flex: 1, mono: true },
    { key: "result", label: result, flex: 1 },
    { key: "time", label: "Time", flex: 1, muted: true },
  ];
}

/**
 * A workspace's newest builds and publications across its projects, newest
 * first. A workspace with no project has neither, and says so once each.
 */
export function WorkspaceActivity({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const fresh = state === "empty";
  return (
    <>
      <Section title="Recent builds">
        {fresh ? (
          <NoneYet>No builds yet.</NoneYet>
        ) : (
          <RecordTable
            label="Recent builds"
            instance="operator-workspace-builds"
            columns={columns("Result")}
            rows={operatorWorkspace.builds}
            waiting={waiting}
          />
        )}
      </Section>
      <Section title="Recent publications">
        {fresh ? (
          <NoneYet>No publications yet.</NoneYet>
        ) : (
          <RecordTable
            label="Recent publications"
            instance="operator-workspace-publications"
            columns={columns("State")}
            rows={operatorWorkspace.publications}
            waiting={waiting}
          />
        )}
      </Section>
    </>
  );
}
