import { defineScreen } from "@mokly/mokly";

import { artboardStates } from "../../parts/artboards.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

import { ClosedSearchArtboard, SearchArtboard } from "./parts/artboard.js";

export const canvasSearchScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Welcome with the catalogue's search open: its icon in the catalogue's head shows the field below the head and moves focus to it. The icon, Close search and Escape close it. On a phone, the search stands in the catalogue sheet.",
  ...artboardStates(
    {
      state: "open",
      title: "Open",
      desktop: <SearchArtboard viewport="desktop" />,
      mobile: <SearchArtboard viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The search with the query welcome: the catalogue keeps Welcome and the folders that hold it.",
        desktop: <SearchArtboard query viewport="desktop" />,
        mobile: <SearchArtboard query viewport="mobile" />,
        slug: "query",
        title: "Query",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The catalogue after the search closes: no query, the whole catalogue, and on a phone the catalogue sheet still open.",
        desktop: <ClosedSearchArtboard viewport="desktop" />,
        mobile: <ClosedSearchArtboard viewport="mobile" />,
        slug: "closed",
        title: "Closed",
      },
    ],
  ),
  slug: "field",
  title: "Search",
});
