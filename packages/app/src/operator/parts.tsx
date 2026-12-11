import type { ReactNode } from "react";

import { Action } from "../components/action";
import { ContentList } from "../components/controls";
import type { ContentRow } from "../components/controls";
import { Field } from "../components/field";
import { ControlPlaceholder } from "../components/placeholders";

/**
 * The parts the operator screens compose from the shared Folio parts, as the
 * catalogue's `screens/product/operator/parts.tsx` draws them: the search
 * field over a list, the list's page control, the phone's list of the
 * section's parts and the line a list says when it has no record. The
 * tables, tiles, charts and cards are the shared parts under
 * `components/dashboard` and `components/charts`.
 */

/** One row of the phone's list of the section's parts. */
export type RecordRow = ContentRow;

/**
 * A list's search field, with its leading search glyph, on the Form
 * composition's column. While the list's first read runs, it draws its
 * waiting form, as every control in a wait does.
 */
export function SearchField({
  label,
  name,
  value,
  onChange,
  waiting = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  waiting?: boolean;
}) {
  return (
    <div className="fo-form">
      {waiting ? (
        <Field label={label} name={name} type="identifier" waiting />
      ) : (
        <Field
          label={label}
          name={name}
          type="identifier"
          icon="search"
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}

/**
 * The list's next page, in Folio's inline control row. The last page draws
 * none. While the list is read, whether there is a next page waits too.
 */
export function NextPage({
  onPress,
  waiting = false,
}: {
  /** The next page, or nothing on the last page. */
  onPress: (() => void) | undefined;
  waiting?: boolean;
}) {
  if (waiting) return <ControlPlaceholder size="sm" width={92} />;
  if (onPress === undefined) return null;
  return (
    <div className="review-inline">
      <Action label="Next page" size="sm" onPress={onPress} />
    </div>
  );
}

/** Rows in a panel, such as the phone's list of the section's parts. */
export function RecordList({
  label,
  rows,
}: {
  label: string;
  rows: readonly RecordRow[];
}) {
  return (
    <div className="fo-panel">
      <ContentList label={label} rows={rows} />
    </div>
  );
}

/** What a list says when it has nothing in it. */
export function NoneYet({ children }: { children: ReactNode }) {
  return <p className="fo-copy">{children}</p>;
}
