import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { ElementRef } from "@mokly/viewer";

import { commentDraftScope } from "../../../viewer/comments/draft-scope";
import { useDrafts } from "../../../viewer/comments/drafts";
import { useCommentsReads } from "../../../viewer/comments/use-comments-reads";
import { directReviewer, directSession } from "../agent-access-fixtures";

import { recorder } from "./viewer-harness";

const screen = "product/browse/home";
const element: ElementRef = {
  screenPath: screen,
  viewport: "desktop",
  colorScheme: "light",
  owner: null,
  path: [0],
  tag: "button",
  id: null,
  className: null,
  text: 6,
};

test("a draft and its picked part stay with their own project", async () => {
  const { useCommentPick } = await import("../../../viewer/comments/pick");
  const viewer = recorder([]);
  const shown = {
    reference: { kind: "pull-request", number: 19 },
    branch: "review/branch",
    pullRequest: 19,
    commit: "a".repeat(40),
    agentBranch: false,
  } as const;
  const useProjectDraft = ({ projectId }: { projectId: string }) => {
    const reads = useCommentsReads({
      session: directSession,
      project: { ...directReviewer, id: projectId },
      shown,
      entries: { status: "pending" },
      screen,
      pathname: "/acme/catalogue/pull/19",
      current: true,
      selectScreen: () => undefined,
    });
    const scope = commentDraftScope(
      directSession.user.id,
      reads.scope,
      shown.commit,
      screen,
    );
    return {
      drafts: useDrafts(scope),
      pick: useCommentPick({
        handle: () => viewer,
        commit: shown.commit,
        detail: undefined,
        titles: new Map(),
        scope,
      }),
    };
  };

  const first = renderHook(useProjectDraft, {
    initialProps: { projectId: "first" },
  });
  act(() => {
    first.result.current.drafts.set("new", "A draft for the first project");
    first.result.current.pick.start();
    first.result.current.pick.onPickEnd({ reason: "selected", element });
  });
  const picked = first.result.current.pick.anchor;
  assert.equal(picked?.part.kind, "element");
  first.unmount();

  const second = renderHook(useProjectDraft, {
    initialProps: { projectId: "second" },
  });
  assert.equal(second.result.current.drafts.text("new"), "");
  assert.equal(second.result.current.pick.anchor, undefined);
  second.unmount();

  const again = renderHook(useProjectDraft, {
    initialProps: { projectId: "first" },
  });
  assert.equal(
    again.result.current.drafts.text("new"),
    "A draft for the first project",
  );
  assert.deepEqual(again.result.current.pick.anchor, picked);
});
