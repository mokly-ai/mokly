import type { OperatorWorkspaceDetail } from "../api/types";
import type { RecordColumn } from "../components/controls";
import { Section } from "../components/page-parts";

import {
  buildResults,
  instantMoment,
  publicationStates,
  referenceName,
  shortCommit,
} from "./format";
import { NoneYet, OperatorTable } from "./parts";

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
 * first. A workspace with neither says so once each. Without a workspace,
 * each table draws its one waiting row.
 */
export function WorkspaceActivity({
  workspace,
}: {
  workspace: OperatorWorkspaceDetail | undefined;
}) {
  const waiting = workspace === undefined;
  return (
    <>
      <Section title="Recent builds">
        {workspace?.builds.length === 0 ? (
          <NoneYet>No builds yet.</NoneYet>
        ) : (
          <OperatorTable
            label="Recent builds"
            columns={columns("Result")}
            rows={(workspace?.builds ?? []).map((build) => ({
              id: build.id,
              cells: {
                reference: referenceName(build),
                commit: shortCommit(build.headSha),
                result: buildResults[build.state],
                time: instantMoment(build.createdAt),
              },
            }))}
            waiting={waiting}
          />
        )}
      </Section>
      <Section title="Recent publications">
        {workspace?.publications.length === 0 ? (
          <NoneYet>No publications yet.</NoneYet>
        ) : (
          <OperatorTable
            label="Recent publications"
            columns={columns("State")}
            rows={(workspace?.publications ?? []).map((publication) => ({
              id: publication.id,
              cells: {
                reference: referenceName(publication),
                commit: shortCommit(publication.headSha),
                result: publicationStates[publication.state],
                time: instantMoment(publication.createdAt),
              },
            }))}
            waiting={waiting}
          />
        )}
      </Section>
    </>
  );
}
