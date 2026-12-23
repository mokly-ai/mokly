import { markdownToMdast, type MdastNode } from "satteri";

import {
  applyEdits,
  destinationEdit,
  htmlEdits,
  type RewriteHref,
} from "./markdown-edits.js";
import type { Edit, MarkdownContext } from "./markdown-span.js";
import type { DocsPage } from "./pages.js";

function parseBody(body: string) {
  return markdownToMdast(body, { features: { gfm: true } });
}

function editBody(
  body: string,
  dropTitle: boolean,
  rewrite: RewriteHref,
  tree: ReturnType<typeof parseBody>,
): string {
  const title = dropTitle
    ? tree.children.find((node) => node.type === "heading" && node.depth === 1)
    : undefined;
  const edits: Edit[] = [];

  function visit(node: MdastNode, context: MarkdownContext): void {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      if (node === title) {
        edits.push({ start, end, replacement: "" });
        return;
      }
      if (
        node.type === "code" &&
        node.lang === "html" &&
        /^sample=\S+$/u.test(node.meta ?? "")
      ) {
        const opening =
          /^(?:`{3,}|~{3,})[ \t]*html[ \t]+sample=\S+[ \t]*/u.exec(
            body.slice(start, end),
          );
        if (opening) {
          edits.push({
            start: start + opening[0].indexOf("html"),
            end: start + opening[0].length,
            replacement: "html",
          });
        }
      }
      if (node.type === "html") {
        htmlEdits(body, start, end, rewrite, edits, context);
      }
      if (
        node.type === "link" ||
        node.type === "image" ||
        node.type === "definition"
      ) {
        const href = rewrite(node.url);
        if (href !== node.url) {
          const edit = destinationEdit(node, body, start, end, href, context);
          if (edit) edits.push(edit);
        }
      }
    }
    if ("children" in node) {
      const childContext = {
        ...context,
        quoteDepth: context.quoteDepth + Number(node.type === "blockquote"),
        tableCell: context.tableCell || node.type === "tableCell",
        ...(node.type === "paragraph" &&
        start !== undefined &&
        end !== undefined
          ? { paragraph: { start, end } }
          : {}),
      };
      node.children.forEach((child) => visit(child, childContext));
    }
  }

  visit(tree, { quoteDepth: 0, tableCell: false });
  return applyEdits(body, edits);
}

/** Edit only parser-identified spans, so code and untouched Markdown keep their source. */
export function copyMarkdownBody(
  source: string,
  page: Pick<DocsPage, "kind" | "source">,
  rewrite: RewriteHref,
  parse = parseBody,
): string {
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, "");
  let edited = body;
  try {
    edited = editBody(body, page.kind === "reference", rewrite, parse(body));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`site:docs warning for ${page.source}: ${message}\n`);
  }
  return edited.replace(/^(?:[ \t]*\r?\n)+/u, "");
}
