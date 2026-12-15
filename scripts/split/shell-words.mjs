/** The shell operators that separate the commands of a script. */
const OPERATORS = ["&&", "||", ";", "|"];

/**
 * The commands of a script, split at the operators outside quotes. Joining
 * the parts with the operators gives the exact text again.
 */
export function commandParts(script) {
  const parts = [];
  const operators = [];
  let quote = "";
  let start = 0;
  for (let index = 0; index < script.length; index += 1) {
    const character = script[index];
    if (quote) {
      if (character === "\\" && quote === '"') index += 1;
      else if (character === quote) quote = "";
      continue;
    }
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    const operator = OPERATORS.find((candidate) =>
      script.startsWith(candidate, index),
    );
    if (operator === undefined) continue;
    parts.push(script.slice(start, index));
    operators.push(operator);
    start = index + operator.length;
    index = start - 1;
  }
  parts.push(script.slice(start));
  return { parts, operators };
}

/**
 * The words of one command, with their quotes and escapes removed, and the
 * column where each word starts and ends.
 */
export function wordSpans(command) {
  const spans = [];
  let word = "";
  let start = -1;
  let quote = "";
  const close = (end) => {
    if (start !== -1) spans.push({ word, start, end });
    word = "";
    start = -1;
  };
  for (let index = 0; index < command.length; index += 1) {
    const character = command[index];
    if (quote) {
      if (character === quote) quote = "";
      else if (character === "\\" && quote === '"')
        word += command[++index] ?? "";
      else word += character;
      continue;
    }
    if (/\s/.test(character)) {
      close(index);
      continue;
    }
    if (start === -1) start = index;
    if (character === "'" || character === '"') quote = character;
    else if (character === "\\") word += command[++index] ?? "";
    else word += character;
  }
  close(command.length);
  return spans;
}
