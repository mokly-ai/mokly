import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render, screen } from "@testing-library/react";
import { createElement } from "react";

test("a signed-out viewer of a public branch starts no agent read or socket", async (t) => {
  const requests: string[] = [];
  const configurationAnswer = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", (request: Request) => {
    const path = new URL(request.url).pathname;
    requests.push(path);
    return path === "/v1/configuration"
      ? configurationAnswer.promise
      : Promise.resolve(Response.json({ items: [], nextCursor: null }));
  });
  const sockets = t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => {} });
  });
  const { ConfigurationProvider } =
    await import("../../../data/configuration-provider");
  const { useAgentFollow } =
    await import("../../../viewer/agent/use-agent-follow");
  const { configuration } = await import("../../data/agent-fixtures");
  const { directReviewer } = await import("../agent-access-fixtures");

  function Probe() {
    const { access, configuration } = useAgentFollow({
      session: undefined,
      project: directReviewer,
      workspace: { status: "loading" },
      branch: "main",
      tab: { kind: "closed" },
      initial: undefined,
    });
    return createElement(
      "output",
      null,
      `${configuration.status} ${access.kind}`,
    );
  }
  await assert.doesNotReject(async () => {
    render(createElement(ConfigurationProvider, null, createElement(Probe)));
    await act(async () => {
      configurationAnswer.resolve(Response.json(configuration()));
      await configurationAnswer.promise;
    });
  });
  assert.deepEqual(
    { requests, sockets: sockets.mock.callCount() },
    { requests: ["/v1/configuration"], sockets: 0 },
  );
  assert.equal(screen.getByRole("status").textContent, "ready hidden");
});
