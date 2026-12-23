import { Marked, type Token, type Tokens } from "marked";

import type {
  AgentInline,
  AgentListItem,
  AgentReplyBlock,
} from "@mokly/ui/agent-log";

/**
 * Claude's text as the reply's blocks, read as GitHub Markdown: headings,
 * paragraphs, lists, quotes, code blocks, tables and rules, with strong,
 * emphasis, struck text, links and code inside them. A single line break
 * breaks the line, as in a chat. HTML in the text stays as its text,
 * because the reply part draws no host HTML. A reply that is still
 * streaming reads the same way, so an open fence or emphasis draws as far as
 * it goes.
 */
export function replyBlocks(text: string): AgentReplyBlock[] {
  return blocks(markdown.lexer(text));
}

const markdown = new Marked({ gfm: true, breaks: true });

function blocks(tokens: readonly Token[]): AgentReplyBlock[] {
  return tokens.flatMap((token) => {
    const block = blockOf(token);
    return block === undefined ? [] : [block];
  });
}

function blockOf(token: Token): AgentReplyBlock | undefined {
  const known = token as Tokens.Generic;
  switch (known.type) {
    case "paragraph":
    case "text":
      return { kind: "paragraph", parts: inline(known.tokens, known.text) };
    case "heading": {
      const { depth, tokens } = token as Tokens.Heading;
      const level = depth <= 1 ? 1 : depth === 2 ? 2 : 3;
      return { kind: "heading", level, parts: inline(tokens) };
    }
    case "list": {
      const list = token as Tokens.List;
      const items = list.items.map(listItem);
      if (!list.ordered) return { kind: "list", items };
      return { kind: "list", items, start: list.start === "" ? 1 : list.start };
    }
    case "blockquote":
      return {
        kind: "quote",
        blocks: blocks((token as Tokens.Blockquote).tokens),
      };
    case "code": {
      const { text, lang } = token as Tokens.Code;
      const language = lang?.trim().split(/\s/)[0];
      return { kind: "code", text, language: language || undefined };
    }
    case "table": {
      const table = token as Tokens.Table;
      return {
        kind: "table",
        align: table.align,
        head: table.header.map((cell) => inline(cell.tokens)),
        rows: table.rows.map((row) => row.map((cell) => inline(cell.tokens))),
      };
    }
    case "hr":
      return { kind: "rule" };
    case "html":
      return { kind: "paragraph", parts: [known.raw.trim()] };
    default:
      return undefined;
  }
}

/**
 * A point of a list: the runs of its first paragraph, and the blocks after
 * it, such as a list under the point. A task's box draws as ☐ or ☑.
 */
function listItem(item: Tokens.ListItem): AgentListItem {
  const [first, ...rest] = item.tokens.filter(
    (token) => token.type !== "space",
  );
  const box = first?.type === "checkbox" ? first : undefined;
  const body = box === undefined ? [first, ...rest] : rest;
  const lead = body[0];
  const leads = lead?.type === "text" || lead?.type === "paragraph";
  const parts: AgentInline[] = [
    ...(box === undefined
      ? []
      : [(box as Tokens.Checkbox).checked ? "☑ " : "☐ "]),
    ...(leads ? inline((lead as Tokens.Generic).tokens, lead.raw) : []),
  ];
  const after = blocks(
    (leads ? body.slice(1) : body).filter((token) => token !== undefined),
  );
  return after.length === 0
    ? join(parts)
    : { parts: join(parts), blocks: after };
}

/** The runs of a block's inline tokens, or its text where it has none. */
function inline(
  tokens: readonly Token[] | undefined,
  text = "",
): AgentInline[] {
  if (tokens === undefined) return text.length > 0 ? [decode(text)] : [];
  return join(tokens.flatMap(run));
}

function run(token: Token): AgentInline[] {
  const known = token as Tokens.Generic;
  switch (known.type) {
    case "text":
      return known.tokens === undefined
        ? [decode(known.text as string)]
        : inline(known.tokens);
    case "escape":
      return [known.text as string];
    case "codespan":
      return [{ code: (token as Tokens.Codespan).text }];
    case "strong":
      return [{ strong: inline(known.tokens) }];
    case "em":
      return [{ emphasis: inline(known.tokens) }];
    case "del":
      return [{ struck: inline(known.tokens) }];
    case "link": {
      const link = token as Tokens.Link;
      return [{ link: link.href, parts: inline(link.tokens, link.text) }];
    }
    case "image":
      return [(token as Tokens.Image).text];
    case "br":
      return ["\n"];
    default:
      return [known.raw];
  }
}

/** The runs with each two neighbouring runs of words joined as one. */
function join(parts: readonly AgentInline[]): AgentInline[] {
  const joined: AgentInline[] = [];
  for (const part of parts) {
    const before = joined.at(-1);
    if (typeof part === "string" && part.length === 0) continue;
    if (typeof part === "string" && typeof before === "string")
      joined[joined.length - 1] = before + part;
    else joined.push(part);
  }
  return joined;
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** The text with its character references read, as a browser reads them. */
function decode(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name[0] !== "#") return entities[name.toLowerCase()] ?? whole;
      const code =
        name[1] === "x" || name[1] === "X"
          ? Number.parseInt(name.slice(2), 16)
          : Number.parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    },
  );
}
