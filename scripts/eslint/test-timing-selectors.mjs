// The `no-restricted-syntax` entries of the test timing guard. The guard
// rejects a clock read minus a nonliteral, a sum that has a clock read as a
// direct operand minus a nonliteral, and a clock read plus a number literal
// below 10,000 ms. Variable deadlines and indirect clock calls pass. The
// rules are in docs/protocol/ci-test-timing.md, and
// tests/test_timing_lint.test.ts checks each form with `ESLint.lintText`.

const clockObject = "/^(performance|Date)$/";

/** Clock-read selectors for the call node at the path prefix `at`. */
function clockCalls(at) {
  const callee = `${at}callee`;
  const call = `[${at}type='CallExpression']`;
  return {
    // `performance.now()`, `Date.now()`, and a dotted clock object such as
    // `globalThis.Date.now()`. A bracket key, an optional chain, or a
    // TypeScript assertion on the clock object does not match.
    now: `${call}[${callee}.property.name='now']:matches([${callee}.object.name=${clockObject}], [${callee}.object.type='MemberExpression'][${callee}.object.property.name=${clockObject}])`,
    hrtime: `${call}[${callee}.property.name='bigint'][${callee}.object.property.name='hrtime']`,
    // `new Date().getTime()` without constructor arguments, also as
    // `new globalThis.Date().getTime()`. A parsed date is not a clock read.
    currentDate: `${call}[${callee}.property.name='getTime'][${callee}.object.type='NewExpression'][${callee}.object.arguments.length=0]:matches([${callee}.object.callee.name='Date'], [${callee}.object.callee.property.name='Date'])`,
  };
}

// Every pattern takes this one list of clock forms, so a form cannot drop
// out of one pattern only. The deadline limit is in milliseconds, so the
// nanosecond `hrtime` clock is not part of it.
const elapsedClockForms = ["now", "hrtime", "currentDate"];
const deadlineClockForms = elapsedClockForms.filter(
  (form) => form !== "hrtime",
);

/** The selector list of `forms` for the call node at the path prefix `at`. */
function clocks(at, forms) {
  const calls = clockCalls(at);
  return forms.map((form) => calls[form]).join(", ");
}

const elapsedSubtraction =
  "BinaryExpression[operator='-'][right.type!='Literal']";

const elapsedClockMessage =
  "Use operation counts, captured watcher targets, event order, or fake clocks in tests. Report duration text with tests/helpers/durations.ts. See docs/protocol/ci-test-timing.md.";

export const testTimingRestrictions = [
  {
    selector: `${elapsedSubtraction}:matches(${clocks("left.", elapsedClockForms)})`,
    message: elapsedClockMessage,
  },
  {
    // A clock that is an operand of a sum, such as
    // `performance.timeOrigin + performance.now() - started`.
    selector: `${elapsedSubtraction} > BinaryExpression.left[operator='+'] > CallExpression:matches(${clocks("", elapsedClockForms)})`,
    message: elapsedClockMessage,
  },
  {
    // A number literal only: the `<` of a selector also converts text such
    // as `""` to a number.
    selector: `BinaryExpression[operator='+'][right.type='Literal'][right.value=type(number)][right.value<10000]:matches(${clocks("left.", deadlineClockForms)})`,
    message:
      "Use polling deadlines of at least 10,000 ms. See docs/protocol/ci-test-timing.md.",
  },
];
