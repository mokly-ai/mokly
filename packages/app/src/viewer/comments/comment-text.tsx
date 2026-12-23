import type { ReactNode } from "react";

const address = /https?:\/\/[^\s<>"]+/gi;

/** The bracket that opens each closing one that an address can end with. */
const opening: Readonly<Record<string, string>> = { ")": "(", "]": "[" };

/**
 * An address without the punctuation of the sentence around it. A closing
 * bracket stays when the address opens it, as in a Wikipedia address.
 */
function trimmed(found: string): string {
  const last = found.at(-1) ?? "";
  if (/[.,;:!?'’”*_]/.test(last)) return trimmed(found.slice(0, -1));
  const open = opening[last];
  if (open === undefined) return found;
  const count = (mark: string) => found.split(mark).length;
  return count(last) > count(open) ? trimmed(found.slice(0, -1)) : found;
}

/** The text of a comment, whose HTTP and HTTPS addresses are links. */
export function linkedText(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(address)) {
    const href = trimmed(match[0]);
    if (!URL.canParse(href)) continue;
    parts.push(
      text.slice(end, match.index),
      <a
        key={match.index}
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
      >
        {href}
      </a>,
    );
    end = match.index + href.length;
  }
  parts.push(text.slice(end));
  return parts;
}

/**
 * The body of a comment, which is plain text: its line breaks stay, and an
 * HTTP or HTTPS address in it opens in a new tab.
 */
export function CommentText({ children }: { children: string }) {
  return <div className="comment-text">{linkedText(children)}</div>;
}
