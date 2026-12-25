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
  around?: { open: string; close: string },
): void {
  const { open, close } = around ?? { open: "", close: "" };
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
    const slots = parameters.map((name) => ({ name, absent: "" }));
    const rest = { name: `...${helper}Rest`, absent: "" };
    if (around) {
      // An arrow in `around` is no `forwardRef` render, so its parameters and
      // the props are enough. React Compiler rejects some callbacks with a rest
      // parameter. A default keeps the `length` of the function.
      for (let index = count; index < Math.max(fn.params.length, 1); index++)
        slots.push(
          fn.params[index]?.type === "RestElement"
            ? rest
            : { name: `${helper}Arg${index}`, absent: "=undefined" },
        );
    } else slots.push(rest);
    const names = slots.map(({ name }) => name).join(",");
    const list = slots.map(({ name, absent }) => name + absent).join(",");
    edits.wrap(
      fn,
      `${open}(${list})=>${helper}.body(${self},void 0,[${names}],`,
      `)${close}`,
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
  edits.wrap(fn, open, `,new.target);}${close}`);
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
