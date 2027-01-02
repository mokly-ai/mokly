import assert from "node:assert/strict";
import test from "node:test";

test("only half a second in a row with nothing but message ports ends the process", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { endIdleProcess } =
    await import("../packages/mokly/src/sidecar/process-end.js");
  const own = ["PipeWrap", "PipeWrap"];
  let active = [...own, "MessagePort"];
  context.mock.method(process, "getActiveResourcesInfo", () => active);
  const ends: string[] = [];
  context.mock.method(process, "exit", () => ends.push("exit"));
  void endIdleProcess(own, async () => ends.push("drain"));
  const checks = async (count: number) => {
    for (let check = 0; check < count; check += 1) {
      context.mock.timers.tick(100);
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  await checks(4);
  for (const work of ["Timeout", "ProcessWrap", "PipeWrap"]) {
    active = [...own, "MessagePort", work];
    await checks(1);
    active = [...own, "MessagePort"];
    await checks(4);
    assert.deepEqual(ends, [], work);
  }
  active = own;
  await checks(6);
  assert.deepEqual(ends, [], "no open port");
  active = [...own, "MessagePort"];
  await checks(4);
  assert.deepEqual(ends, []);
  await checks(1);
  assert.deepEqual(ends, ["drain", "exit"]);
});
