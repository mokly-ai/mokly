import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useSharedUiTheme } from "@firna/ui/theme";
import { Text, View } from "react-native";

import { AgentIcon } from "./agent-icons";
import type { AgentGlyphName } from "./agent-icons";

/**
 * The end of a menu row: muted words, such as a favourite's effort, and a
 * glyph, such as a submenu's arrow or the glyph of a pick that opens a new
 * session, as the catalogue's `agent-model-rows.tsx` draws it. The row
 * gives its ink: muted at rest, and the row's own ink on the solid fill of
 * the keyboard's row, where muted words would not read. Firna's `rightText`
 * takes words alone, so the end goes in the row's trailing slot.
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
      {glyph !== undefined && <AgentIcon name={glyph} size={14} color={ink} />}
    </View>
  );
}

/** A row of Firna's list that a press picks or opens. */
export type MenuItem = Extract<DropdownListEntry, { type: "item" | "footer" }>;

/**
 * The trailing slot of a row that ends with muted words, a glyph or both,
 * or nothing for a row with neither.
 */
export function rowEnd(
  words: string | undefined,
  glyph: AgentGlyphName | undefined,
): Pick<MenuItem, "right"> {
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
