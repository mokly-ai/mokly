import assert from "node:assert/strict";
import test from "node:test";

import sharp from "sharp";

import {
  GALLERY_PROJECTS,
  GALLERY_SCHEMES,
  pictureName,
} from "../src/gallery.js";
import { sitePath } from "../src/workspace.js";

test("every listed project has a light and a dark WebP picture at 1200 × 750", async () => {
  assert.ok(GALLERY_PROJECTS.length > 0, "the gallery lists a project");
  for (const project of GALLERY_PROJECTS)
    for (const scheme of GALLERY_SCHEMES) {
      const name = pictureName(project, scheme);
      const { format, height, width } = await sharp(
        sitePath("gallery", name),
      ).metadata();
      assert.deepEqual(
        { format, height, width },
        {
          format: "webp",
          height: 750,
          width: 1200,
        },
        name,
      );
    }
});

test("the public list records each owner's agreement date and no contact address", () => {
  for (const project of GALLERY_PROJECTS) {
    const address = `${project.workspace}/${project.project}`;
    assert.deepEqual(
      Object.keys(project).sort(),
      ["agreed", "name", "project", "screen", "summary", "workspace"],
      address,
    );
    assert.match(project.agreed, /^\d{4}-\d{2}-\d{2}$/, address);
    assert.equal(
      new Date(`${project.agreed}T00:00:00Z`).toISOString().slice(0, 10),
      project.agreed,
      `${address} agreed on a real date`,
    );
    assert.doesNotMatch(JSON.stringify(project), /@/, address);
  }
});
