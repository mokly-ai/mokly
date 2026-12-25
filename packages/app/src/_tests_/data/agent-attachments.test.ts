import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { setCsrfToken } from "../../api/client";
import { ApiError } from "../../api/errors";
import {
  getAgentSessionAttachment,
  uploadAgentAttachment,
} from "../../data/agent-attachments";

import { agentRequests } from "./agent-fixtures";
import { heldUploads } from "./upload-double";

const running = () => new AbortController().signal;

test("an upload sends the raw bytes with the encoded name, reports its progress, and gives the attachment's ID", async (t) => {
  const uploads = heldUploads(t);
  setCsrfToken("test-token");
  t.after(() => setCsrfToken(""));
  const shares: number[] = [];
  const file = new File(["hi"], "r\u00e9sum\u00e9 1.txt", {
    type: "text/html",
  });
  const answer = uploadAgentAttachment("project", file, running(), (done) =>
    shares.push(done),
  );
  await setImmediate();
  const [upload] = uploads;
  assert.ok(upload);
  assert.deepEqual(
    [upload.method, upload.path],
    ["POST", "/v1/projects/project/agent-attachments"],
  );
  const { "x-request-id": reference, ...headers } = upload.headers;
  assert.match(reference ?? "", /^[0-9a-f-]{36}$/);
  assert.deepEqual(headers, {
    "content-type": "application/octet-stream",
    "x-csrf-token": "test-token",
    "x-mokly-attachment-name": "r%C3%A9sum%C3%A9%201.txt",
  });
  assert.equal(await upload.body.text(), "hi");
  upload.progress(1, 4);
  upload.accept("a1");
  assert.equal(await answer, "a1");
  assert.deepEqual(shares, [0.25]);
});

test("a refused upload keeps its reason and its reference, and a stopped one ends its request", async (t) => {
  const uploads = heldUploads(t);
  const refused = uploadAgentAttachment(
    "project",
    new File(["hi"], "a.txt"),
    running(),
    () => undefined,
  );
  const stop = new AbortController();
  const stopped = uploadAgentAttachment(
    "project",
    new File(["hi"], "b.txt"),
    stop.signal,
    () => undefined,
  );
  await setImmediate();
  uploads[0]?.answer(503, {
    error: {
      code: "unavailable",
      reason: "upload-unavailable",
      message: "Busy",
      request_id: "ref-1",
    },
  });
  await assert.rejects(refused, (caught: unknown) => {
    assert.ok(caught instanceof ApiError);
    assert.deepEqual(
      [caught.reason, caught.status, caught.requestId],
      ["upload-unavailable", 503, "ref-1"],
    );
    return true;
  });
  stop.abort();
  await assert.rejects(stopped, ApiError);
  assert.deepEqual(
    uploads.map((upload) => upload.aborted),
    [false, true],
  );
});

test("an attachment is read as bytes from its session's route", async (t) => {
  const requests = agentRequests(t, new Response("hi"));
  const file = await getAgentSessionAttachment("project", "s", "a1", running());
  assert.equal(await file.text(), "hi");
  assert.equal(
    new URL(requests[0]?.url ?? "").pathname,
    "/v1/projects/project/agent-sessions/s/attachments/a1",
  );
});
