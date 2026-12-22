/**
 * The runs of one block of the agent's reply: words, a name in code type,
 * strong, emphasised or struck runs, and links. A line break is a "\n" in a
 * run of words.
 */

/** A run of the reply's words, or a styled run of them. */
export type AgentInline =
  | string
  | { readonly code: string }
  | { readonly strong: readonly AgentInline[] }
  | { readonly emphasis: readonly AgentInline[] }
  | { readonly struck: readonly AgentInline[] }
  | { readonly link: string; readonly parts: readonly AgentInline[] };

/**
 * Whether a link's address opens as a link. Other schemes, such as
 * `javascript:`, draw as their words only.
 */
function opens(address: string): boolean {
  return /^(https?:|mailto:)/i.test(address.trim());
}

function Run({ part }: { part: AgentInline }) {
  if (typeof part === "string") return part;
  if ("code" in part)
    return <code className="mbk-agent-code-name mbk-reset">{part.code}</code>;
  if ("strong" in part)
    return (
      <strong className="mbk-reset">
        <Inline parts={part.strong} />
      </strong>
    );
  if ("emphasis" in part)
    return (
      <em className="mbk-reset">
        <Inline parts={part.emphasis} />
      </em>
    );
  if ("struck" in part)
    return (
      <s className="mbk-reset">
        <Inline parts={part.struck} />
      </s>
    );
  if (!opens(part.link)) return <Inline parts={part.parts} />;
  return (
    <a
      className="mbk-agent-reply-link mbk-reset"
      href={part.link}
      rel="noopener noreferrer"
      target="_blank"
    >
      <Inline parts={part.parts} />
    </a>
  );
}

/** The runs of one paragraph, heading, point or cell. */
export function Inline({ parts }: { parts: readonly AgentInline[] }) {
  return parts.map((part, index) => <Run part={part} key={index} />);
}
