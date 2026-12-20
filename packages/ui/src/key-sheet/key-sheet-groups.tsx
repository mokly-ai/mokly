/**
 * The groups of the key sheet: each group's heading and one row for each
 * command, with the command's label and its keys as caps joined by "or",
 * and the split of the groups into the sheet's two columns.
 */

import { KeyCap, isSingleCharacterKey } from "../key-cap/key-cap.js";
import type { KeyPlatform } from "../key-cap/key-cap.js";

/** One command of the sheet: its label and the key names that run it. */
export interface KeySheetRow {
  /** The command's id, unique in the sheet. */
  id: string;
  label: string;
  /** The command's key names, such as `["Mod+k", "/"]`. */
  keys: readonly string[];
}

/** One group of the sheet, with its heading. */
export interface KeySheetGroup {
  /** The group's id, unique in the sheet. */
  id: string;
  title: string;
  rows: readonly KeySheetRow[];
}

/**
 * One command. A row whose every key is a single-character key carries
 * `data-key-single`, so its label dims with its keys while single-key
 * shortcuts are off.
 */
function Row({ platform, row }: { platform: KeyPlatform; row: KeySheetRow }) {
  return (
    <div
      className="mbk-keys-row mbk-reset"
      data-key-single={row.keys.every(isSingleCharacterKey) ? "" : undefined}
    >
      <dt className="mbk-reset">{row.label}</dt>
      <dd className="mbk-reset">
        {row.keys.map((name, index) => (
          <span className="mbk-keys-chord mbk-reset" key={name}>
            {index > 0 ? (
              <span className="mbk-keys-or mbk-reset">or</span>
            ) : null}
            <KeyCap name={name} platform={platform} />
          </span>
        ))}
      </dd>
    </div>
  );
}

/** One group: its heading over its rows. */
export function Group({
  group,
  idPrefix,
  platform,
}: {
  group: KeySheetGroup;
  /** The prefix of the heading's id, unique in the document. */
  idPrefix: string;
  platform: KeyPlatform;
}) {
  const id = `${idPrefix}-${group.id}`;
  return (
    <section aria-labelledby={id} className="mbk-keys-group mbk-reset">
      <h3 className="mbk-keys-heading mbk-reset" id={id}>
        {group.title}
      </h3>
      <dl className="mbk-keys-list mbk-reset">
        {group.rows.map((row) => (
          <Row key={row.id} platform={platform} row={row} />
        ))}
      </dl>
    </section>
  );
}

/**
 * The sheet's two columns: the first holds the leading groups until it
 * holds at least half of their rows, the second the rest, then the extra
 * groups, such as a host's. Read in order, the columns keep the groups'
 * order, as one column shows them.
 */
export function keyColumns(
  groups: readonly KeySheetGroup[],
  extraGroups: readonly KeySheetGroup[],
): readonly (readonly KeySheetGroup[])[] {
  const rows = (list: readonly KeySheetGroup[]) =>
    list.reduce((sum, group) => sum + group.rows.length, 0);
  const half = rows(groups) / 2;
  let split = 0;
  while (split < groups.length && rows(groups.slice(0, split)) < half)
    split += 1;
  return [groups.slice(0, split), [...groups.slice(split), ...extraGroups]];
}
