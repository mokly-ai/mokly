/**
 * The catalogue's search rule over an index that the app read, which the
 * command palette's Screens tab lists. The package's runtime stays outside
 * every native graph, so only the web bundle reads it here; `catalogue-search.ts`
 * is the native stand-in.
 */
import { catalogueSearch } from "@mokly/viewer";

export { catalogueSearch };
