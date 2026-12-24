import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from "astro";

import { readMarkdownCopy } from "../../../docs/markdown-copy.js";
import { DOCS_PAGES } from "../../../docs/pages.js";
import { settings } from "../../../settings.js";

export const getStaticPaths = (() =>
  DOCS_PAGES.map((page) => ({
    params: { slug: page.id },
    props: { page },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = ({
  props,
}) =>
  new Response(readMarkdownCopy(props.page, settings.origin), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
