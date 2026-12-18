// The `no-restricted-syntax` entries of the test timing guard. The guard
// rejects a clock read minus a nonliteral, a sum that has a clock read as a
// direct operand minus a nonliteral, and a clock read plus a literal below
// 10,000 ms. Variable deadlines and indirect clock calls pass. The rules are
// in docs/protocol/ci-test-timing.md, and tests/test_timing_lint.test.ts
// checks each form with `ESLint.lintText`.

const clockObject = "/^(performance|Date)$/";

/** Clock-read selectors for the call node at the path prefix `at`. */
function clockCalls(at) {
  const callee = `${at}callee`;
  const call = `[${at}type='CallExpression']`;
  return {
    // `performance.now()`, `Date.now()`, and member forms such as
    // `globalThis.Date.now()`.
    now: `${call}[${callee}.property.name='now']:matches([${callee}.object.name=${clockObject}], [${callee}.object.type='MemberExpression'][${callee}.object.property.name=${clockObject}])`,
    hrtime: `${call}[${callee}.property.name='bigint'][${callee}.object.property.name='hrtime']`,
    // `new Date().getTime()` without constructor arguments, also as
    // `new globalThis.Date().getTime()`. A parsed date is not a clock read.
    currentDate: `${call}[${callee}.property.name='getTime'][${callee}.object.type='NewExpression'][${callee}.object.arguments.length=0]:matches([${callee}.object.callee.name='Date'], [${callee}.object.callee.property.name='Date'])`,
  };
}

const leftClock = clockCalls("left.");
const operandClock = clockCalls("");
const elapsedSubtraction =
  "BinaryExpression[operator='-'][right.type!='Literal']";

const elapsedClockMessage =
  "Use operation counts, captured watcher targets, event order, or fake clocks in tests. Report duration text with tests/helpers/durations.ts. See docs/protocol/ci-test-timing.md.";

export const testTimingRestrictions = [
  {
    selector: `${elapsedSubtraction}:matches(${[
      leftClock.now,
      leftClock.hrtime,
      leftClock.currentDate,
    ].join(", ")})`,
    message: elapsedClockMessage,
  },
  {
    // A clock that is an operand of a sum, such as
    // `performance.timeOrigin + performance.now() - started`.
    selector: `${elapsedSubtraction} > BinaryExpression.left[operator='+'] > CallExpression:matches(${[
      operandClock.now,
      operandClock.hrtime,
      operandClock.currentDate,
    ].join(", ")})`,
    message: elapsedClockMessage,
  },
  {
    selector: `BinaryExpression[operator='+'][right.type='Literal'][right.value<10000]:matches(${[
      leftClock.now,
      leftClock.currentDate,
    ].join(", ")})`,
    message:
      "Use polling deadlines of at least 10,000 ms. See docs/protocol/ci-test-timing.md.",
  },
];
