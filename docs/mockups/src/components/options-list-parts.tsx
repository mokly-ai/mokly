import { dropdownRowDomId, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import { Search } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { DropdownRowPlaceholder } from "../screens/product/placeholder-rows";
import { WaitRegion } from "../screens/product/placeholders";

import { staticNoop } from "./static-controls";

/**
 * The parts of the registered options list of `options-list.tsx`: its rows,
 * its search, its surface, its waiting row and its header line.
 */

/** One row, as the registration serializes it. */
export interface Option {
  id: string;
  label: string;
  detail?: string;
  disabled?: boolean;
}

/**
 * The rows the package lists. Titled sections take the place of the flat
 * options, each title its own row ahead of the options it holds, exactly as
 * the package's selector builds them from its `sections`.
 */
export function listEntries(
  options: readonly Option[],
  sections: readonly { title: string; options: readonly Option[] }[] = [],
  selected: string,
): DropdownListEntry[] {
  const row = (option: Option): DropdownListEntry => ({
    id: option.id,
    label: option.label,
    secondary: option.detail,
    type: "item",
    selected: option.id === selected,
    onPress: staticNoop,
    ...(option.disabled === true ? { disabled: true } : {}),
  });
  if (sections.length === 0) return options.map(row);
  return sections.flatMap((section, index) => [
    { id: "section-" + index, label: section.title, type: "section" as const },
    ...section.options.map(row),
  ]);
}

/**
 * The stable id of a list, from its name, so the search can name the list
 * and its active row in static markup, which renders outside React's ids.
 */
export function listIdOf(label: string): string {
  return (
    "mkc-options-" +
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

/**
 * The attributes that make a search the combobox of its open list: the list
 * that it controls, and its active row, which Enter in the search chooses,
 * so assistive technology hears the row that the ring shows. React Native
 * Web's types omit these literal attributes, which it forwards to the field.
 */
function comboboxAttributes(listId: string, activeId: string | null): object {
  const active =
    activeId === null ? undefined : dropdownRowDomId(listId, activeId);
  return {
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-expanded": true,
    "aria-controls": listId,
    ...(active === undefined ? {} : { "aria-activedescendant": active }),
  };
}

/**
 * The search field that leads a searchable list, with the text typed in it
 * and its relation to the list and the list's active row.
 */
export function SearchField({
  placeholder,
  query,
  listId,
  activeId,
}: {
  placeholder: string;
  query: string;
  listId: string;
  activeId: string | null;
}) {
  return (
    <InputFrame
      accessibilityLabel={placeholder}
      placeholder={placeholder}
      prefixIcon={Search}
      size="sm"
      value={query}
      onChangeText={staticNoop}
      {...comboboxAttributes(listId, activeId)}
    />
  );
}

/**
 * Where the live portal places a select's surface: beneath the field by the
 * package's 6px gutter and no narrower than it, which on the account panel is
 * the field's own width.
 */
const surfacePlacement: ViewStyle = {
  top: "100%",
  left: 0,
  right: 0,
  marginTop: 6,
};

/**
 * The open surface of a select: the package's own dropdown chrome, anchored
 * beneath the field. The live portal measures the field and draws from an
 * effect, so static markup composes the same chrome around the same list.
 */
export function SelectSurface({ children }: { children: ReactNode }) {
  const chrome = useDropdownSurfaceStyles();
  return <View style={[chrome.surface, surfacePlacement]}>{children}</View>;
}

/**
 * The list's waiting form while a read of its rows runs, such as a search's:
 * one placeholder row in the row's own frame under the search, inside a
 * waiting region that holds that row alone, so the search stays a live
 * field. The region names the read for screen readers only, because the
 * list has no text place for it.
 */
export function WaitingRow({ name }: { name: string }) {
  return (
    <WaitRegion label={name} labelMode="screen-reader-only">
      <DropdownRowPlaceholder />
    </WaitRegion>
  );
}

/**
 * The line in the list's header region, such as the cause of a failed read
 * above the row that retries it, announced as an alert because a reader on
 * the search hears only the active row.
 */
export function HeaderLine({ text }: { text: string }) {
  return (
    <p className="fo-options-header" role="alert">
      {text}
    </p>
  );
}
