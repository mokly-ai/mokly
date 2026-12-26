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
export const Slots = ({ left, right }) => <Box><div>{Object.entries({ left, right, again: left }).map(([name, slot]) => <Box key={name}><Row>{slot}</Row></Box>)}</div></Box>;
`;

const wrapper = `import { defineComponent } from "@mokly/mokly";
export default defineComponent({
  title: "Panel", description: "", slots: ["children"],
  propSchema: { type: "object", additionalProperties: false, properties: {} },
  render: ({ children }) => <section>{children}</section>,
});`;

const twoSlots = `import { defineComponent } from "@mokly/mokly";
import panel from "./Panel.mockup.js";
const Panel = panel.Component;
export default defineComponent({
  title: "Panels", description: "", slots: ["left", "right"],
  propSchema: { type: "object", additionalProperties: false, properties: {} },
  render: ({ left, right }) =>
    <Panel>{Object.entries({ none: undefined, left, right, again: left }).map(([name, slot]) => <Panel key={name}><Panel {...(slot && { children: slot })} /></Panel>)}</Panel>,
});`;

/** The body of each screen, and the id and the label of each use in it. */
const screens: Record<string, [body: string, uses: string[]]> = {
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
    ["Box", "Row-x", "Icon x", "Row-y", "Icon-2 y"],
  ],
  equal: [
    `<Box><div>{["x", "y"].map((row) => <Row key={row}><Icon /></Row>)}</div></Box>`,
    ["Box", "Row-x", "Icon", "Row-y"],
  ],
  forwarded: [
    "<Box><Pass><Icon label={1} /><Icon label={2} /></Pass></Box>",
    ["Box", "Pass", "Row", "Icon 1", "Icon-2 2"],
  ],
  placed: [
    "<Box><div><Icon label={1} /><Twice><Row><Icon label={2} /></Row></Twice></div></Box>",
    ["Box", "Icon 1", "Twice", "Row", "Icon-2 2"],
  ],
  forwardedTwice: [
    "<Box><Double><Icon label={1} /><Icon label={2} /></Double></Box>",
    ["Box", "Double", "Row-a", "Icon 1", "Icon-2 2", "Row-b"],
  ],
  wrappers: [
    `<Panel><Panel><Panel><Icon label={1} /></Panel><Panel><Icon label={2} /></Panel></Panel></Panel>`,
    ["Panel", "Panel", "Panel-2", "Icon 1", "Panel-3", "Icon-2 2"],
  ],
  equalWrappers: [
    `<Panel>{["x", "y"].map((row) => <Panel key={row}><Panel><Icon label={row} /></Panel></Panel>)}</Panel>`,
    ["Panel", "Panel-x", "Panel", "Icon x", "Panel-y", "Icon-2 y"],
  ],
  mixed: [
    `<Panel><Box><Panel><Icon label={1} /></Panel><Box><Icon label={2} /></Box></Box></Panel>`,
    ["Panel", "Box", "Panel", "Icon 1", "Box-2", "Icon-2 2"],
  ],
  placedAgain: [
    `<Box><div>{[[1], [2, 1]].map((labels, row) => <Twice key={row}><Row>{createElement("b", null, ...labels.map((label) => <Icon label={label} />))}</Row></Twice>)}</div></Box>`,
    ["Box", "Twice-0", "Row", "Icon 1", "Twice-1", "Row-2", "Icon-2 2"],
  ],
  equalInOneSlot: [
    `<Box><div>{[[1, 2], [1, 1]].map((labels, row) => <Row key={row}>{createElement("b", null, ...labels.map((label) => <Icon label={label} />))}</Row>)}</div></Box>`,
    ["Box", "Row-0", "Icon 1", "Icon-2 2", "Row-1", "Icon-3 1"],
  ],
  changedAfterItsUse: [
    `(() => { const rows = [{ size: 1 }, { size: 1 }]; const Change = () => { rows[0].size = 2; return null; };
  return <Box><div>{rows.map((row, index) => <Row key={index}><Icon data={row} />{index === 0 && <Change />}</Row>)}</div></Box>; })()`,
    ["Box", "Row-0", "Icon", "Row-1"],
  ],
  equalFromTwoTags: [
    `<Box><div><Row key="a"><Icon label={1} /></Row><Row key="b"><Icon label={1} /></Row></div></Box>`,
    ["Box", "Row-a", "Icon 1", "Row-b", "Icon-2 1"],
  ],
  sources: [
    "<Slots left={<b>a</b>} right={<b>a</b>} />",
    ["Slots", "Box", "Box-left", "Row", "Box-right", "Row-2", "Box-again"],
  ],
  wrapperSources: [
    "<Panels left={<b>a</b>} right={<b>a</b>} />",
    [
      "Panels",
      "Panel",
      "Panel-none",
      "Panel",
      "Panel-left",
      "Panel-right",
      "Panel-2",
      "Panel-again",
    ],
  ],
};

for (const vite of [false, true])
  test(`${vite ? "Vite" : "esbuild"} gives the uses of nested slots their own ids`, async (context) => {
    const { root } = await viteFixture(context);
    const files: Record<string, string> = {
      "../mokly.config.json": JSON.stringify({
        compiler: vite ? "vite" : "mokly",
        roots: [{ dir: "usage" }],
      }),
      "ui.tsx": components,
      "Panel.mockup.tsx": wrapper,
      "Panels.mockup.tsx": twoSlots,
      ...storyMetas("./ui.js", [
        "Box",
        "Row",
        "Icon",
        "Twice",
        "Pass",
        "Double",
        "Slots",
      ]),
      ...Object.fromEntries(
        Object.entries(screens).map(([name, [body]]) => [
          `${name}.mockup.tsx`,
          `import { defineScreen } from "@mokly/mokly"; import { createElement } from "react";
import panel from "./Panel.mockup.js"; import panels from "./Panels.mockup.js";
import { Box, Double, Icon, Pass, Row, Slots, Twice } from "./ui.js";
const Panel = panel.Component; const Panels = panels.Component;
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
    for (const [name, [, uses]] of Object.entries(screens))
      await context.test(name, async () => {
        const { views } = await currentDetail(
          path.join(root, ".context/site"),
          name,
        );
        for (const { usage } of views) {
          assert.equal(usage.status, "ready");
          assert.deepEqual(
            usage.instances
              .map(({ id, props }) =>
                [id, ...(props.label ? [props.label[1]] : [])].join(" "),
              )
              .toSorted(),
            uses.toSorted(),
          );
        }
        const warnings = stderr
          .split("\n")
          .filter((line) => line.includes(`entry "${name}":`))
          .map((line) => {
            const [, component, id, file, row, column] =
              /component "(\w+)" instance "([\w-]+)" at "usage\/([\w.]+)":(\d+):(\d+) has a numbered id/u.exec(
                line,
              )!;
            const source = files[file!]!.split("\n")[Number(row) - 1]!;
            assert.ok(
              source.slice(Number(column) - 1).startsWith(`<${component}`),
              line,
            );
            return id;
          });
        assert.deepEqual(
          warnings.toSorted(),
          uses
            .map((use) => use.split(" ")[0]!)
            .filter((id) => /^[A-Z][a-z]+-[2-9]$/u.test(id))
            .toSorted(),
        );
      });
  });

test("a slot that a component places again with other inputs keeps its key", async (context) => {
  const views = {
    cloned: "<Box><Vary><Icon /></Vary></Box>",
    forwarded: "<Box><Forward><Icon /></Forward></Box>",
  };
  const fixture = await storyUseFixture(context, {
    "Panel.mockup.tsx": wrapper,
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
