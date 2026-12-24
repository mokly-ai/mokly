/**
 * The agent's reply in the log, as its Markdown draws: headings,
 * paragraphs, lists, quotes, code blocks, tables and rules, with strong,
 * emphasis, struck text, links and names in code type inside them. The host
 * parses the text; this part draws only the blocks that it gives, as
 * elements, never as host HTML. Assistive technology hears the agent's name
 * first.
 */

import { AgentHiddenText } from "../agent-shared/agent-shared.js";

import { Inline, type AgentInline } from "./agent-reply-inline.js";

export type { AgentInline } from "./agent-reply-inline.js";

/**
 * One point of a list: its runs, or its runs and the blocks under them, such
 * as a list inside the point.
 */
export type AgentListItem =
  | readonly AgentInline[]
  | {
      readonly parts: readonly AgentInline[];
      readonly blocks: readonly AgentReplyBlock[];
    };

/** The side that a table's column aligns its cells to. */
export type AgentCellAlign = "left" | "center" | "right" | null;

/** A block of the reply. */
export type AgentReplyBlock =
  | { readonly kind: "paragraph"; readonly parts: readonly AgentInline[] }
  | {
      readonly kind: "heading";
      /** 1 for the top heading. Deeper headings draw as level 3. */
      readonly level: 1 | 2 | 3;
      readonly parts: readonly AgentInline[];
    }
  | {
      readonly kind: "list";
      readonly items: readonly AgentListItem[];
      /** The number of the first point of a numbered list. */
      readonly start?: number | undefined;
    }
  | { readonly kind: "quote"; readonly blocks: readonly AgentReplyBlock[] }
  | {
      readonly kind: "code";
      readonly text: string;
      readonly language?: string | undefined;
    }
  | {
      readonly kind: "table";
      readonly align: readonly AgentCellAlign[];
      readonly head: readonly (readonly AgentInline[])[];
      readonly rows: readonly (readonly (readonly AgentInline[])[])[];
    }
  | { readonly kind: "rule" };

function ListItem({ item }: { item: AgentListItem }) {
  if (!("blocks" in item))
    return (
      <li className="mbk-reset">
        <Inline parts={item as readonly AgentInline[]} />
      </li>
    );
  return (
    <li className="mbk-reset">
      <Inline parts={item.parts} />
      <Blocks blocks={item.blocks} />
    </li>
  );
}

function Table({ block }: { block: AgentReplyBlock & { kind: "table" } }) {
  const align = (column: number) => block.align[column] ?? undefined;
  return (
    <div className="mbk-agent-reply-table mbk-reset">
      <table className="mbk-reset">
        <thead className="mbk-reset">
          <tr className="mbk-reset">
            {block.head.map((cell, column) => (
              <th
                className="mbk-reset"
                key={column}
                style={{ textAlign: align(column) }}
              >
                <Inline parts={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="mbk-reset">
          {block.rows.map((row, index) => (
            <tr className="mbk-reset" key={index}>
              {row.map((cell, column) => (
                <td
                  className="mbk-reset"
                  key={column}
                  style={{ textAlign: align(column) }}
                >
                  <Inline parts={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ block }: { block: AgentReplyBlock }) {
  switch (block.kind) {
    case "paragraph":
      return (
        <p className="mbk-agent-reply-text mbk-reset">
          <Inline parts={block.parts} />
        </p>
      );
    case "heading": {
      const Heading = `h${block.level + 2}` as "h3" | "h4" | "h5";
      return (
        <Heading
          className="mbk-agent-reply-heading mbk-reset"
          data-level={block.level}
        >
          <Inline parts={block.parts} />
        </Heading>
      );
    }
    case "list": {
      const items = block.items.map((item, index) => (
        <ListItem item={item} key={index} />
      ));
      return block.start === undefined ? (
        <ul className="mbk-agent-reply-points mbk-reset">{items}</ul>
      ) : (
        <ol className="mbk-agent-reply-points mbk-reset" start={block.start}>
          {items}
        </ol>
      );
    }
    case "quote":
      return (
        <blockquote className="mbk-agent-reply-quote mbk-reset">
          <Blocks blocks={block.blocks} />
        </blockquote>
      );
    case "code":
      return (
        <pre
          className="mbk-agent-reply-code mbk-reset"
          data-language={block.language}
        >
          <code className="mbk-reset">{block.text}</code>
        </pre>
      );
    case "table":
      return <Table block={block} />;
    case "rule":
      return <hr className="mbk-agent-reply-rule mbk-reset" />;
  }
}

function Blocks({ blocks }: { blocks: readonly AgentReplyBlock[] }) {
  return blocks.map((block, index) => <Block block={block} key={index} />);
}

export function AgentReply({
  blocks,
  who,
}: {
  /** The reply's blocks, in order. */
  blocks: readonly AgentReplyBlock[];
  /** The agent's name. */
  who: string;
}) {
  return (
    <div className="mbk-agent-reply mbk-reset">
      <AgentHiddenText>{who}: </AgentHiddenText>
      <Blocks blocks={blocks} />
    </div>
  );
}
