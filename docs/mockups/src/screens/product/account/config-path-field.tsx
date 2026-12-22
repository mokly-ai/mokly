import { Input } from "../../../entries/forms/input.mockup";
import { Selector } from "../../../entries/forms/selector.mockup";
import { Pending } from "../page-parts";

/**
 * What the step knows of the chosen repository's configurations: its read
 * still running, one found, several found with the first chosen, several
 * found after the reader picked another, several found after the reader chose
 * Custom path, or none found. With no repository chosen, nothing is found.
 */
export type ConfigPaths =
  "reading" | "one" | "several" | "picked" | "custom" | "none";

/** The name of the read, which the select holds while it runs. */
export const findingConfigPaths = "Finding config files";

/**
 * The value of the select's last choice. Every found path ends in `.json`,
 * so no found path can take this value.
 */
export const customConfigPath = "custom";

/** The words of the last choice, and the label of the field it opens. */
const customLabel = "Custom path";

/**
 * Config path: one select over every path found in the chosen repository, in
 * the order of the read, then Custom path. While the read runs, the select
 * holds the read's name. Then it holds the first path found, or Custom path
 * when none was found. With Custom path chosen, a field beneath it holds the
 * path to send: the path the select held, or `mokly.config.json` when nothing
 * was found. While the step reads its repositories, the select draws its
 * waiting form. While the project is created, the select is read only and the
 * field is disabled. An `error` says on the Custom path field why its path
 * cannot open.
 */
export function ConfigPathField(
  props:
    | { waiting: true }
    | {
        found: readonly string[];
        /** A found path or `customConfigPath`; none while the read runs. */
        choice: string | undefined;
        custom: string;
        disabled: boolean;
        error?: string;
      },
) {
  // Every form keeps the one block, so the wait, the read and the loaded
  // step draw the same parts in the same places.
  if ("waiting" in props)
    return (
      <div className="fo-account-selector">
        <Selector
          moklyInstance="choose-repository-config"
          label="Config path"
          waiting
          options={[]}
        />
      </div>
    );
  const { found, choice, custom, disabled } = props;
  const select =
    choice === undefined ? (
      <Pending label={findingConfigPaths}>
        {(name) => (
          <Selector
            moklyInstance="choose-repository-config"
            label="Config path"
            waiting
            options={[]}
            hold={name}
          />
        )}
      </Pending>
    ) : (
      <Selector
        moklyInstance="choose-repository-config"
        label="Config path"
        value={choice}
        disabled={disabled}
        options={[
          ...found.map((path) => ({ value: path, label: path })),
          { value: customConfigPath, label: customLabel },
        ]}
      />
    );
  return (
    <div className="fo-account-selector">
      {select}
      {choice === customConfigPath && (
        <Input
          moklyInstance="choose-repository-config-custom"
          label={customLabel}
          name="config-path"
          type="text"
          value={custom}
          disabled={disabled}
          // A registered wrapper refuses an `undefined` prop.
          {...(props.error === undefined ? {} : { error: props.error })}
        />
      )}
    </div>
  );
}
