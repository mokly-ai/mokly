import { useId } from "react";

import { Action } from "../../components/action";
import { Field } from "../../components/field";

/** The config path field, named once for the form and for its wait. */
const configPathField = {
  label: "Config path",
  name: "config-path",
  type: "text",
} as const;

/** The name of the read, which describes the field while it runs. */
const findingConfigPaths = "Finding config files";

/**
 * What sits beneath the field when the repository holds more than one
 * configuration: a line that names them, then every path found as a control,
 * in the order of the read. The path the field holds is pressed, and a press
 * on another puts it in the field and moves the pressed state to it. Each
 * control is keyed by its path, so the row keeps its elements and the pressed
 * control keeps focus. The controls wrap as one row of their own, so a
 * wrapped path lines up with the first. The line names the row as a group, so
 * a reader who reaches a path by Tab hears what the paths are.
 */
function Found({
  paths,
  selected,
  onPick,
  disabled,
}: {
  paths: readonly string[];
  selected: string | undefined;
  onPick: (path: string) => void;
  disabled: boolean;
}) {
  const labelId = useId();
  return (
    <>
      <p className="fo-copy fo-selector-note" id={labelId}>
        Found:
      </p>
      <div className="review-inline" role="group" aria-labelledby={labelId}>
        {paths.map((path) => (
          <Action
            key={path}
            label={path}
            tone="secondary"
            size="sm"
            pressed={path === selected}
            disabled={disabled}
            onPress={() => onPick(path)}
          />
        ))}
      </div>
    </>
  );
}

/** What the field draws: the reader's value and the found paths, or its wait. */
type ConfigPathFieldProps =
  | {
      value: string;
      found: readonly string[];
      selected: string | undefined;
      reading: boolean;
      onChange: (value: string) => void;
      onFocus: (shown: string) => void;
      onBlur: () => void;
      onPick: (path: string) => void;
      disabled: boolean;
      /** Why the path that the field holds cannot open, said on the field. */
      error?: string;
      waiting?: false;
    }
  | { waiting: true };

/**
 * Config path on the repository step. While the chosen repository's
 * configurations are read, the field holds the default name and stays
 * editable, with the package's spinner at its end. Then it holds the first
 * path found, or the default name when none was found. With several found,
 * all of them are offered beneath it, and the field, the line and the row form
 * one block. While the step reads its repositories, the field draws its
 * waiting form; while the project is created, the field and the found paths
 * are disabled. An `error` says on the field why its path cannot open.
 */
export function ConfigPathField(props: ConfigPathFieldProps) {
  if (props.waiting) return <Field {...configPathField} waiting />;
  const { value, found, selected, reading, disabled } = props;
  // The block wraps the field even with nothing found, so a result that
  // arrives while the reader types adds the row without remounting the
  // field, which would take the reader's focus away.
  return (
    <div className="fo-account-selector">
      <Field
        {...configPathField}
        value={value}
        onChange={props.onChange}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        disabled={disabled}
        reading={reading ? findingConfigPaths : undefined}
        error={props.error}
      />
      {found.length > 0 && (
        <Found
          paths={found}
          selected={selected}
          onPick={props.onPick}
          disabled={disabled}
        />
      )}
    </div>
  );
}
