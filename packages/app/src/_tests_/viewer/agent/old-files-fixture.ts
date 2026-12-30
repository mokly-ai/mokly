import "../../dom";

import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { FootPlace } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import { agentSession } from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { heldUploads } from "../../data/upload-double";

import { noContext } from "./context-fixture";
import { bodies, heldApi } from "./own-session";

/*
 * A message of the Agent tab whose files were uploaded so long ago that Mokly
 * may have deleted them. The computer's clock and the page's stand still
 * until the test moves them.
 */

export const hour = 60 * 60 * 1_000;
/** The time of the computer's clock when a test starts. */
const start = 1_000 * hour;
export const draft = { kind: "draft" } as const;
export const sessionPlace = (id: string): FootPlace => ({
  kind: "session",
  session: agentSession({ id }),
});
export const created = (body: unknown) => Response.json(body, { status: 201 });

export function agentTab(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date"], now: start });
  let page = 0;
  t.mock.method(performance, "now", () => page);
  const uploads = heldUploads(t);
  const api = heldApi(t);
  const { result, rerender } = renderHook(
    (branchName: string) =>
      useAgentTab({
        projectId: "project",
        branchName,
        branchId: "made-branch",
        apply: () => undefined,
        onStarted: () => undefined,
        onSpent: () => undefined,
        context: noContext,
      }),
    { initialProps: "jo/one", wrapper: ConfiguredPage },
  );
  const settle = (work: () => unknown) =>
    act(async () => {
      await work();
      await setImmediate();
    });
  return {
    tab: result,
    uploads,
    requests: api.requests,
    /** Set how far the computer's clock and the page's moved since the start. */
    clocks(computer: number, open = computer) {
      t.mock.timers.setTime(start + computer);
      page = open;
    },
    /** Write the place's message, with a file that uploads under its name. */
    async write(place: FootPlace, text: string, ...names: string[]) {
      act(() => result.current.setText(place, text));
      for (const name of names) {
        await settle(() =>
          result.current.files(place).add([new File([name], name)]),
        );
        await settle(() => uploads.at(-1)?.accept(name));
      }
    },
    /** Press Send as often as `presses` says, before the tab draws again. */
    send: (place: FootPlace, presses = 1) =>
      settle(() => {
        for (let press = 0; press < presses; press += 1)
          result.current.sendFrom(place);
      }),
    accept: (upload: number, id: string) =>
      settle(() => uploads[upload]?.accept(id)),
    fail: (upload: number) => settle(() => uploads[upload]?.answer(503, {})),
    answer: (response: Response) => settle(() => api.answer(response)),
    /** Remove a file, or the context, whose chip calls `stop`. */
    remove: (place: FootPlace, name: string) =>
      settle(() => {
        const files = result.current.files(place);
        const file = files.files.find(({ source }) => source.name === name);
        return file ? files.remove(file.key) : files.stop();
      }),
    showBranch: (name: string) => settle(() => rerender(name)),
    /** The state of each file of the place. */
    states: (place: FootPlace) =>
      result.current.files(place).files.map(({ state }) => state.kind),
    /** The files of each message that went out. */
    sent: async () =>
      (await bodies(api.requests)).map((body) =>
        typeof body === "object" && body !== null && "attachments" in body
          ? body.attachments
          : undefined,
      ),
  };
}
