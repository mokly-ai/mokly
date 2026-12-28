/** A 0-based line and a 0-based column. */
export type Position = [line: number, column: number];

/** The lines of a text, for positions and offsets. */
export class TextLines {
  private readonly starts = [0];

  constructor(private readonly text: string) {
    for (const { 0: end, index } of text.matchAll(/\r\n|[\n\r\u2028\u2029]/gu))
      this.starts.push(index + end.length);
  }

  offset(line: number, column: number): number {
    return (this.starts[line] ?? this.text.length) + column;
  }

  position(offset: number): Position {
    let low = 0;
    let high = this.starts.length;
    while (high - low > 1) {
      const middle = (low + high) >>> 1;
      if (this.starts[middle]! <= offset) low = middle;
      else high = middle;
    }
    return [low, offset - this.starts[low]!];
  }
}
