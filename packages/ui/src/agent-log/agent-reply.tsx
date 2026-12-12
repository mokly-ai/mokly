/**
 * The agent's reply in the log: paragraphs and lists of points, with the
 * names in them, such as a file or a component, in code type. Assistive
 * technology hears the agent's name first.
 */

import { AgentHiddenText } from "../agent-shared/agent-shared.js";

/** A run of the reply's words, or a name in code type. */
export type AgentInline = string | { readonly code: string };

/** A paragraph of the reply, or a list of its points. */
export type AgentReplyBlock =
  | { readonly kind: "paragraph"; readonly parts: readonly AgentInline[] }
  | {
      readonly kind: "list";
      readonly items: readonly (readonly AgentInline[])[];
    };

/** The runs of one paragraph or point, with each name in code type. */
function Inline({ parts }: { parts: readonly AgentInline[] }) {
  return parts.map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <code className="mbk-agent-code-name mbk-reset" key={index}>
        {part.code}
      </code>
    ),
  );
}

export function AgentReply({
  blocks,
  who,
}: {
  /** The reply's paragraphs and lists, in order. */
  blocks: readonly AgentReplyBlock[];
  /** The agent's name. */
  who: string;
}) {
  return (
    <div className="mbk-agent-reply mbk-reset">
      <AgentHiddenText>{who}: </AgentHiddenText>
      {blocks.map((block, index) =>
        block.kind === "paragraph" ? (
          <p className="mbk-agent-reply-text mbk-reset" key={index}>
            <Inline parts={block.parts} />
          </p>
        ) : (
          <ul className="mbk-agent-reply-points mbk-reset" key={index}>
            {block.items.map((item, point) => (
              <li className="mbk-reset" key={point}>
                <Inline parts={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
