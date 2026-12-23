import {
  catalogueNavigation,
  type CatalogueNavigationProps,
} from "../library/chrome/catalogue-navigation.js";
import { optional, useDesignInstance } from "../library/composition.js";

import { useDesignNavigation } from "./design_navigation.js";
import { CHANGED_COUNT } from "./nav_data.js";
import { tagPickerTarget } from "./navigation_states.js";
import { designTagRecords } from "./tag_filter.js";

export type NavNode = CatalogueNavigationProps["rows"][number];
export type ChangesStatus = NonNullable<
  CatalogueNavigationProps["changesStatus"]
>;

/** The open search of a depicted catalogue; without it, the search is closed. */
export interface CatalogueSearch {
  /** The query in the search field, such as `tag:forms`; empty by default. */
  value?: string | undefined;
  /** The tag that the query enters, whose chip the picker marks. */
  activeTag?: string | undefined;
  /** The tag picker open under the search field. */
  pickerOpen?: boolean | undefined;
}

interface NavTreeProps {
  changes?: boolean | undefined;
  activeKey?: string | undefined;
  changedCount?: number | undefined;
  changedOnly?: boolean | undefined;
  changesStatus?: ChangesStatus | undefined;
  nodes: readonly NavNode[];
  search?: CatalogueSearch | undefined;
}

export function NavTree({
  activeKey,
  changes = true,
  changedCount,
  changedOnly,
  changesStatus,
  nodes,
  search,
}: NavTreeProps) {
  const navigation = useDesignNavigation();
  return (
    <catalogueNavigation.Component
      moklyInstance={useDesignInstance("navigation")}
      rows={nodes}
      changedCount={changedCount ?? CHANGED_COUNT}
      showChanges={changes}
      changedOnly={changedOnly ?? false}
      presentation="responsive"
      search={{
        open: search !== undefined,
        pickerOpen: search?.pickerOpen ?? false,
        tags: designTagRecords(navigation.tags),
        ...optional("query", search?.value),
        ...optional("activeTag", search?.activeTag),
        ...optional("pickerDestination", tagPickerTarget(navigation.tags)),
        ...optional("toggleDestination", navigation.search),
      }}
      {...optional("changesStatus", changesStatus)}
      {...optional("activeKey", activeKey)}
      {...optional("allDestination", navigation.all)}
      {...optional("changesDestination", navigation.changes)}
    />
  );
}
