import { createContext, useContext, type ReactNode } from "react";

import { CANVAS_PAGES } from "../canvas/parts/destinations.js";
import {
  topBar,
  type TopBarProps as LibraryTopBarProps,
} from "../library/chrome/top-bar.js";
import { optional, useDesignInstance } from "../library/composition.js";

import { useRenderedAppearance } from "./appearance.js";
import type { ArtboardViewport } from "./artboards.js";
import { useDesignNavigation } from "./design_navigation.js";
import type { DesignDestination } from "./destinations.js";
import { tagPickerTarget } from "./navigation_states.js";
import { designTagRecords } from "./tag_filter.js";

/**
 * The brand's destination of a family whose artboards link only to each
 * other, such as the Canvas viewer.
 */
export interface TopBarLinks {
  brand: DesignDestination;
}

/** The host whose bar a design draws: Mokly Cloud, or the npm package's Serve. */
export type TopBarHost = NonNullable<LibraryTopBarProps["host"]>;

/** The others who have the project open, whom the cloud's bar shows. */
export type TopBarPeople = NonNullable<LibraryTopBarProps["people"]>;

const TopBarHostContext = createContext<TopBarHost>("cloud");

/**
 * The host of the top bars inside it. A design draws the cloud's bar, as a
 * reader of a published branch sees it, unless it stands in this scope with
 * `serve`, the npm package's own bar.
 */
export function TopBarHostScope({
  children,
  host,
}: {
  children: ReactNode;
  host: TopBarHost;
}) {
  return (
    <TopBarHostContext.Provider value={host}>
      {children}
    </TopBarHostContext.Provider>
  );
}

interface TopBarProps {
  activeTag?: string | undefined;
  /** The family's own brand destination; the Canvas home by default. */
  links?: TopBarLinks | undefined;
  /** The others who have the project open, before the cloud bar's actions. */
  people?: TopBarPeople | undefined;
  searchValue?: string | undefined;
  tagPickerOpen?: boolean | undefined;
  viewport: ArtboardViewport;
}

/** Map this screen's navigation and query into recorded top-bar inputs. */
export function TopBar({
  activeTag,
  links,
  people,
  searchValue,
  tagPickerOpen,
  viewport,
}: TopBarProps) {
  const navigation = useDesignNavigation();
  const appearance = useRenderedAppearance();
  const host = useContext(TopBarHostContext);
  return (
    <topBar.Component
      moklyInstance={useDesignInstance("top-bar")}
      viewport={viewport}
      tags={designTagRecords(navigation.tags)}
      pickerOpen={tagPickerOpen ?? false}
      appearance={appearance}
      brandDestination={links?.brand ?? CANVAS_PAGES.home}
      host={host}
      {...optional("people", host === "cloud" ? people : undefined)}
      {...optional("query", searchValue)}
      {...optional("activeTag", activeTag)}
      {...optional("pickerDestination", tagPickerTarget(navigation.tags))}
    />
  );
}
