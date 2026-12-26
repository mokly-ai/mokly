/**
 * Which failed measurements an instance highlight reports to its host: each
 * failed cycle of the highlight once, whoever started the measurement, and no
 * failure from before the highlight.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { ShellRootProvider } from "../src/shell/root_context.js";
import {
  ViewerInspectionLayer,
  type ViewerInspectionPresentation,
} from "../src/viewer/inspection_layer.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import {
  elementHost,
  hostMount,
  screenPath,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { outlines, settle } from "./frame_element_page_fixture.js";
import { adapter, deferred } from "./frame_inspection_fixture.js";
import { Root } from "./host_highlight_fixture.js";
import {
  drawnFrame,
  frameSession,
  PAGE,
  pageBoundaries,
  PRIMARY,
} from "./label_places_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

test("a cycle that an instance highlight measures after a change of the frames reports one error, also when its last frame fails first", async (t) => {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const registry = new ShellFrameRegistry(adapter);
  const viewports = ["desktop", "mobile"] as const;
  const answers = {
    desktop: Promise.resolve(),
    mobile: Promise.resolve(),
  };
  for (const viewport of viewports) {
    const session = frameSession(
      drawnFrame(t, { left: 0, scale: 1, top: 0 }),
      PAGE,
      registry.nextGeneration(),
    );
    const mounted: MountedFrame = {
      ...session.mounted!,
      async listInstanceBoundaries() {
        await answers[viewport];
        return pageBoundaries();
      },
    };
    registry.add({
      ...session,
      identity: { ...session.identity, viewport },
      mounted,
      ready: Promise.resolve(mounted),
    });
  }
  const errors: unknown[] = [];
  const presentation: ViewerInspectionPresentation = {
    kind: "instances",
    instances: viewports.map((viewport) => ({
      screenPath: "screens/welcome",
      viewport,
      colorScheme: "light",
      key: PRIMARY,
    })),
  };
  const view = render(
    <ShellRootProvider>
      <Root>
        <ViewerInspectionLayer
          model={{ components: [] }}
          onError={(error) => errors.push(error)}
          onRelisted={() => undefined}
          onSelect={() => undefined}
          onUnavailable={() => undefined}
          presentation={presentation}
          registry={registry}
        />
      </Root>
    </ShellRootProvider>,
  );
  unmount = view.unmount;
  await settle();
  const drawn = Object.keys(outlines(view.container));
  const desktop = deferred<void>();
  const mobile = deferred<void>();
  answers.desktop = desktop.promise;
  answers.mobile = mobile.promise;
  act(() => registry.changed());
  await settle();
  // One `act` draws once at its end, after both frames failed.
  await act(async () => {
    mobile.reject(new FrameError("limit"));
    await flush();
    desktop.reject(new FrameError("limit"));
    await flush();
  });
  await settle();
  assert.deepEqual(
    { drawn, errors: errors.length },
    { drawn: ["desktop", "mobile"], errors: 1 },
  );
});

test("a new instance highlight reports only its own failures, not one that a marker of its frame had before", async (t) => {
  let answer: Promise<void> = Promise.reject(new FrameError("limit"));
  answer.catch(() => undefined);
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => {
    await answer;
    const ranges = [{ id: "r-0", boxes: [visibleBox] }];
    return [{ key: host.instance.key, ranges }];
  };
  const host = await elementHost(t, { mounted });
  const seen = () => ({
    errors: host.errors.map(({ code }) => code),
    outlines: outlines(host.rendered.container),
  });
  host.update([
    { id: "part", instance: host.instance, content: <span>pin</span> },
  ]);
  await settle();
  const marked = seen();
  const read = deferred<void>();
  answer = read.promise;
  let resolved = false;
  await act(async () => {
    void host
      .handle()
      .highlightInstance(host.instance)
      .then(() => (resolved = true));
    await flush();
  });
  await settle();
  const held = { ...seen(), resolved };
  read.resolve();
  await settle();
  const drawn = { ...seen(), resolved };
  answer = Promise.reject(new FrameError("limit"));
  answer.catch(() => undefined);
  act(() => void window.dispatchEvent(new Event("resize")));
  await settle();
  const failed = seen();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightInstances([]));
  assert.deepEqual(
    { marked, held, drawn, failed },
    {
      marked: { errors: ["markers"], outlines: {} },
      held: { errors: ["markers"], outlines: {}, resolved: false },
      drawn: {
        errors: ["markers"],
        outlines: { desktop: ["20"] },
        resolved: true,
      },
      failed: { errors: ["markers", "markers", "frame"], outlines: {} },
    },
  );
});

test("an instance highlight stays and reports one error when its measurement fails after a usage update", async (t) => {
  let failing = false;
  const { calls, mounted } = recordingMount();
  mounted.listInstanceBoundaries = async () => {
    if (failing) throw new FrameError("limit");
    return [];
  };
  const host = await usageUpdateHost(t, mounted);
  await act(() =>
    host.handle().highlightInstance({
      screenPath,
      viewport: "desktop",
      colorScheme: "light",
      key: entryInstanceKey("action"),
    }),
  );
  calls.length = 0;
  failing = true;
  host.update(readyUpdate());
  await settle();
  const updated = {
    calls: [...calls],
    errors: host.errors.map(({ code }) => code),
  };
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightInstances([]));
  assert.deepEqual(updated, {
    calls: ["update", "highlight"],
    errors: ["frame"],
  });
});
