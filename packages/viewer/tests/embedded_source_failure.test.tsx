import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { ViewerSourceChange } from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  editableEmbeddedServe,
  INDEX_URL,
  json,
  reply,
} from "./embedded_serve.js";
import {
  liveSource,
  mountSource,
  renders,
  storedSource,
  STORED_ORIGIN,
} from "./embedded_source_fixture.js";
import { openPropsTab } from "./props_tab.js";

for (const failure of ["version", "catalogue"] as const)
  test(`an installed live source with a ${failure} failure can return to saved frames with its edit`, async (t) => {
    const serve = editableEmbeddedServe(5);
    const stored = storedSource(serve);
    const live = liveSource(serve);
    const events: ViewerSourceChange[] = [];
    const onSourceChange = (event: ViewerSourceChange) => events.push(event);
    const start = () => undefined;
    const host = {
      liveStart: { state: "starting", start } as const,
      onSourceChange,
    };
    const stage = await mountSource(t, serve, stored, host);
    const shell = stage.shell();
    await stage.change(live);
    fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" }));
    openPropsTab(stage.container);
    const active = () =>
      stage.viewer.getByRole<HTMLInputElement>("checkbox", { name: "Active" });
    await act(async () => {
      fireEvent.click(active());
      await flush();
    });
    assert.equal(renders(serve).length, 1);

    const detail = serve.detailUrl(COMPONENT_FAMILY);
    if (failure === "catalogue") {
      serve.index.deploymentId = "1".repeat(64);
      serve.responses.set(INDEX_URL, () => reply(new URL(INDEX_URL), 503));
    } else {
      serve.responses.set(detail.href, () =>
        json(detail, { schemaVersion: 99 }),
      );
    }
    await act(async () => {
      serve.streams[0]?.send(++serve.index.revision, serve.index.deploymentId);
      await flush();
    });
    assert.deepEqual(
      events.flatMap((event) =>
        event.kind === "failed" ? [[event.kind, event.error.code]] : [],
      ),
      [["failed", failure]],
    );
    assert.ok(stage.shell() === shell);

    await stage.change(stored, undefined, {
      liveStart: { state: "failed", start },
      onSourceChange,
    });
    assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
    assert.equal(active().checked, true);
    assert.equal(active().disabled, true);
    assert.ok(stage.shell() === shell);
  });
