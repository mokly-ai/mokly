/**
 * The shell's top bar. This container reads the store and the identifier
 * scope, and `@mokly/ui/top-bar` renders the bar, its compact search, and its
 * focus return. The tag picker sits in the search field, and the end control
 * is the standalone Appearance control. An embedded root has no end control
 * because the canvas shows both preview schemes at once. A view that shows
 * one scheme keeps its own preview scheme control in the entry's head, such
 * as a document's Dark preview control. An embedded root passes the
 * containers of its host's top-bar slots, which the bar places in its
 * columns. The shell's Search command moves focus through the bar's handle
 * or calls the host. The field names the keys that move focus to it. The
 * dock of the compact layout opens the catalogue's sheet.
 */

import { useMemo, useRef } from "react";

import {
  TopBar as TopBarView,
  type TopBarHandle,
  type TopBarHost,
} from "@mokly/ui/top-bar";

import { AppearanceSelect, type AppearanceState } from "./appearance.js";
import type { Catalogue } from "./catalogue.js";
import { useShellIdentifier } from "./identifier_context.js";
import { useSearchKeyHost } from "./search_key_host.js";
import { useSearchShortcut } from "./search_shortcut.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import { useSingleKeys } from "./shell_key_sheet.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";
import { SearchTagPicker } from "./tags.js";

/** The shared 48px catalogue header keeps search available at every width. */
export function TopBar(props: {
  appearance?: AppearanceState;
  catalogue: Catalogue;
  host?: TopBarHost;
}) {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const searchId = useShellIdentifier("mb-search");
  const bar = useRef<TopBarHandle>(null);
  const searchKeyHost = useSearchKeyHost();
  useShellKeyAction("search", () => {
    if (searchKeyHost) {
      searchKeyHost();
      return true;
    }
    const handle = bar.current;
    if (!handle) return false;
    handle.focusSearch();
    return true;
  });
  const searchShortcut = useSearchShortcut();
  const singleKeys = useSingleKeys();
  const searchKeys = searchKeyHost === undefined;
  const { embedded } = store.context;
  const { query } = store.state;
  const { host } = props;
  const { tags } = props.catalogue;
  const ready = props.appearance?.ready ?? false;
  const theme = props.appearance?.theme ?? "auto";
  const onChange = props.appearance?.onChange;
  const end = useMemo(
    () =>
      embedded ? null : (
        <AppearanceSelect ready={ready} theme={theme} onChange={onChange} />
      ),
    [embedded, onChange, ready, theme],
  );
  const tagPicker = useMemo(() => <SearchTagPicker tags={tags} />, [tags]);
  return useMemo(
    () => (
      <TopBarView
        end={end}
        host={host}
        onSearch={(query) => latest.current.setSearch(query)}
        query={query}
        ref={bar}
        searchId={searchId}
        searchKeys={searchKeys}
        searchShortcut={searchShortcut}
        singleKeys={singleKeys}
        tagPicker={tagPicker}
      />
    ),
    [
      bar,
      end,
      host,
      latest,
      query,
      searchId,
      searchKeys,
      searchShortcut,
      singleKeys,
      tagPicker,
    ],
  );
}
