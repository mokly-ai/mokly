import { DropdownSelector } from "@firna/ui/dropdown";

import { Field } from "../../components/field";
import { Pending } from "../../components/page-parts";
import { SelectorPlaceholder } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";

import { customConfigPath } from "./config-path";

/** The select's label, which its waiting form shows too. */
const label = "Config path";

/** The name of the read, which the select holds while it runs. */
const findingConfigPaths = "Finding config files";

/** The words of the select's last choice, and the label of its field. */
const customLabel = "Custom path";

/** What the field draws: the select and its custom field, or its wait. */
type ConfigPathFieldProps =
  | {
      found: readonly string[];
      /** A found path or `customConfigPath`; none while the read runs. */
      choice: string | undefined;
      custom: string;
      reading: boolean;
      onChoose: (choice: string) => void;
      onChange: (value: string) => void;
      disabled: boolean;
      /**
       * Why the path that the select or the Custom path field holds cannot
       * open, said on the control that holds it.
       */
      error?: string;
      waiting?: false;
    }
  | { waiting: true };

/**
 * Config path on the repository step: one select over every path found in the
 * chosen repository, in the order of the read, then Custom path. While the
 * read runs, the select draws its waiting form over the read's name. With
 * Custom path chosen, the Custom path field beneath it holds the path to
 * send, also while a read for another repository runs. While the step reads
 * its repositories, the select draws its waiting form; while the project is
 * created, the select is read only and the field is disabled. An `error` says
 * why the path cannot open, on the Custom path field while Custom path is
 * chosen, and else on the select.
 */
export function ConfigPathField(props: ConfigPathFieldProps) {
  const compact = useCompact();
  // Every form keeps the one block, so the wait, the read and the loaded
  // step draw the same parts in the same places.
  if (props.waiting)
    return (
      <div className="fo-account-selector">
        <SelectorPlaceholder label={label} />
      </div>
    );
  const { found, choice, custom, reading, disabled, error } = props;
  const customChosen = choice === customConfigPath;
  const select = reading ? (
    <Pending label={findingConfigPaths}>
      {(held) => <SelectorPlaceholder label={label} hold={held} />}
    </Pending>
  ) : (
    <DropdownSelector
      label={label}
      // The trigger carries the chosen path, so its composed name would
      // change with the value; naming it once keeps the control the same.
      triggerLabel={label}
      value={choice ?? ""}
      options={[
        ...found.map((path) => ({ value: path, label: path })),
        { value: customConfigPath, label: customLabel },
      ]}
      variant="field"
      size={compact ? "lg" : "md"}
      searchable
      readOnly={disabled}
      error={customChosen ? undefined : error}
      onValueChange={props.onChoose}
      testID="config-path-select"
    />
  );
  // The block wraps the select even without the field, so choosing Custom
  // path adds the field without remounting the select, which would take the
  // reader's focus away.
  return (
    <div className="fo-account-selector">
      {select}
      {customChosen && (
        <Field
          label={customLabel}
          name="config-path"
          type="text"
          value={custom}
          onChange={props.onChange}
          disabled={disabled}
          error={error}
        />
      )}
    </div>
  );
}
