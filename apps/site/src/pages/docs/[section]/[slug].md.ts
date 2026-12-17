import type { APIRoute } from "astro";

import { MARKDOWN_TYPE } from "../../../docs/content-types.mjs";
import { DOCS_PAGES, type DocsPage } from "../../../docs/pages.js";
import { pageTwin } from "../../../docs/twins.js";

interface Props {
  readonly page: DocsPage;
}

/** One twin for each page of the merged page list, beside the page's route. */
export function getStaticPaths() {
  return DOCS_PAGES.map((page) => ({
    params: {
      section: page.section,
      slug: page.id.slice(page.section.length + 1),
    },
    props: { page },
  }));
}

/** The Markdown twin of one documentation page. */
export const GET: APIRoute<Props> = ({ props }) =>
  new Response(pageTwin(props.page), {
    headers: { "content-type": MARKDOWN_TYPE },
  });
