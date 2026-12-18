import { Input } from "../../../entries/design/input.mockup";
import { Action } from "../action";

/**
 * What the step knows of the chosen repository's configurations: its read
 * still running, one found, several found with the first in the field, or
 * several found after the reader picked another. With no repository chosen,
 * nothing is found and the field keeps the default name.
 */
export type ConfigPaths = "reading" | "one" | "several" | "picked";

/** The name of the read, which describes the field while it runs. */
export const findingConfigPaths = "Finding config files";

/**
 * What sits beneath the field when the repository holds more than one
 * configuration: a line that names them, then every path found as a control,
 * in the order of the read. The path the field holds is pressed, and a press
 * on another puts it in the field and moves the pressed state to it, so the
 * row keeps its shape and the pressed control keeps focus. The controls wrap
 * as one row of their own, so a wrapped path lines up with the first. The
 * line names the row as a group; its id comes from the field's name.
 */
function Found({
  name,
  paths,
  value,
  disabled,
}: {
  name: string;
  paths: readonly string[];
  value: string;
  disabled: boolean;
}) {
  const labelId = name + "-found";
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
            instance={"config-path-" + path.replace(/[^a-z0-9]+/g, "-")}
            tone="secondary"
            size="sm"
            pressed={path === value}
            disabled={disabled}
          />
        ))}
      </div>
    </>
  );
}

/**
 * Config path. While the chosen repository's configurations are read, the
 * field holds the default name and stays editable, with the package's
 * spinner at its end. Then it holds the first path found, or the default name
 * when none was found. With several found, all of them are offered beneath
 * it. While the step reads its repositories, the field draws its waiting
 * form. While the project is created, the field and the offered paths are
 * disabled. An `error` says on the field why its path cannot open, and the
 * paths found are then offered also when there is one.
 */
export function ConfigPathField(
  props:
    | { waiting: true }
    | {
        value: string;
        found: readonly string[];
        reading: boolean;
        disabled: boolean;
        error?: string;
      },
) {
  const field = {
    label: "Config path",
    name: "config-path",
    type: "text",
  } as const;
  if ("waiting" in props)
    return (
      <Input moklyInstance="choose-repository-config" {...field} waiting />
    );
  const input = (
    <Input
      moklyInstance="choose-repository-config"
      {...field}
      value={props.value}
      disabled={props.disabled}
      // A registered wrapper refuses an `undefined` prop, so a field whose
      // read has answered leaves the spinner out.
      {...(props.reading ? { reading: findingConfigPaths } : {})}
      {...(props.error === undefined ? {} : { error: props.error })}
    />
  );
  const offered = props.error === undefined ? 2 : 1;
  if (props.found.length < offered) return input;
  return (
    <div className="fo-account-selector">
      {input}
      <Found
        name={field.name}
        paths={props.found}
        value={props.value}
        disabled={props.disabled}
      />
    </div>
  );
}
