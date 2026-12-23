import { markdownToMdast, type MdastNode } from "satteri";

import {
  applyEdits,
  destinationEdit,
  htmlEdits,
  type Edit,
  type RewriteHref,
} from "./markdown-edits.js";

function editBody(
  body: string,
  dropTitle: boolean,
  rewrite: RewriteHref,
): string {
  const tree = markdownToMdast(body, { features: { gfm: true } });
  const title = dropTitle
    ? tree.children.find((node) => node.type === "heading" && node.depth === 1)
    : undefined;
  const edits: Edit[] = [];

  function visit(node: MdastNode): void {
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
      if (node.type === "html") htmlEdits(body, start, end, rewrite, edits);
      if (
        node.type === "link" ||
        node.type === "image" ||
        node.type === "definition"
      ) {
        const href = rewrite(node.url);
        if (href !== node.url) {
          const edit = destinationEdit(node, body, start, end, href);
          if (edit) edits.push(edit);
        }
      }
    }
    if ("children" in node) node.children.forEach(visit);
  }

  visit(tree);
  return applyEdits(body, edits);
}

/** Edit only parser-identified spans, so code and untouched Markdown keep their source. */
export function copyMarkdownBody(
  source: string,
  dropTitle: boolean,
  rewrite: RewriteHref,
): string {
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, "");
  let edited = body;
  try {
    edited = editBody(body, dropTitle, rewrite);
  } catch {
    // Keep the source when the parser cannot read it.
  }
  return edited.replace(/^(?:[ \t]*\r?\n)+/u, "");
}
