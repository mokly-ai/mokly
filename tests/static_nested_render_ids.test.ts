import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { viteFixture } from "./fixtures/vite/support.js";
import { currentDetail } from "./helpers/detail_files.js";
import { write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";
import { storyMetas } from "./helpers/story_use_render.js";

const cases = `
import { createContext, useContext } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent } from "@mokly/mokly";

const schema = (properties) => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });
export const badge = defineComponent({ path: "badge", title: "Badge", description: "", props: { label: "" },
  propSchema: schema({ label: { type: "string" } }), render: ({ label }) => <b>{label}</b> });
export const card = defineComponent({ path: "card", title: "Card", description: "", props: {}, slots: ["children"],
  propSchema: schema({}), render: ({ children }) => <section>{children}</section> });
export const twice = defineComponent({ path: "twice", title: "Twice", description: "", props: {}, slots: ["children"],
  propSchema: schema({}), render: ({ children }) => <><Nested>{children}</Nested>{children}</> });
export const themed = defineComponent({ path: "themed", title: "Themed", description: "", props: {},
  propSchema: schema({}), render: () => <Theme /> });
/** Render the slot in a nested render of each theme, and show only some of them. */
export const themes = defineComponent({ path: "themes", title: "Themes", description: "", props: { shown: [] }, slots: ["children"],
  propSchema: schema({ shown: { type: "array", items: { type: "string" } } }),
  render: ({ children, shown }) => <>{["one", "two"].map((name) => {
    const markup = renderToStaticMarkup(<Dark value={name}>{children}</Dark>);
    return shown.includes(name) && <div key={name} dangerouslySetInnerHTML={{ __html: markup }} />;
  })}{shown.length === 1 && children}</> });
const theme = createContext("light");
export const Dark = theme.Provider;
export const Theme = () => <badge.Component label={useContext(theme)} />;
export const Text = ({ children }) => { renderToStaticMarkup(<>{children}</>); return null; };
export const Nested = ({ children }) =>
  <div dangerouslySetInnerHTML={{ __html: renderToStaticMarkup(<>{children}</>) }} />;
`;

/**
 * The body of each screen, and the id and the label of each use in it. A mark
 * follows the id of each use that gives the `instance-numbered` warning.
 */
const screens: Record<string, [body: string, uses: string[]]> = {
  "nested-first": [
    `<><Nested><Badge label="N" /></Nested><Badge label="O" /></>`,
    ["badge N", "badge-2! O"],
  ],
  "nested-last": [
    `<><Badge label="O" /><Nested><Badge label="N" /></Nested></>`,
    ["badge O", "badge-2! N"],
  ],
  "two-nested": [
    `<><Badge label="O" /><Nested><Badge label="N" /></Nested><Nested><Badge label="M" /></Nested></>`,
    ["badge O", "badge-2! N", "badge-3! M"],
  ],
  equal: [
    `(() => { const Same = () => <Badge label="S" />; return <><Same /><Nested><Same /></Nested></>; })()`,
    ["badge S"],
  ],
  "text-first": [
    `<><Text><Badge label="N" /></Text><Badge label="O" /></>`,
    ["badge-2 O"],
  ],
  "text-last": [
    `<><Badge label="O" /><Text><Badge label="N" /></Text></>`,
    ["badge O"],
  ],
  "text-and-name": [
    `<><Text><Badge label="N" /></Text><Badge label="O" /><Badge moklyInstance="badge-2" label="P" /></>`,
    ["badge-2 O", "badge-2-2 P"],
  ],
  "text-and-two": [
    `<><Text><Badge label="N" /></Text><Badge label="O" /><Badge label="P" /></>`,
    ["badge-2 O", "badge-3! P"],
  ],
  slot: [
    `<Card><Nested><Badge label="N" /></Nested><Badge label="O" /></Card>`,
    ["badge N", "badge O", "card"],
  ],
  "slot-in-both": [
    `<Dark value="dark"><Twice><Theme /></Twice></Dark>`,
    ["badge light", "badge-2! dark", "twice"],
  ],
  "slot-in-two-nested": [
    `<Themes shown={["one", "two"]}><Theme /></Themes>`,
    ["badge one", "badge-2! two", "themes"],
  ],
  "slot-first-dropped": [
    `<Dark value="two"><Themes shown={["two"]}><Theme /></Themes></Dark>`,
    ["badge-2 two", "themes"],
  ],
  "wrapper-in-both": [
    `<Dark value="dark"><Twice><Themed /></Twice></Dark>`,
    ["badge light", "badge-2! dark", "themed", "twice"],
  ],
  "story-use": [
    `<><Nested><Badge moklyInstance="icon" label="N" /></Nested><Icon label="O" /></>`,
    ["icon N", "icon-2! O"],
  ],
};

for (const vite of [false, true])
  test(`${vite ? "Vite" : "esbuild"} gives nested uses and other uses their own ids`, async (context) => {
    const { root } = await viteFixture(context);
    const files: Record<string, string> = {
      "../mokly.config.json": JSON.stringify({
        compiler: vite ? "vite" : "mokly",
        roots: [{ dir: "usage" }],
      }),
      "cases.tsx": cases,
      "components.mockup.tsx": `export { badge, card, themed, themes, twice } from "./cases.js";`,
      "ui.tsx": `export const icon = ({ label }) => <i>{label}</i>;`,
      ...storyMetas("./ui.js", ["icon"]),
      ...Object.fromEntries(
        Object.entries(screens).map(([name, [body]]) => [
          `${name}.mockup.tsx`,
          `import { defineScreen } from "@mokly/mokly";
import { badge, card, Dark, Nested, Text, Theme, themed, themes, twice } from "./cases.js";
import { icon as Icon } from "./ui.js";
const Badge = badge.Component; const Card = card.Component;
const Themed = themed.Component; const Themes = themes.Component; const Twice = twice.Component;
export default defineScreen({ title: "${name}", description: "", render: () => ${body} });`,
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
        const warned = new Set(
          stderr
            .split("\n")
            .filter((line) => line.includes(`entry "${name}":`))
            .map(
              (line) =>
                / instance "([\w-]+)" at .* has a numbered id/u.exec(line)![1],
            ),
        );
        const { views } = await currentDetail(
          path.join(root, ".context/site"),
          name,
        );
        for (const { usage } of views) {
          assert.equal(usage.status, "ready");
          assert.deepEqual(
            usage.instances
              .map(({ id, props }) =>
                [
                  warned.has(id) ? `${id}!` : id,
                  ...(props.label ? [props.label[1]] : []),
                ].join(" "),
              )
              .toSorted(),
            uses.toSorted(),
          );
        }
      });
  });
