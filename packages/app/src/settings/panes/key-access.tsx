import { DropdownSelector } from "@firna/ui/dropdown";

import { levelChoices, levelOf, levelWords, scopesOf } from "../../api/scopes";
import type { Area, Level } from "../../api/scopes";
import type { Scope } from "../../api/types";
import { useCompact } from "../../layout/viewport";

import type { KeyKind } from "./key-kinds";

/** The level that the form holds for each area, by the area's read scope. */
export type AccessLevels = Partial<Record<Scope, Level>>;

/** The levels that the given scopes select for this kind of key. */
export function accessLevelsOf(
  kind: KeyKind,
  scopes: readonly Scope[],
): AccessLevels {
  const levels: AccessLevels = {};
  for (const area of kind.areas) levels[area.read] = levelOf(area, scopes);
  return levels;
}

/** The scopes that the chosen levels hold, in the order of the scope list. */
export function chosenScopes(kind: KeyKind, levels: AccessLevels): Scope[] {
  return kind.areas.flatMap((area) =>
    scopesOf(area, levels[area.read] ?? "none"),
  );
}

/**
 * What the key may do, one area at a time: each area's choice holds its level,
 * from no access to reading and changing it, within the scopes that this kind
 * of key may hold. Two columns on a wide surface, one on a phone. While the
 * write runs, each choice keeps what the reader chose and waits read only.
 */
export function AccessFields({
  kind,
  levels,
  onChange,
  readOnly,
}: {
  kind: KeyKind;
  levels: AccessLevels;
  onChange: (area: Area, level: Level) => void;
  readOnly: boolean;
}) {
  const compact = useCompact();
  return (
    <div className="fo-two-columns">
      {kind.areas.map((area) => {
        const choices = levelChoices(area, kind.allowed);
        return (
          <DropdownSelector
            key={area.read}
            label={area.label}
            triggerLabel={area.label}
            value={levels[area.read] ?? "none"}
            options={choices.map((level) => ({
              value: level,
              label: levelWords(area, level),
            }))}
            variant="field"
            size={compact ? "lg" : "md"}
            searchable
            readOnly={readOnly}
            onValueChange={(value) => {
              const level = choices.find((choice) => choice === value);
              if (level !== undefined) onChange(area, level);
            }}
            testID={"key-access-" + area.read.split(":")[0]}
          />
        );
      })}
    </div>
  );
}
