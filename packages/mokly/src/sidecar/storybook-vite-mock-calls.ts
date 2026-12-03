import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import type * as MockingUtils from "storybook/internal/mocking-utils";

const traverse = traverseModule.default;
type ExtractMockCalls = typeof MockingUtils.extractMockCalls;

// The builder passes its Babel parser here. Storybook's declaration names a
// different AST type for getAutomockCode than the one its parser returns.
export type StorybookMockingUtils = Omit<
  typeof MockingUtils,
  "extractMockCalls" | "getAutomockCode"
> & {
  extractMockCalls(
    options: Parameters<ExtractMockCalls>[0],
    parseSource: (source: string) => ReturnType<typeof parse>["program"],
    root: string,
    redirect: Parameters<ExtractMockCalls>[3],
  ): ReturnType<ExtractMockCalls>;
  getAutomockCode(
    source: string,
    spy: boolean,
    parse: typeof MockingUtils.babelParser,
  ): ReturnType<typeof MockingUtils.getAutomockCode>;
};

interface MockCall {
  specifier: string;
  spy: boolean;
}

/** Extract Storybook's calls and leave their resolution to the server. */
export function storybookMockCalls(
  utils: StorybookMockingUtils,
  configDir: string,
  preview: string,
  root: string,
): MockCall[] {
  const specifiers: string[] = [];
  let specifier: string | undefined;
  const calls = utils.extractMockCalls(
    { previewConfigPath: preview, configDir },
    (source) =>
      parseWithPlaceholder(source, preview, (request) => {
        specifier = request;
      }),
    root,
    () => {
      if (specifier !== undefined) specifiers.push(specifier);
      return null;
    },
  );
  return calls.map((call, index) => ({
    specifier: specifiers[index] ?? call.path,
    spy: call.spy,
  }));
}

/** Let Storybook find the calls while resolving only the known preview path. */
function parseWithPlaceholder(
  source: string,
  preview: string,
  observe: (specifier: string) => void,
) {
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
    errorRecovery: true,
  });
  traverse(ast, {
    noScope: true,
    CallExpression({ node }) {
      if (node.callee.type === "Import") return;
      const first = node.arguments[0];
      const literal =
        first?.type === "CallExpression" && first.callee.type === "Import"
          ? first.arguments[0]
          : first;
      if (literal?.type !== "StringLiteral") return;
      const written = literal.value;
      Object.defineProperty(literal, "value", {
        get() {
          observe(written);
          return preview;
        },
      });
    },
  });
  return ast.program;
}
