import assert from "node:assert/strict";
import test from "node:test";

import { lintProbe, requireLintRule } from "./helpers/lint_config.js";

const extensions = ["js", "mjs", "cjs", "ts", "tsx", "mts", "cts"];
const testPaths = extensions.flatMap((extension) => [
  `tests/example.test.${extension}`,
  `tests/browser/example.spec.${extension}`,
  `tests/helpers/nested/example.${extension}`,
  `packages/viewer/tests/example.test.${extension}`,
  `packages/viewer/tests/nested/example.${extension}`,
  `packages/ui/tests/example.test.${extension}`,
  `packages/ui/tests/nested/example.${extension}`,
  `packages/model/tests/example.test.${extension}`,
  `packages/model/tests/nested/example.${extension}`,
  `packages/frame/tests/example.test.${extension}`,
  `packages/frame/tests/nested/example.${extension}`,
  `packages/app/scripts/example.test.${extension}`,
  `packages/app/scripts/nested/example.test.${extension}`,
]);
const elapsedExpressions = [
  "performance.now() - started",
  "Date.now() - started",
  "process.hrtime.bigint() - started",
  "window.performance.now() - started",
  "globalThis.performance.now() - started",
  "globalThis.Date.now() - started",
  "window.Date.now() - started",
  "new Date().getTime() - started",
  "new globalThis.Date().getTime() - started",
  "performance.timeOrigin + performance.now() - started",
  "Date.now() + offset - started",
  "new Date().getTime() + offset - started",
  "process.hrtime.bigint() + offset - started",
];
const rejectedExpressions = [
  ...elapsedExpressions,
  "Date.now() + 5_000",
  "performance.now() + 2000",
  "window.performance.now() + 2000",
  "globalThis.Date.now() + 5_000",
  "new Date().getTime() + 9_999",
  "new globalThis.Date().getTime() + 9_999",
];
const allowedExpressions = [
  "performance.now() + 20_000",
  "Date.now() + 10_000",
  "performance.now() < deadline",
  "Date.now() + timeoutMs",
  "new Date(Date.now() - 10_000)",
  "clock() - started",
  "new Date(value).getTime() - started",
  "new Date(0).getTime() - started",
  "new globalThis.Date(value).getTime() - started",
  "window.performance.now() + 10_000",
  "globalThis.Date.now() + 10_000",
  "new Date().getTime() + 10_000",
  "performance.timeOrigin + performance.now()",
  "performance.timeOrigin + performance.now() - 10_000",
  "performance.timeOrigin - started",
  "timer.now() - started",
  "first + second - started",
  'Date.now() + ""',
  'new Date().getTime() + "0"',
  "process.hrtime.bigint() + 5_000n",
  "process.hrtime.bigint() + 5_000",
];

for (const filePath of testPaths) {
  test(`timing lint rejects elapsed subtraction and short deadlines in ${filePath}`, async () => {
    await requireLintRule(filePath, "no-restricted-syntax");
    for (const expression of rejectedExpressions) {
      for (const input of [expression, `page.evaluate(() => ${expression})`]) {
        const messages = await restrictedSyntaxMessages(input, filePath);
        assert.equal(messages.length, 1, `${filePath}: ${input}`);
        assert.equal(messages[0]!.severity, 2, `${filePath}: ${input}`);
        assert.match(
          messages[0]!.message,
          /docs\/protocol\/ci-test-timing\.md/u,
        );
        assert.match(messages[0]!.message, /[Uu]se/u);
      }
    }
  });

  test(`timing lint allows deadlines and timestamp data in ${filePath}`, async () => {
    for (const expression of allowedExpressions) {
      const messages = await restrictedSyntaxMessages(expression, filePath);
      assert.deepEqual(messages, [], `${filePath}: ${expression}`);
    }
  });
}

for (const filePath of [
  "tests/helpers/durations.ts",
  "packages/viewer/src/example.ts",
  "packages/ui/src/example/example.ts",
  "packages/model/src/example.ts",
  "packages/frame/src/example.ts",
  "scripts/verification/example.mjs",
  "packages/app/scripts/example.mjs",
  "packages/app/src/example.test.ts",
]) {
  test(`timing lint allows clock subtraction outside its scope in ${filePath}`, async () => {
    for (const expression of elapsedExpressions) {
      const messages = await restrictedSyntaxMessages(expression, filePath);
      assert.deepEqual(messages, [], `${filePath}: ${expression}`);
    }
  });
}

async function restrictedSyntaxMessages(expression: string, filePath: string) {
  const result = await lintProbe(`void (${expression});\n`, filePath);
  assert.ok(result, filePath);
  assert.equal(result.fatalErrorCount, 0, `${filePath}: ${expression}`);
  assert.equal(result.warningCount, 0, `${filePath}: ${expression}`);
  return result.messages.filter(
    (message) => message.ruleId === "no-restricted-syntax",
  );
}
