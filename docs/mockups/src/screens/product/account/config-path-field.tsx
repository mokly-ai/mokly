import { Input } from "../../../entries/design/input.mockup";
import { Action } from "../action";

/**
 * How many configurations the step found in the chosen repository. With no
 * repository chosen, nothing is found and the field keeps the default name.
 */
export type ConfigPaths = "one" | "several";

/**
 * What sits beneath the field when the repository holds more than one
 * configuration: a line that names them, then each other path as a control,
 * one press putting it in the field. The controls wrap as one row of their
 * own, so a wrapped path lines up with the first. The line names the row as a
 * group, so a reader who reaches a path by Tab hears what the paths are; its
 * id comes from the field's name.
 */
function AlsoFound({
  name,
  paths,
}: {
  name: string;
  paths: readonly string[];
}) {
  const labelId = name + "-also-found";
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
            instance={"config-path-" + path.replace(/[^a-z0-9]+/g, "-")}
            tone="secondary"
            size="sm"
          />
        ))}
      </div>
    </>
  );
}

/**
 * Config path. The field holds the first path found in the chosen repository,
 * and the default name when none was found; it stays editable. With several
 * found, the others are offered beneath it. While the step reads, the field
 * draws its waiting form. While the project is created, the field and the
 * offered paths are disabled; the drawing of that state finds one path, so
 * it offers none.
 */
export function ConfigPathField(
  props:
    | { waiting: true }
    | {
        value: string;
        offered: readonly string[];
        disabled: boolean;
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
    />
  );
  if (props.offered.length === 0) return input;
  return (
    <div className="fo-account-selector">
      {input}
      <AlsoFound name={field.name} paths={props.offered} />
    </div>
  );
}
