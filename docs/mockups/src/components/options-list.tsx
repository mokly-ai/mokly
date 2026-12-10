import { DropdownList, useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import { Search } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { newBranchCopy } from "../fixtures/agent-copy";
import { githubAccounts, sample } from "../fixtures/product";
import { DropdownRowPlaceholder } from "../screens/product/placeholder-rows";
import { WaitRegion } from "../screens/product/placeholders";

import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

/** One row, as the registration serializes it. */
interface Option {
  id: string;
  label: string;
  detail?: string;
}

const optionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["id", "label"],
  properties: {
    id: { type: "string" },
    label: { type: "string" },
    detail: { type: "string" },
  },
} as const;

/**
 * The rows the package lists. Titled sections take the place of the flat
 * options, each title its own row ahead of the options it holds, exactly as
 * the package's selector builds them from its `sections`.
 */
function listEntries(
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
  });
  if (sections.length === 0) return options.map(row);
  return sections.flatMap((section, index) => [
    { id: "section-" + index, label: section.title, type: "section" as const },
    ...section.options.map(row),
  ]);
}

/** The connected accounts' repositories, one titled section per account. */
const accountSections = githubAccounts.map((account) => ({
  title: account.name,
  options: account.repositories.map((repository) => ({
    id: repository.name,
    label: repository.name,
    detail: repository.visibility,
  })),
}));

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
function SelectSurface({ children }: { children: ReactNode }) {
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
function WaitingRow({ name }: { name: string }) {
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
function HeaderLine({ text }: { text: string }) {
  return (
    <p className="fo-options-header" role="alert">
      {text}
    </p>
  );
}

export const optionsListInput = componentInput({
  ...componentMetadata(
    "Options list",
    "Public Firna dropdown rows for an open selector; the chosen row is a soft tint, a ring and a check, never a solid fill. Titled sections group the rows, a search field leads a searchable select's list with the text typed in it, and anchored draws the list as the open surface beneath its field. The active row is the chosen one unless another is named. A header line, announced as an alert, stands in the list's header region, and the waiting form draws one placeholder row under the search while a read of the rows runs.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label", "selected", "options"],
    properties: {
      label: { type: "string" },
      selected: { type: "string" },
      options: { type: "array", items: optionSchema },
      sections: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "options"],
          properties: {
            title: { type: "string" },
            options: { type: "array", items: optionSchema },
          },
        },
      },
      /** The search field's placeholder; a list with none draws no field. */
      search: { type: "string" },
      /** The text typed in the search field. */
      query: { type: "string" },
      /** The id of the active row, where it is not the chosen row. */
      active: { type: "string" },
      /** The line in the list's header region, announced as an alert. */
      header: { type: "string" },
      /**
       * The name of the read of the rows that runs, which draws the list's
       * waiting form in place of its rows.
       */
      waiting: { type: "string" },
      anchored: { type: "boolean" },
    },
  },
  props: {
    label: "Repository",
    selected: "cloud",
    options: [
      {
        id: "cloud",
        label: "mokly-ai/mokly-cloud",
        detail: "Private repository",
      },
    ],
  },
  controls: {
    label: { kind: "text" },
    search: { kind: "text" },
    query: { kind: "text" },
    header: { kind: "text" },
    waiting: { kind: "text" },
    anchored: { kind: "boolean" },
  },
  render: ({
    label,
    options,
    selected,
    sections,
    search,
    query,
    active,
    header,
    waiting,
    anchored,
  }) => {
    const list = (
      <DropdownList
        label={label}
        activeId={waiting === undefined ? (active ?? selected) : null}
        highlightVariant="ringFill"
        maxHeight={320}
        onClose={staticNoop}
        onActiveIdChange={staticNoop}
        search={
          search === undefined ? undefined : (
            <InputFrame
              accessibilityLabel={search}
              placeholder={search}
              prefixIcon={Search}
              size="sm"
              value={query ?? ""}
              onChangeText={staticNoop}
            />
          )
        }
        header={header === undefined ? undefined : <HeaderLine text={header} />}
        entries={
          waiting === undefined ? listEntries(options, sections, selected) : []
        }
        testID="firna-options-list"
      />
    );
    const drawn =
      waiting === undefined ? (
        list
      ) : (
        <>
          {list}
          <WaitingRow name={waiting} />
        </>
      );
    return anchored ? <SelectSurface>{drawn}</SelectSurface> : drawn;
  },
  variants: [
    {
      slug: "selected",
      title: "Selected",
      props: {
        label: "Repository",
        selected: "cloud",
        options: [
          {
            id: "cloud",
            label: "mokly-ai/mokly-cloud",
            detail: "Private repository",
          },
        ],
      },
    },
    {
      slug: "empty",
      title: "No matches",
      props: { label: "Repository", selected: "", options: [] },
    },
    {
      slug: "sections",
      title: "Sections",
      props: {
        label: "Repository",
        selected: sample.repository,
        options: [],
        search: "Search options",
        sections: accountSections,
      },
    },
    {
      slug: "waiting",
      title: "Waiting",
      props: {
        label: newBranchCopy.startFrom,
        selected: "",
        options: [],
        search: newBranchCopy.search,
        query: "sydney",
        waiting: newBranchCopy.reading,
      },
    },
    {
      slug: "failed",
      title: "Failed read",
      props: {
        label: newBranchCopy.startFrom,
        selected: "",
        options: [{ id: "retry", label: newBranchCopy.retry }],
        search: newBranchCopy.search,
        header: newBranchCopy.readFailed,
        active: "retry",
      },
    },
  ],
});
