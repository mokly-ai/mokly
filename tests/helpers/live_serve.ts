import assert from "node:assert/strict";

import type { DefaultTreeAdapterMap } from "parse5";

import type { LiveDescriptorV3 } from "@mokly/model";

import { familyDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";

import { readDetailEntry } from "./detail_files.js";
import { attribute, documentElements, textContent } from "./html.js";

export const generated = "/static/mokly-generated";
export const counterRoute = `${generated}/counter/index.mobile.html`;
export const otherRoute = `${generated}/other/index.mobile.html`;
export const liveDirectory = `${generated}/mokly.live`;
export const probeRoute = "/mokly-viewer/client/frame-probe.js";
export const descriptorRoute = "/mokly-viewer/live.json";

export const counterSource = `import React, { useState } from "react";
import { defineScreen } from "@mokly/mokly";
import bundled from "../bundled.svg";
export const counter = defineScreen({
  path: "counter", title: "Counter", description: "",
  render() {
    const [count, setCount] = useState(0);
    return <main>
      <button onClick={() => setCount(count + 1)}>Count: {count}</button>
      <img src={bundled} alt="Imported mark"/>
      <img src="../../reached.svg" alt="Authored mark"/>
    </main>;
  },
});
export const other = defineScreen({
  path: "other", title: "Other", description: "",
  render: () => <p>Second screen</p>,
});`;

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" fill="blue"/></svg>';

export const serveLiveFiles = {
  "mokly.config.json": JSON.stringify({
    stylesheets: [{ match: "**", stylesheets: ["style.css"] }],
  }),
  "specs/counter.mockup.tsx": counterSource,
  "style.css": "button { color: navy; }",
  "bundled.svg": svg,
  "reached.svg": svg,
  "unreached.svg": svg,
};

export async function descriptor(main: string, signal?: AbortSignal) {
  const response = await fetch(`${main}${descriptorRoute}`, {
    signal: signal ?? null,
  });
  assert.equal(response.status, 200);
  return (await response.json()) as LiveDescriptorV3;
}

export async function liveOrigin(main: string, signal?: AbortSignal) {
  const { livePort } = await descriptor(main, signal);
  assert.ok(livePort);
  assert.notEqual(livePort, Number(new URL(main).port));
  return `http://127.0.0.1:${livePort}`;
}

export function liveModule(html: string) {
  const [template] = documentElements(
    html,
    (element) =>
      element.tagName === "template" &&
      attribute(element, "data-mokly-live-map") !== undefined,
  );
  assert.ok(
    template && "content" in template,
    "the current document holds a live map",
  );
  const node = template as DefaultTreeAdapterMap["template"];
  const { module } = JSON.parse(textContent(node.content)) as {
    module: string;
  };
  assert.ok(module.startsWith(`${liveDirectory}/serve.`));
  return module;
}

export function compileCount(stderr: string) {
  return stderr
    .split("\n")
    .filter(
      (line) =>
        line.startsWith("[mokly:timing] ") &&
        line.includes('"stage":"live.compile"') &&
        line.includes('"event":"end"'),
    ).length;
}

export const compileEnded =
  /^\[mokly:timing\] (?=.*"stage":"live.compile")(?=.*"event":"end").+$/mu;

export async function serveLiveIndex(main: string, signal: AbortSignal) {
  const response = await fetch(`${main}/mokly-viewer/index.json`, { signal });
  assert.equal(response.status, 200);
  return readCatalogueIndex(await response.json());
}

export async function serveLiveDetail(
  main: string,
  path: string,
  signal: AbortSignal,
) {
  const response = await fetch(`${main}/${familyDetailPath(path)}`, {
    signal,
  });
  assert.equal(response.status, 200);
  return readDetailEntry(await response.json(), path);
}

export async function waitForLiveGeneration(
  main: string,
  before: string,
  signal: AbortSignal,
) {
  const response = await fetch(`${main}/mokly-viewer/events`, { signal });
  assert.equal(response.status, 200);
  const stream = response.body!.getReader();
  try {
    for (;;) {
      const { generation } = await descriptor(main, signal);
      if (generation !== before) return;
      assert.equal((await stream.read()).done, false, "Serve still publishes");
    }
  } finally {
    await stream.cancel();
  }
}
