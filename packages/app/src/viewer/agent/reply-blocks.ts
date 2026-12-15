import type { AgentInline, AgentReplyBlock } from "@mokly/ui/agent-log";

/**
 * Claude's text as the reply's paragraphs and lists. A blank line ends a
 * paragraph, a run of lines that start with `- ` or `* ` is a list, and a
 * name in backticks is in code type. Other Markdown stays as its text,
 * because the reply part draws no host Markdown.
 */
export function replyBlocks(text: string): AgentReplyBlock[] {
  const blocks: AgentReplyBlock[] = [];
  for (const chunk of text.split(/\n\s*\n/)) {
    const lines = chunk.split("\n").filter((line) => line.trim().length > 0);
    if (lines.length === 0) continue;
    const points = lines.map((line) => /^\s*[-*]\s+(.*)$/.exec(line)?.[1]);
    if (points.every((point) => point !== undefined)) {
      blocks.push({
        kind: "list",
        items: points.map((point) => inlineParts(point ?? "")),
      });
    } else {
      blocks.push({
        kind: "paragraph",
        parts: inlineParts(lines.map((line) => line.trim()).join(" ")),
      });
    }
  }
  return blocks;
}

/** One line's runs, with each name in backticks as code. */
export function inlineParts(line: string): AgentInline[] {
  const parts: AgentInline[] = [];
  const pieces = line.split("`");
  // An odd number of pieces closes every backtick; an open one stays text.
  const closed = pieces.length % 2 === 1;
  pieces.forEach((piece, index) => {
    const code = closed && index % 2 === 1;
    if (code && piece.length > 0) parts.push({ code: piece });
    else if (piece.length > 0) {
      const textPart = code || closed ? piece : (index > 0 ? "`" : "") + piece;
      const before = parts.at(-1);
      if (typeof before === "string")
        parts[parts.length - 1] = before + textPart;
      else parts.push(textPart);
    }
  });
  return parts;
}
