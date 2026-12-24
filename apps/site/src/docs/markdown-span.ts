export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
}

export interface MarkdownContext {
  readonly quoteDepth: number;
  readonly tableCell: boolean;
  readonly paragraph?: Pick<Edit, "start" | "end">;
}

export function quotePrefixEnd(
  source: string,
  start: number,
  depth: number,
): number {
  const marker = /[ \t]*>[ \t]?/uy;
  let end = start;
  for (let remaining = depth; remaining > 0; remaining--) {
    marker.lastIndex = end;
    if (!marker.test(source)) break;
    end = marker.lastIndex;
  }
  return end;
}

export interface MarkdownSpan {
  readonly text: string;
  startAt(offset: number): number;
  endAt(offset: number): number;
  replace(from: number, to: number, value: string): Edit;
}

/** Read a span without its container syntax and map edits back to the source. */
export function markdownSpan(
  source: string,
  start: number,
  end: number,
  context: MarkdownContext,
): MarkdownSpan {
  let text = "";
  const positions: { start: number; end: number }[] = [];
  let offset = start;
  while (offset < end) {
    const from = offset;
    if (
      context.tableCell &&
      offset + 1 < end &&
      source.startsWith("\\|", offset)
    ) {
      offset++;
    }
    const character = source.charAt(offset);
    offset++;
    text += character;
    positions.push({ start: from, end: offset });
    if (character === "\n") {
      offset = quotePrefixEnd(source, offset, context.quoteDepth);
    }
  }

  const startAt = (offset: number) => positions[offset]?.start ?? end;
  const endAt = (offset: number) => positions[offset - 1]?.end ?? start;
  return {
    text,
    startAt,
    endAt,
    replace(from, to, value) {
      return {
        start: startAt(from),
        end: endAt(to),
        replacement: context.tableCell ? value.replaceAll("|", "\\|") : value,
      };
    },
  };
}
