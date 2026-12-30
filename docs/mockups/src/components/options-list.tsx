import { DropdownList } from "@firna/ui/dropdown";

import { githubAccounts, sample } from "../fixtures/product";
import { threadCopy } from "../fixtures/threads";

import { componentInput, componentMetadata } from "./metadata";
import {
  HeaderLine,
  listEntries,
  listIdOf,
  SearchField,
  SelectSurface,
  WaitingRow,
} from "./options-list-parts";
import { staticNoop } from "./static-controls";

const optionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["id", "label"],
  properties: {
    id: { type: "string" },
    label: { type: "string" },
    detail: { type: "string" },
    /** The row stays in the list and refuses the press. */
    disabled: { type: "boolean" },
  },
} as const;

/** The connected accounts' repositories, one titled section per account. */
const accountSections = githubAccounts.map((account) => ({
  title: account.name,
  options: account.repositories.map((repository) => ({
    id: repository.name,
    label: repository.name,
    detail: repository.visibility,
  })),
}));

export const optionsListInput = componentInput({
  ...componentMetadata(
    "Options list",
    "Public Firna dropdown rows for an open selector; the chosen row is a soft tint, a ring and a check, never a solid fill. Titled sections group the rows, a search field leads a searchable select's list with the text typed in it, and anchored draws the list as the open surface beneath its field. The active row is the chosen one unless another is named; the search is the list's combobox, which names the list and its active row, so assistive technology hears the row that the ring shows. A header line, announced as an alert, stands in the list's header region, and the waiting form draws one placeholder row under the search while a read of the rows runs.",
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
    // One active value draws the ring on its row and names that row as the
    // search's active option.
    const activeId = waiting === undefined ? (active ?? selected) : null;
    const listId = listIdOf(label);
    const list = (
      <DropdownList
        label={label}
        listId={listId}
        activeId={activeId}
        highlightVariant="ringFill"
        maxHeight={320}
        onClose={staticNoop}
        onActiveIdChange={staticNoop}
        search={
          search === undefined ? undefined : (
            <SearchField
              placeholder={search}
              query={query ?? ""}
              listId={listId}
              activeId={activeId}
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
        label: threadCopy.box.startFrom,
        selected: "",
        options: [],
        search: threadCopy.searchBranches,
        query: "sydney",
        waiting: threadCopy.readingBranches,
      },
    },
    {
      slug: "failed",
      title: "Failed read",
      props: {
        label: threadCopy.box.startFrom,
        selected: "",
        options: [{ id: "retry", label: threadCopy.retry }],
        search: threadCopy.searchBranches,
        header: threadCopy.branchesFailed,
        active: "retry",
      },
    },
  ],
});
