import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";
import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import type { ReactNode, Ref } from "react";

import type { MoklyViewerHandle } from "@mokly/viewer";

import { MountSignal, useStartOpen } from "../../../viewer/agent/start-open";
import { usePanelOwner } from "../../../viewer/panel-owner";

/*
 * After a start, the viewer asks to show the Agent tab. The package mounts
 * the tab's content only in the right panel beside an entry, so the request
 * waits until the package gives its handle and the content mounts. Then the
 * host names the tab, and after that the handle opens the right panel's
 * sheet, once. The request survives a remount of the viewer, and the viewer
 * of another branch drops it. The tab's key makes the same request at each
 * press, only while the content and the handle show.
 */

/** What the stage shows at one step of a test. */
interface Stage {
  /**
   * The branch that the viewer shows, or nothing, as for the Comments tab
   * while no thread is open.
   */
  branch: string | undefined;
  /** The branch of the start whose answer the viewer took, if any. */
  started?: string;
  /**
   * Whether the request opens the sheet, as a start's does, or not, as the
   * Agent tab that the branch selector carries does.
   */
  sheet?: boolean;
  /** The package's mount, and whether it gives its handle yet. */
  viewer?: { mount: number; handle: boolean };
  /** Whether the package shows an entry, beside which the right panel stands. */
  entry: boolean;
  /** How many times the reader has pressed the Agent tab's key so far. */
  pressed?: number;
}

/** A handle whose `showPanel` names the package's mount that gave it. */
function handleOf(mount: number, did: string[]): MoklyViewerHandle {
  const nothing = async () => {};
  return {
    select: () => {},
    highlightInstance: nothing,
    highlightInstances: nothing,
    highlightElements: nothing,
    scrollToInstance: nothing,
    scrollToElement: nothing,
    startPick: nothing,
    cancelPick: () => {},
    setStageView: () => {},
    showPanel: () => {
      did.push(`show ${mount}`);
    },
    hidePanel: () => {},
    showFrame: () => {},
    showMarker: () => {},
  };
}

/** The part of the package that gives its handle, once it is interactive. */
function Handle(props: {
  ref: Ref<MoklyViewerHandle>;
  mount: number;
  did: string[];
}) {
  const { ref, mount, did } = props;
  useImperativeHandle(ref, () => handleOf(mount, did), [mount, did]);
  return null;
}

/**
 * The package as the request meets it: it applies a tab that the host names
 * before the host's effects run, and it mounts the host tab's content only
 * beside an entry.
 */
function Package(props: {
  ref: Ref<MoklyViewerHandle>;
  mount: number;
  handle: boolean;
  entry: boolean;
  panelTab: string | undefined;
  content: ReactNode;
  did: string[];
}) {
  const { ref, mount, handle, entry, panelTab, content, did } = props;
  useLayoutEffect(() => {
    if (panelTab !== undefined) did.push(`tab ${panelTab}`);
  }, [panelTab, did]);
  return createElement(
    Fragment,
    null,
    handle ? createElement(Handle, { ref, mount, did }) : null,
    entry ? content : null,
  );
}

/**
 * The viewer's side: the panel's owner, the request, and the package with
 * the Agent tab.
 */
function Host({ stage, did }: { stage: Stage; did: string[] }) {
  const owner = usePanelOwner();
  const { choose: ownerChoose } = owner;
  const choose = useCallback(
    (tab: string) => {
      did.push(`name ${tab}`);
      ownerChoose(tab);
    },
    [did, ownerChoose],
  );
  const panel = { choose, handle: owner.handle, shown: owner.shown };
  const opening = useStartOpen({ tab: "agent", branch: stage.branch, panel });
  const { request, show } = opening;
  // As the viewer asks once it takes a start's answer.
  useEffect(() => {
    if (stage.started !== undefined) request(stage.started, stage.sheet);
  }, [stage.started, stage.sheet, request]);
  // As the viewer runs the key's command at each press.
  const pressed = useRef(0);
  useEffect(() => {
    const presses = stage.pressed ?? 0;
    if (presses === pressed.current) return;
    pressed.current = presses;
    show();
  }, [stage.pressed, show]);
  const viewer = stage.viewer;
  if (viewer === undefined) return null;
  return createElement(Package, {
    key: viewer.mount,
    ref: owner.viewerRef,
    mount: viewer.mount,
    handle: viewer.handle,
    entry: stage.entry,
    panelTab: opening.named,
    did,
    content: createElement(MountSignal, {
      onMounted: opening.onContentMounted,
      children: "Agent tab",
    }),
  });
}

/** Render each stage in turn, and say what each one made the parts do. */
function steps(stages: Stage[]): string[][] {
  const did: string[] = [];
  const view = render(createElement(Host, { stage: stages[0], did }));
  const done = [did.splice(0)];
  for (const stage of stages.slice(1)) {
    view.rerender(createElement(Host, { stage, did }));
    done.push(did.splice(0));
  }
  view.unmount();
  return done;
}

const opened = ["tab agent", "name agent", "show 1"];

test("a start's request waits while the stage shows no entry, and the first entry names the Agent tab and then opens the sheet, once", () => {
  const viewer = { mount: 1, handle: true };
  const home = { branch: "made", started: "made", viewer, entry: false };
  assert.deepEqual(
    steps([home, { ...home, entry: true }, home, { ...home, entry: true }]),
    [[], opened, [], []],
  );
});

test("the request waits for the package's handle while the content shows", () => {
  const shown = { branch: "made", started: "made", entry: true };
  assert.deepEqual(
    steps([
      { ...shown, viewer: { mount: 1, handle: false } },
      { ...shown, viewer: { mount: 1, handle: true } },
    ]),
    [[], opened],
  );
});

test("the request survives a remount of the viewer, whose new handle opens the sheet", () => {
  const home = { branch: "made", started: "made", entry: false };
  assert.deepEqual(
    steps([
      { ...home, viewer: { mount: 1, handle: true } },
      home,
      { ...home, viewer: { mount: 2, handle: true }, entry: true },
    ]),
    [[], [], ["tab agent", "name agent", "show 2"]],
  );
});

test("the viewer of another branch drops the request, so neither its entry nor a return to the started branch opens the sheet", () => {
  const viewer = { mount: 1, handle: true };
  assert.deepEqual(
    steps([
      { branch: "made", started: "made", viewer, entry: false },
      { branch: "main", started: "made", viewer, entry: true },
      { branch: "made", started: "made", viewer, entry: true },
    ]),
    [[], [], []],
  );
});

test("without a start, an entry names no tab and opens no sheet", () => {
  const viewer = { mount: 1, handle: true };
  assert.deepEqual(steps([{ branch: "main", viewer, entry: true }]), [[]]);
});

test("a request with no sheet names the Agent tab once and opens no sheet", () => {
  const viewer = { mount: 1, handle: true };
  const shown = { branch: "made", started: "made", sheet: false, viewer };
  assert.deepEqual(
    steps([
      { ...shown, entry: false },
      { ...shown, entry: true },
      { ...shown, entry: false },
      { ...shown, entry: true },
    ]),
    [[], ["tab agent", "name agent"], [], []],
  );
});

test("a host tab's key beside an entry names the tab and then opens the sheet, at each press, with or without a branch", () => {
  for (const branch of ["main", undefined]) {
    const shown = { branch, viewer: { mount: 1, handle: true }, entry: true };
    assert.deepEqual(
      steps([shown, { ...shown, pressed: 1 }, { ...shown, pressed: 2 }]),
      [[], opened, opened],
      `branch ${branch}`,
    );
  }
});

test("the Agent tab's key does nothing while no entry or no handle shows, also once they show later", () => {
  const viewer = { mount: 1, handle: true };
  const home = { branch: "main", viewer, entry: false };
  assert.deepEqual(
    steps([
      home,
      { ...home, pressed: 1 },
      { ...home, pressed: 1, entry: true },
    ]),
    [[], [], []],
  );
  const waiting = {
    branch: "main",
    viewer: { mount: 1, handle: false },
    entry: true,
  };
  assert.deepEqual(
    steps([
      waiting,
      { ...waiting, pressed: 1 },
      { ...waiting, pressed: 1, viewer },
    ]),
    [[], [], []],
  );
});
