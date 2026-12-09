import { useId } from "react";

import { Action } from "../../components/action";
import { Field } from "../../components/field";

/** The config path field, named once for the form and for its wait. */
const configPathField = {
  label: "Config path",
  name: "config-path",
  type: "text",
} as const;

/**
 * What sits beneath the field when the repository holds more than one
 * configuration: a line that names them, then each other path as a control,
 * one press putting it in the field. The controls wrap as one row of their
 * own, so a wrapped path lines up with the first. The line names the row as a
 * group, so a reader who reaches a path by Tab hears what the paths are.
 */
function AlsoFound({
  paths,
  onPick,
  disabled,
}: {
  paths: readonly string[];
  onPick: (path: string) => void;
  disabled: boolean;
}) {
  const labelId = useId();
  return (
    <>
      <p className="fo-copy fo-selector-note" id={labelId}>
        Also found:
      </p>
      <div className="review-inline" role="group" aria-labelledby={labelId}>
        {paths.map((path) => (
          <Action
            key={path}
            label={path}
            tone="secondary"
            size="sm"
            disabled={disabled}
            onPress={() => onPick(path)}
          />
        ))}
      </div>
    </>
  );
}

/** What the field draws: the reader's value and the offered paths, or its wait. */
type ConfigPathFieldProps =
  | {
      value: string;
      offered: readonly string[];
      onChange: (value: string) => void;
      onPick: (path: string) => void;
      disabled: boolean;
      waiting?: false;
    }
  | { waiting: true };

/**
 * Config path on the repository step. The field holds the first path found in
 * the chosen repository, or the default name when none was found, and it
 * stays editable. With several found, the others are offered beneath it, and
 * the field, the line and the offered paths form one block. While the step
 * reads, the field draws its waiting form; while the project is created, the
 * field and the offered paths are disabled.
 */
export function ConfigPathField(props: ConfigPathFieldProps) {
  if (props.waiting) return <Field {...configPathField} waiting />;
  const { value, offered, onChange, onPick, disabled } = props;
  // The block wraps the field even with nothing offered, so a result that
  // arrives while the reader types adds the line without remounting the
  // field, which would take the reader's focus away.
  return (
    <div className="fo-account-selector">
      <Field
        {...configPathField}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
      {offered.length > 0 && (
        <AlsoFound paths={offered} onPick={onPick} disabled={disabled} />
      )}
    </div>
  );
}
