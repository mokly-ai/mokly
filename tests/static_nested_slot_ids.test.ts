import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { viteFixture } from "./fixtures/vite/support.js";
import { currentDetail } from "./helpers/detail_files.js";
import { write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";
import { storyMetas, storyUseFixture } from "./helpers/story_use_render.js";

const components = `
export const Box = ({ children }) => <div>{children}</div>;
export const Row = ({ children }) => <p>{children}</p>;
export const Icon = ({ label }) => <i>{label}</i>;
export const Twice = ({ children }) => <>{children}{children}</>;
export const Pass = ({ children }) => <Row>{children}</Row>;
export const Double = ({ children }) => <><Row key="a">{children}</Row><Row key="b">{children}</Row></>;
`;

const wrapper = `import { defineComponent } from "@mokly/mokly";
export default defineComponent({
  title: "Panel", description: "", slots: ["children"],
  propSchema: { type: "object", additionalProperties: false, properties: {} },
  render: ({ children }) => <section>{children}</section>,
});`;

/** The body of each screen, and the ids of its uses in their render order. */
const screens: Record<string, [body: string, ids: string[]]> = {
  chain: ["<Box><Box><Box>a</Box></Box></Box>", ["Box", "Box", "Box-2"]],
  siblings: [
    "<Box><Box><Box>a</Box><Box>b</Box></Box></Box>",
    ["Box", "Box", "Box-2", "Box-3"],
  ],
  keyed: [
    `<Box><Box><Box key="a">a</Box><Box key="b">b</Box></Box></Box>`,
    ["Box", "Box", "Box-a", "Box-b"],
  ],
  rows: [
    `<Box><div>{["x", "y"].map((label) => <Row key={label}><Icon label={label} /></Row>)}</div></Box>`,
    ["Box", "Row-x", "Icon", "Row-y", "Icon-2"],
  ],
  equal: [
    `<Box><div>{["x", "y"].map((row) => <Row key={row}><Icon /></Row>)}</div></Box>`,
    ["Box", "Row-x", "Icon", "Row-y"],
  ],
  forwarded: [
    "<Box><Pass><Icon label={1} /><Icon label={2} /></Pass></Box>",
    ["Box", "Pass", "Row", "Icon", "Icon-2"],
  ],
  placed: [
    "<Box><div><Icon label={1} /><Twice><Row><Icon label={2} /></Row></Twice></div></Box>",
    ["Box", "Icon", "Twice", "Row", "Icon-2"],
  ],
  forwardedTwice: [
    "<Box><Double><Icon label={1} /><Icon label={2} /></Double></Box>",
    ["Box", "Double", "Row-a", "Icon", "Icon-2", "Row-b"],
  ],
  wrappers: [
    `<Panel><Panel><Panel><Icon label={1} /></Panel><Panel><Icon label={2} /></Panel></Panel></Panel>`,
    ["Panel", "Panel", "Panel-2", "Icon", "Panel-3", "Icon-2"],
  ],
  equalWrappers: [
    `<Panel>{["x", "y"].map((row) => <Panel key={row}><Panel><Icon label={row} /></Panel></Panel>)}</Panel>`,
    ["Panel", "Panel-x", "Panel", "Icon", "Panel-y", "Icon-2"],
  ],
  mixed: [
    `<Panel><Box><Panel><Icon label={1} /></Panel><Box><Icon label={2} /></Box></Box></Panel>`,
    ["Panel", "Box", "Panel", "Icon", "Box-2", "Icon-2"],
  ],
};

for (const vite of [false, true])
  test(`${vite ? "Vite" : "esbuild"} gives the uses of nested slots their own ids`, async (context) => {
    const { root } = await viteFixture(context);
    const files = {
      "../mokly.config.json": JSON.stringify({
        compiler: vite ? "vite" : "mokly",
        roots: [{ dir: "usage" }],
      }),
      "ui.tsx": components,
      "Panel.mockup.tsx": wrapper,
      ...storyMetas("./ui.js", [
        "Box",
        "Row",
        "Icon",
        "Twice",
        "Pass",
        "Double",
      ]),
      ...Object.fromEntries(
        Object.entries(screens).map(([name, [body]]) => [
          `${name}.mockup.tsx`,
          `import { defineScreen } from "@mokly/mokly";
import panel from "./Panel.mockup.js";
import { Box, Double, Icon, Pass, Row, Twice } from "./ui.js";
const Panel = panel.Component;
export default defineScreen({ title: "${name}", description: "",
  render: () =>
${body} });`,
        ]),
      ),
    };
    for (const [file, source] of Object.entries(files))
      await write(root, path.join("usage", file), source);
    const { code, stderr } = await command(
      root,
      "build",
      ["--no-changes", "--out=.context/site"],
      "plain",
    ).result;
    assert.equal(code, 0, stderr);
    for (const [name, [body, ids]] of Object.entries(screens))
      await context.test(name, async () => {
        const { views } = await currentDetail(
          path.join(root, ".context/site"),
          name,
        );
        for (const { usage } of views) {
          assert.equal(usage.status, "ready");
          assert.deepEqual(
            usage.instances.map(({ id }) => id).sort(),
            ids.toSorted(),
          );
        }
        const warnings = stderr
          .split("\n")
          .filter((line) => line.includes(`entry "${name}":`));
        const numbered = ids.filter((id) => /[A-Z][a-z]+-\d$/u.test(id));
        assert.equal(warnings.length, numbered.length, warnings.join("\n"));
        for (const id of numbered) {
          const component = id.split("-")[0]!;
          const source = warnings
            .map((line) =>
              line.match(
                `component "${component}" instance "${id}" at "usage/${name}\\.mockup\\.tsx":7:(\\d+) has a numbered id`,
              ),
            )
            .find(Boolean);
          assert.ok(source, `${id}: ${warnings.join("\n")}`);
          assert.ok(
            body.slice(Number(source[1]) - 1).startsWith(`<${component}`),
          );
        }
      });
  });

test("a slot that a component places again with other inputs keeps its key", async (context) => {
  const views = {
    cloned: "<Box><Vary><Icon /></Vary></Box>",
    forwarded: "<Box><Forward><Icon /></Forward></Box>",
  };
  const fixture = await storyUseFixture(context, {
    "ui.tsx": `import { cloneElement } from "react";${components}
export const Vary = ({ children }) => <>{cloneElement(children, { label: 1 })}{cloneElement(children, { label: 2 })}</>;
export const Forward = ({ children }) => <>{children}<Row>{cloneElement(children, { label: 2 })}</Row></>;`,
    "screen.mockup.tsx": `import { defineScreen } from "@mokly/mokly";
import { Box, Forward, Icon, Vary } from "./ui.js";
const views = {${Object.entries(views).map(([name, body]) => `${name}: () => ${body}`)}};
export default defineScreen({ title: "Again", description: "", render: ({ view }) => views[view]() });`,
    ...storyMetas("./ui.js", ["Box", "Row", "Icon", "Vary", "Forward"]),
  });
  const compiled = await fixture.compile(false);
  for (const view of Object.keys(views)) {
    const { instances } = await compiled.screen({ view });
    const icons = instances.filter(
      ({ componentPath }) => componentPath === "Icon",
    );
    assert.deepEqual(
      icons.map(({ id }) => id),
      ["Icon", "Icon"],
    );
    assert.equal(new Set(icons.map(({ key }) => key)).size, 1);
    assert.equal(new Set(icons.map(({ propsKey }) => propsKey)).size, 2);
  }
});
