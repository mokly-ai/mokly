/**
 * The parts of the comparison evidence that a workspace and a whole-document
 * page share: the heading with the branch point, and each changed file as a
 * card with its outcomes, then the stylesheets that were examined and
 * excluded, each as a static card.
 */

import { EvidenceList } from "./evidence-list.js";
import { FileCard, StaticFileCard } from "./file-card.js";

/** One outcome sentence under a changed file, with the selectors it names. */
export interface EvidenceOutcome {
  lead: string;
  selectors: readonly string[];
}

/** A changed file, named once, with every outcome that its evidence supports. */
export interface EvidenceStylesheet {
  path: string;
  outcomes: readonly EvidenceOutcome[];
}

/** The changed files and the sentence that leads them. */
export interface EvidenceFiles {
  lead: string;
  stylesheets: readonly EvidenceStylesheet[];
}

/** The stylesheets that were examined and excluded, and the sentence that says so. */
export interface EvidenceExclusions {
  paths: readonly string[];
  sentence: string;
}

/**
 * The heading of every comparison in Details, then its branch point when the
 * name is known. An empty or blank name leaves only the heading.
 */
export function ComparisonHeading({ base }: { base: string }) {
  return (
    <>
      <h3 className="mbk-reset">Comparison details</h3>
      {base.trim() ? (
        <p className="mbk-reset">Compared with the branch point on {base}.</p>
      ) : null}
    </>
  );
}

/**
 * Each changed file once, as a card in its own item that holds its outcome
 * sentences and selector lists, so that no list mixes two stylesheets. When
 * one listed stylesheet has outcomes, its card starts open; when several
 * have, every card starts closed. A file without outcomes is a static card.
 */
function FileList({ lead, stylesheets }: EvidenceFiles) {
  const open =
    stylesheets.filter((stylesheet) => stylesheet.outcomes.length).length === 1;
  return (
    <>
      <p className="mbk-reset">{lead}</p>
      <EvidenceList kind="files">
        {stylesheets.map(({ outcomes, path }) => (
          <li className="mbk-reset" key={path}>
            {outcomes.length ? (
              <FileCard open={open} outcomes={outcomes} path={path} />
            ) : (
              <StaticFileCard path={path} />
            )}
          </li>
        ))}
      </EvidenceList>
    </>
  );
}

/** The changed files, then the stylesheets that were examined and excluded. */
export function StylesheetDetails({
  excluded,
  files,
}: {
  excluded: EvidenceExclusions | undefined;
  files: EvidenceFiles | undefined;
}) {
  return (
    <>
      {files?.stylesheets.length ? (
        <FileList lead={files.lead} stylesheets={files.stylesheets} />
      ) : null}
      {excluded?.paths.length ? (
        <>
          <p className="mbk-reset">{excluded.sentence}</p>
          <p className="mbk-reset">Examined and excluded:</p>
          <EvidenceList kind="excluded">
            {excluded.paths.map((path) => (
              <li className="mbk-reset" key={path}>
                <StaticFileCard path={path} />
              </li>
            ))}
          </EvidenceList>
        </>
      ) : null}
    </>
  );
}
