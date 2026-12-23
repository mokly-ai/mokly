/**
 * The rows of the props that no control edits, in the columns of the fields:
 * each name, and its value in code. The slots that an instance fills are such
 * a row too, with one line for each slot.
 */

/** One prop to read: its name, and its value or each of its values as text. */
export interface ReadOnlyRow {
  name: string;
  value: string | readonly string[];
}

export function ReadOnlyRows({
  label,
  rows,
}: {
  /** The name of the list, such as "Read-only props". */
  label: string;
  rows: readonly ReadOnlyRow[];
}) {
  if (rows.length === 0) return null;
  return (
    <dl aria-label={label} className="mbk-control-rows mbk-reset">
      {rows.map(({ name, value }) => (
        <div className="mbk-control-field mbk-reset" key={name}>
          <dt className="mbk-control-label mbk-reset">{name}</dt>
          <dd className="mbk-control-value mbk-reset">
            {(typeof value === "string" ? [value] : value).map((line) => (
              <code className="mbk-control-read mbk-reset" key={line}>
                {line}
              </code>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
