import assert from "node:assert/strict";
import { test } from "node:test";

import { watchAgentBranchReader } from "../../data/agent-reader";

import { agentSchedule } from "./agent-fixtures";

test("reader reports start on visibility, run once a minute and stop when hidden or left", (t) => {
  const clock = agentSchedule(false);
  const reports: string[][] = [];
  const leave = watchAgentBranchReader({
    schedule: clock.schedule,
    projectId: "project",
    branchId: "branch",
    report: async (projectId, branchId) => {
      reports.push([projectId, branchId]);
    },
  });
  t.after(leave);
  const report = ["project", "branch"];

  assert.deepEqual(reports, []);
  assert.deepEqual(clock.intervals(), []);
  clock.show(true);
  assert.deepEqual(reports, [report]);
  assert.deepEqual(clock.intervals(), [60_000]);
  clock.tick(60_000);
  assert.deepEqual(reports, [report, report]);
  clock.show(false);
  assert.deepEqual(clock.intervals(), []);
  clock.tick(60_000);
  assert.deepEqual(reports, [report, report]);
  clock.show(true);
  assert.deepEqual(reports, [report, report, report]);
  leave();
  clock.show(true);
  clock.tick(60_000);
  assert.deepEqual(reports, [report, report, report]);
  assert.deepEqual(clock.intervals(), []);
});
