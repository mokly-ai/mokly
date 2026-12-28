import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { encodeProps } from "../src/components/codec.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  COMPONENT_PATH,
  editableEmbeddedServe,
  HOME_PATH,
  json,
  PREVIEW_PATH,
  RENDER_PATH,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { liveSource, mountSource } from "./embedded_source_fixture.js";
import { openPropsTab } from "./props_tab.js";

test("a new Serve cannot show an old Mobile preview, even behind the Desktop filter", async (t) => {
  const serve = editableEmbeddedServe(5);
  const component = serve.details.current[COMPONENT_FAMILY]!;
  const home = serve.details.current[HOME_PATH]!;
  const props = component.entries.find(
    ({ path }) => path === COMPONENT_PATH,
  )?.props;
  assert.ok(
    component.controls &&
      component.propSchema &&
      component.controlOrder &&
      props,
  );
  home.controls = component.controls;
  home.propSchema = component.propSchema;
  home.controlOrder = component.controlOrder;
  home.entries[0]!.props = props;
  const stage = await mountSource(t, serve, liveSource(serve));
  await stage.select(HOME_PATH);
  const deploymentA = serve.index.deploymentId;
  const deploymentB = "1".repeat(64);
  const preview = (name: string) => PREVIEW_PATH.replace("edited", name);
  const mobile = () =>
    stage.container.querySelector<HTMLIFrameElement>(
      'iframe[data-workspace-frame="mobile"]',
    );
  const loadedMobile = async () => {
    const frame = mobile();
    assert.ok(frame);
    const before = serve.reads.length;
    await act(async () => {
      fireEvent.load(frame);
      await flush();
    });
    return serve.reads
      .slice(before)
      .filter(({ kind }) => kind === "preview")
      .map(({ url }) => url.pathname);
  };
  const url = new URL(RENDER_PATH, SERVE_ORIGIN);
  const rendered: string[] = [];
  serve.responses.set(url.href, () => {
    const { viewport } = JSON.parse(String(serve.requests.at(-1)?.body)) as {
      viewport: "mobile" | "desktop";
    };
    const onA = serve.index.deploymentId === deploymentA;
    const name = `${onA ? "old" : "new"}-${viewport}`;
    rendered.push(name);
    if (!onA && viewport === "mobile") return reply(url, 500);
    return json(url, {
      renderId: name,
      revision: serve.index.revision,
      previewUrl: preview(name),
      props: encodeProps({ active: true }),
      usage: { status: "ready", slots: [], instances: [], ranges: [] },
    });
  });
  await stage.select({ viewport: "both" });
  assert.ok(mobile());
  fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" }));
  fireEvent.click(
    stage.viewer.getByRole("treeitem", { name: "Desktop · Light" }),
  );
  openPropsTab(stage.container);
  await act(async () => {
    fireEvent.click(stage.viewer.getByRole("checkbox", { name: "Active" }));
    await flush();
  });
  assert.ok(rendered.includes("old-mobile"), rendered.join(", "));
  assert.deepEqual(await loadedMobile(), [preview("old-mobile")]);
  await stage.select({ viewport: "desktop" });
  assert.ok(mobile()?.closest("[hidden]"));

  serve.index.deploymentId = deploymentB;
  await act(async () => {
    serve.streams[0]?.send(serve.index.revision, deploymentB);
    await flush();
  });
  assert.ok(rendered.includes("new-desktop"));
  assert.deepEqual(await loadedMobile(), []);
  await stage.select({ viewport: "both" });
  assert.ok(rendered.includes("new-mobile"));
  assert.deepEqual(await loadedMobile(), []);
  assert.equal(
    stage.viewer.getByRole<HTMLInputElement>("checkbox", { name: "Active" })
      .checked,
    true,
  );
});
