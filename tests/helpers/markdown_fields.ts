import type { Token, Tokens } from "marked";

const followUpFile = /^plans\/follow-ups\/[^/\\:#]+\.md(?=$|[#:])/;
const globCharacter = /[*?[\]{}]/;

function startsWithFieldLabel(token: Token | undefined): boolean {
  if (token?.type !== "text" && token?.type !== "paragraph") return false;
  const label = token.tokens?.[0];
  return (
    label?.type === "strong" &&
    (label.text === "Related:" || label.text === "Previous examples:")
  );
}

/** Read the follow-up paths from the Related and Previous examples fields. */
export function followUpPaths(tokens: readonly Token[]): string[] {
  const paths: string[] = [];

  function visit(children: readonly Token[], inField: boolean): void {
    for (const token of children) {
      switch (token.type) {
        case "link":
          break;
        case "codespan": {
          if (!inField) break;
          const file = followUpFile.exec(token.text)?.[0];
          if (file && !globCharacter.test(file)) paths.push(file);
          break;
        }
        case "list":
          visit(token.items, inField);
          break;
        case "table": {
          if (!inField) break;
          const cells: Tokens.TableCell[] = [
            ...token.header,
            ...token.rows.flat(),
          ];
          for (const cell of cells) visit(cell.tokens, inField);
          break;
        }
        default:
          if ("tokens" in token && token.tokens) {
            visit(
              token.tokens,
              inField ||
                (token.type === "list_item" &&
                  startsWithFieldLabel(token.tokens[0])) ||
                (token.type === "paragraph" && startsWithFieldLabel(token)),
            );
          }
      }
    }
  }

  visit(tokens, false);
  return paths;
}
