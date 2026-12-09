import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { entryDetailRequest } from "../packages/viewer/src/catalogue/detail_fences.js";
import { readCatalogueIndex } from "../packages/viewer/src/catalogue/index_reader.js";
import { controlEntries } from "../packages/viewer/src/shell/control_values.js";

import { consumer } from "./helpers/mokly_serve.js";
import { builtDetail } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

test(
  "entry details retain declared, schema, and inferred control order",
  { timeout: 120_000 },
  async (context) => {
    const root = await consumer(context, {
      "specs/html.screen.html": `---
title: HTML
propSchema: {type: object, additionalProperties: false, properties: {zulu: {type: string}, alpha: {type: number}}}
props: {alpha: 1, zulu: Saved}
variants: [{slug: other, title: Other, props: {alpha: 2}}]
---
<p>{{zulu}} {{alpha}}</p>`,
      "specs/entries.mockup.ts": `import React from 'react'; import {defineScreen} from '@mokly/mokly';
      const render = () => React.createElement('p',null,'Order');
      export const declared = defineScreen({path:'declared',title:'Declared',description:'',relatedDocs:[],
        props:{alpha:1,zulu:1},controls:{zulu:{kind:'number'},alpha:{kind:'number'}},render});
      export const inferred = defineScreen({path:'inferred',title:'Inferred',description:'',relatedDocs:[],
        props:{zulu:1,alpha:1},variants:[{slug:'other',title:'Other',props:{middle:true}}],render});
      export const schema = defineScreen({path:'schema',title:'Schema',description:'',relatedDocs:[],
        propSchema:{type:'object',additionalProperties:false,properties:{zulu:{type:'number'},alpha:{type:'number'}}},
        props:{alpha:1,zulu:1},render});`,
      "specs/story.stories.ts": `import React from 'react';
      export default {title:'Story',component:()=>React.createElement('p',null,'Story')};
      export const First = {args:{zulu:1,alpha:1}};
      export const Other = {args:{middle:true}};`,
    });
    const result = await command(
      root,
      "build",
      ["--no-changes"],
      "plain",
      {},
      context.signal,
    ).result;
    assert.equal(result.code, 0, result.stderr);
    const output = path.join(root, "mokly-static/mokly-viewer");
    const index = readCatalogueIndex(
      JSON.parse(await fs.readFile(path.join(output, "index.json"), "utf8")),
    );
    // Story Other derives its controls from its own args, so its labels differ
    // from those of the parent story First, and it holds its own controls.
    const ownControls = new Set(["story/Other"]);
    for (const [name, expected] of [
      ["html", ["zulu", "alpha"]],
      ["html/other", ["zulu", "alpha"]],
      ["declared", ["zulu", "alpha"]],
      ["schema", ["zulu", "alpha"]],
      ["inferred", ["zulu", "alpha", "middle"]],
      ["inferred/other", ["zulu", "alpha", "middle"]],
      ["story", ["zulu", "alpha", "middle"]],
      ["story/Other", ["zulu", "alpha", "middle"]],
    ] as const) {
      const entry = [...index.screens, ...index.components].find(
        (entry) => entry.path === name,
      );
      assert.ok(entry, name);
      assert.equal(Object.hasOwn(entry, "controls"), false, name);
      const family = entryDetailRequest(entry, true).path;
      const detail = await builtDetail(root, name, family);
      assert.ok(detail.props, name);
      const parent =
        entry.kind === "component" && "variantOf" in entry
          ? entry.variantOf
          : undefined;
      const owner = parent ? await builtDetail(root, parent, family) : detail;
      assert.equal(
        Object.hasOwn(detail, "controls"),
        parent === undefined || ownControls.has(name),
        name,
      );
      assert.equal(
        Object.hasOwn(detail, "propSchema"),
        parent === undefined,
        name,
      );
      assert.equal(
        Object.hasOwn(detail, "controlOrder"),
        parent === undefined,
        name,
      );
      assert.ok(owner.controls, name);
      assert.deepEqual(owner.controlOrder, expected, name);
      assert.deepEqual(
        controlEntries({
          controls: detail.controls ?? owner.controls,
          controlOrder: owner.controlOrder,
        }).map(([key]) => key),
        expected,
        name,
      );
    }
  },
);
