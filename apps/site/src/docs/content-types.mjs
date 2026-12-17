/**
 * The content types of the agent-readable documentation: the Markdown twin of
 * each documentation page and the `/llms.txt` index. A file name alone gives
 * these files a type without a charset, so the site sets each type itself.
 * `public/_headers` sets them on Cloudflare Pages, each endpoint sets them on
 * the development server, and the `vite.preview` proxy entry of
 * `astro.config.mjs` sets them on every local preview.
 */

/** The path of the index of the agent-readable documentation. */
export const LLMS_PATH = "/llms.txt";

/** The content type of every Markdown twin. */
export const MARKDOWN_TYPE = "text/markdown; charset=utf-8";

/** The content type of `/llms.txt`. */
export const LLMS_TYPE = "text/plain; charset=utf-8";

/**
 * The content type that the site sets for a path, or nothing where the file
 * name gives the type.
 *
 * @param {string} pathname The path of a request, without its query.
 * @returns {string | undefined}
 */
export function servedContentType(pathname) {
  if (pathname === LLMS_PATH) return LLMS_TYPE;
  return pathname.endsWith(".md") ? MARKDOWN_TYPE : undefined;
}
