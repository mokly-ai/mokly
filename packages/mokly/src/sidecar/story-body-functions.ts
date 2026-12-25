import type {
  ArrowFunctionExpression,
  ClassDeclaration,
  ClassExpression,
  FunctionDeclaration,
  FunctionExpression,
} from "@babel/types";

import type { StoryBodyEdits } from "./story-body-edits.js";

type Literal = ArrowFunctionExpression | FunctionExpression;
type ComponentFunction = Literal | FunctionDeclaration;

/** Move the original parameter list and body together. Only insert text. */
export function instrumentFunction(
  edits: StoryBodyEdits,
  fn: ComponentFunction,
  self: string,
  helper: string,
  around = { open: "", close: "" },
): void {
  let count = 0;
  for (const param of fn.params) {
    if (param.type === "AssignmentPattern" || param.type === "RestElement")
      break;
    if (param.type === "Identifier" && param.name === "this") continue;
    count++;
  }
  const parameters = Array.from(
    { length: count },
    (_, index) => `${helper}Arg${index}`,
  );
  if (fn.type === "ArrowFunctionExpression") {
    const rest = [...parameters, `...${helper}Rest`].join(",");
    edits.wrap(
      fn,
      `${around.open}(${rest})=>${helper}.body(${self},void 0,[${rest}],`,
      `)${around.close}`,
    );
    return;
  }
  const head =
    fn.typeParameters?.start ??
    edits.token("(", fn.id?.end ?? fn.start!, fn.body.start!).start;
  const inner = fn.async ? "async function" : "function";
  edits.insert(
    head,
    `(${parameters.join(",")}){return ${helper}.body(${self},this,arguments,${inner} `,
  );
  edits.wrap(fn, around.open, `,new.target);}${around.close}`);
}

export function instrumentClass(
  edits: StoryBodyEdits,
  node: ClassDeclaration | ClassExpression,
  helper: string,
): void {
  edits.insert(
    node.body.end! - 1,
    `;#${helper}Render=${helper}.classRender(this);`,
  );
}
