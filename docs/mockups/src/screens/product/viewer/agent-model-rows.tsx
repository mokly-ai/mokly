import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useSharedUiTheme } from "@firna/ui/theme";
import { Text, View } from "react-native";

import { staticNoop } from "../../../components/static-controls";
import type { LoginAgent } from "../../../fixtures/agent-logins";
import {
  agentOf,
  choiceName,
  effortLabels,
  listedModel,
  modelAgents,
  modelLabel,
  modelList,
  modelMenuCopy,
  sameChoice,
} from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { AgentGlyph } from "../agent-icons";
import type { AgentGlyphName } from "../agent-icons";

/**
 * The rows of the composer's model menu, as Conductive's `favouritesMenu`
 * gives them, in Firna's list: the favourites, a line, All models, a line,
 * then Effort, and the rows of the two submenus and of Add a favourite.
 */

const copy = modelMenuCopy;

export const divider = (id: string): DropdownListEntry => ({
  id,
  label: "",
  type: "divider",
});

/**
 * The end of a row: muted words, such as a favourite's effort, and a glyph,
 * such as a submenu's arrow or the glyph of a pick that opens a new session.
 * The row gives its ink: muted at rest, and the row's own ink on the solid
 * fill of the keyboard's row, where muted words would not read.
 */
function RowEnd({
  words,
  glyph,
  color,
}: {
  words?: string;
  glyph?: AgentGlyphName;
  color: string;
}) {
  const theme = useSharedUiTheme();
  const ink = color === theme.colors.onSolid ? color : theme.colors.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {words !== undefined && (
        <Text
          style={{
            color: ink,
            fontFamily: theme.fonts.sans,
            fontSize: 13,
            fontWeight: "600",
            lineHeight: 18,
          }}
        >
          {words}
        </Text>
      )}
      {glyph !== undefined && <AgentGlyph name={glyph} size={14} color={ink} />}
    </View>
  );
}

/** One row of Firna's list that a press picks or opens. */
type ItemEntry = Extract<DropdownListEntry, { type: "item" | "footer" }>;

/**
 * The end of a row in Firna's trailing slot, which gives the row's ink, or
 * nothing for a row with no end.
 */
function end(words?: string, glyph?: AgentGlyphName): Partial<ItemEntry> {
  if (words === undefined && glyph === undefined) return {};
  return {
    right: ({ color }: { color: string }) => (
      <RowEnd
        color={color}
        {...(words === undefined ? {} : { words })}
        {...(glyph === undefined ? {} : { glyph })}
      />
    ),
  };
}

/** A row that picks or opens something, with its end. */
function row(
  id: string,
  label: string,
  ending: Partial<ItemEntry>,
  more: Partial<ItemEntry> = {},
): ItemEntry {
  return {
    ...ending,
    ...more,
    id,
    label,
    type: "item",
    onPress: staticNoop,
  };
}

/**
 * Whether a pick of a model of `agent` opens a new session with the draft:
 * in a session with messages, whose agent is `sessionAgent`, a model of the
 * other agent does. A draft keeps any model.
 */
function opensSession(agent: LoginAgent, sessionAgent?: LoginAgent): boolean {
  return sessionAgent !== undefined && agent !== sessionAgent;
}

/** The glyph and the heard words of a pick that opens a new session. */
function sessionMark(opens: boolean, name: string) {
  return opens
    ? {
        glyph: "newSession" as const,
        heard: name + ", " + copy.newSession,
      }
    : { glyph: undefined, heard: name };
}

/**
 * The models in one group for each agent, under the agent's name, each the
 * row that `item` gives.
 */
function modelGroups(
  item: (model: (typeof modelList)[number]) => DropdownListEntry,
): DropdownListEntry[] {
  return modelAgents.flatMap((agent): DropdownListEntry[] => [
    { id: "agent:" + agent, label: agent, type: "section" },
    ...modelList.filter((model) => model.agent === agent).map(item),
  ]);
}

/** What the menu shows besides the current choice. */
export interface MenuRows {
  /** The member's favourites, in the order of the menu. */
  favourites: readonly ModelChoice[];
  /** The agent of a session with messages; a draft has none. */
  sessionAgent?: LoginAgent;
}

/**
 * The menu: each favourite, its model then its effort in muted ink, marked
 * only when it is the current choice exactly; a line and All models; a line
 * and Effort with the current effort in muted ink. With no favourite, the
 * menu starts with All models.
 */
export function menuEntries(
  choice: ModelChoice,
  rows: MenuRows,
): DropdownListEntry[] {
  const favourites: DropdownListEntry[] = rows.favourites.map(
    (favourite, index) => {
      const mark = sessionMark(
        opensSession(agentOf(favourite), rows.sessionAgent),
        choiceName(favourite),
      );
      return row(
        "favourite:" + index,
        modelLabel(favourite),
        end(effortLabels[favourite.effort], mark.glyph),
        {
          selected: sameChoice(favourite, choice),
          accessibilityLabel: mark.heard,
        },
      );
    },
  );
  return [
    ...favourites,
    ...(favourites.length > 0 ? [divider("favourites-end")] : []),
    row("all-models", copy.allModels, end(undefined, "disclosure")),
    divider("all-models-end"),
    row("effort", copy.effort, end(effortLabels[choice.effort], "disclosure"), {
      accessibilityLabel: copy.effort + ", " + effortLabels[choice.effort],
    }),
  ];
}

/**
 * The submenu of All models: every model in one group for each agent, the
 * current model marked. A model of the other agent in a session with
 * messages ends with the glyph of a new session.
 */
export function allModelsEntries(
  choice: ModelChoice,
  sessionAgent?: LoginAgent,
): DropdownListEntry[] {
  return modelGroups((model) => {
    const mark = sessionMark(
      opensSession(model.agent, sessionAgent),
      model.label,
    );
    return row("model:" + model.id, model.label, end(undefined, mark.glyph), {
      selected: model.id === choice.model,
      accessibilityLabel: mark.heard,
    });
  });
}

/** The submenu of Effort: the efforts of the current model, one marked. */
export function effortEntries(choice: ModelChoice): DropdownListEntry[] {
  return listedModel(choice.model).efforts.map((effort) =>
    row("effort:" + effort, effortLabels[effort], end(), {
      selected: effort === choice.effort,
    }),
  );
}

/** Back, at the top of a submenu that takes the menu's place on a phone. */
export function backEntry(): DropdownListEntry {
  return {
    id: "back",
    label: copy.back,
    type: "item",
    leading: ({ color }: { color: string }) => (
      <AgentGlyph name="back" size={14} color={color} />
    ),
    onPress: staticNoop,
  };
}

/**
 * The list of Add a favourite: every model in the groups of All models, with
 * no current choice to mark and no efforts.
 */
export function addFavouriteEntries(): DropdownListEntry[] {
  return modelGroups((model) => row("add:" + model.id, model.label, end()));
}
