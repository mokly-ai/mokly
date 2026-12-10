import assert from "node:assert/strict";

import { expect, type APIRequestContext } from "@playwright/test";

import type { ElementMapV1 } from "@mokly/model";

import { readDetailEntry } from "../helpers/detail_files.js";

import type { crossOriginFixture } from "./frame_adapter_fixture.js";

export async function builtMap(
  request: APIRequestContext,
  fixture: Awaited<ReturnType<typeof crossOriginFixture>>,
): Promise<ElementMapV1> {
  const view = readDetailEntry(fixture.details.current["home"]).views.find(
    ({ viewport, colorScheme }) =>
      viewport === "mobile" && colorScheme === "light",
  );
  assert.ok(view);
  const response = await request.get(
    `${fixture.host.url}/mokly-viewer/elements/${view.documentKey}.json`,
  );
  expect(response.ok()).toBe(true);
  const map: unknown = await response.json();
  expect(map).toMatchObject({ schemaVersion: 1 });
  return map as ElementMapV1;
}

export function numberFor(map: ElementMapV1, id: string): number {
  const element = map.rows.findIndex(
    (row) => row[4] !== null && map.strings[row[4]] === id,
  );
  assert.ok(element >= 0, id);
  return element;
}
