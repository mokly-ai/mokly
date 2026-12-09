import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { consumer } from "../helpers/mokly_serve.js";

export const logoPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMwy9xBEmIY1TCqYfhqAADXxFcQLx0+cgAAAABJRU5ErkJggg==",
  "base64",
);
export const logoSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="orange"/></svg>';

export async function viteAssetFixture(context: TestContext): Promise<string> {
  const root = await consumer(context, {
    "mokly.config.json": '{"compiler":"vite"}',
    "package.json": '{"private":true,"type":"module"}',
    "specs/gallery.mockup.ts": `
import React from "react";
import { defineComponent } from "@mokly/mokly";
import logo from "../media/logo.png";

export const gallery = defineComponent({
  path: "gallery", element: "ui-gallery", title: "Gallery", description: "", relatedDocs: [],
  propSchema: { type: "object", additionalProperties: false, properties: {} }, props: {},
  render: () => React.createElement("img", { src: logo, alt: "Logo" }),
});`,
  });
  await fs.mkdir(path.join(root, "media"));
  await fs.writeFile(path.join(root, "media/logo.png"), logoPng);
  return root;
}
