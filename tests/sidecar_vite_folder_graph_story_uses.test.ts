import assert from "node:assert/strict";
import test from "node:test";

import type { EntryDetailV4 } from "../packages/model/dist/index.js";
import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { reactViteMain } from "./fixtures/storybook_vite.js";
import { consumer } from "./helpers/mokly_serve.js";
import { installBindings } from "./helpers/sidecar.js";
import { build, json } from "./helpers/static_changes.js";
import { withoutUsageMarkers } from "./helpers/story_use_render.js";

test("a Vite screen records another folder's story components by their declaring paths", async (context) => {
  const screen = "packages/ui/specs/story-uses.mockup.tsx";
  const tagStory = "packages/app/specs/tag.stories.tsx";
  const fixture = await folderGraphSidecar(context, {
    [appStory]: `import { Cards } from '../../../shared/cards';
      export default { component: Cards.Card }; export const Primary = {};`,
    [tagStory]: `import { Tag } from '../../../shared/cards';
      export default { component: Tag, parameters: { mokly: { contentSlots: false } } };
      export const Primary = {};`,
    [uiStory]: `import { Tag } from '../../../shared/cards';
      export default { component: Tag }; export const Primary = {};`,
    "shared/cards.tsx": `function Card({ children }, ref) {
        return <article ref={ref} data-folder={import.meta.env.STORYBOOK_PRESET}>{children}</article>;
      }
      export const Cards = { Card };
      export function Tag({ children }) { return <aside>{children}</aside>; }`,
    "shared/other-cards.tsx": `function Card({ children }) { return <section>{children}</section>; }
      export const Cards = { Card };`,
    [screen]: `import { Children, createRef, forwardRef, memo } from 'react';
      import { defineScreen } from '@mokly/mokly';
      import { Cards, Tag } from '../../../shared/cards';
      import { Cards as OtherCards } from '../../../shared/other-cards';
      const { Card } = Cards;
      const MemoCard = memo(Card);
      const RefCard = forwardRef(Card);
      function Keep({ type, children }) {
        return Children.toArray(children).filter(child => child.type === type);
      }
      export default defineScreen({ title: 'Uses cards', description: '', relatedDocs: [],
        render: () => <>
          <Keep type={Card}><Card key="use"><b key="label">Direct</b></Card></Keep>
          <Keep type={MemoCard}><MemoCard key="use"><b key="label">Memo</b></MemoCard></Keep>
          <Keep type={RefCard}><RefCard key="ref" ref={createRef()}><b key="label">Ref</b></RefCard></Keep>
          <OtherCards.Card><em>Other module</em></OtherCards.Card>
          <Tag><i>Earlier path</i></Tag>
        </> });`,
  });
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [screen],
    storiesFiles: [appStory, tagStory, uiStory],
    storybookFolders: { [appStory]: app, [tagStory]: app, [uiStory]: central },
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: { [screen]: central },
    },
  });
  const { sidecar } = fixture.worker;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  const handle = `${screen}#default`;
  const bindings = await installBindings(sidecar, generation, {
    [`${appStory}#default`]: { path: "library/card", title: "Card" },
    [`${tagStory}#default`]: { path: "a/tag", title: "Tag" },
    [`${uiStory}#default`]: { path: "z/tag", title: "Tag" },
  });
  const described = await sidecar.call<Definitions>("describe", { generation });
  const card = described.storyRegistrations?.find(
    ({ handle }) => handle === `${appStory}#default`,
  );
  assert.deepEqual(card?.modules[app], ["shared/cards.tsx"]);
  assert.deepEqual(card?.modules[central], ["shared/cards.tsx"]);
  const result = await sidecar.call<RenderResult>("renderScreen", {
    generation,
    handle,
    entry: bindings[handle],
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });

  assert.equal(
    withoutUsageMarkers(result.html),
    '<article data-folder="central-preset"><b>Direct</b></article>' +
      '<article data-folder="central-preset"><b>Memo</b></article>' +
      '<article data-folder="central-preset"><b>Ref</b></article>' +
      "<section><em>Other module</em></section><aside><i>Earlier path</i></aside>",
  );
  assert.deepEqual(
    result.instances.map(({ id, componentPath, numbered = false }) => [
      id,
      componentPath,
      numbered,
    ]),
    [
      ["card-use", "library/card", false],
      ["card-use-2", "library/card", true],
      ["card-ref", "library/card", false],
      ["tag", "a/tag", false],
    ],
  );
  const ids = new Map(result.instances.map(({ id, key }) => [key, id]));
  assert.deepEqual(
    result.slots.map(({ instanceKey, name, regionIds }) => [
      ids.get(instanceKey),
      name,
      regionIds.length,
    ]),
    [
      ["card-use", "children-label", 1],
      ["card-use-2", "children-label", 1],
      ["card-ref", "children-label", 1],
    ],
  );
});

test("a named Vite folder records a story use from the repository-root graph", async (context) => {
  const root = await consumer(context, {
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: { name: "vite", config: "mokly.vite.mts" },
      parts: [
        { roots: [{ dir: "stories" }], storybook: "." },
        { roots: [{ dir: "app/specs" }], storybook: "app/.storybook" },
      ],
    }),
    "mokly.vite.mts": `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ storybookFolder, storybook }) =>
        storybookFolder === import.meta.dirname ? { root: import.meta.dirname } : storybook());`,
    "main.ts": `export default { framework: '@storybook/react-vite', stories: ['./stories/*.stories.tsx'] };`,
    "app/.storybook/main.ts": reactViteMain,
    "badge.tsx": `export function Badge({ children }) { return <b>{children}</b>; }`,
    "stories/badge.stories.tsx": `import { Badge } from '../badge';
      export default { title: 'Badge', component: Badge }; export const Primary = {};`,
    "app/specs/consumer.mockup.tsx": `import { defineScreen } from '@mokly/mokly';
      import { Badge } from '../../badge';
      export default defineScreen({ title: 'Consumer', description: '', relatedDocs: [],
        render: () => <Badge key="example"><i>Content</i></Badge> });`,
  });
  const result = await build(
    root,
    ["--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  const detail = await json<EntryDetailV4>(
    result.output,
    "mokly-viewer/entries/consumer.json",
  );
  const usage = detail.views[0]?.usage;
  assert.equal(usage?.status, "ready");
  assert.deepEqual(
    usage.instances.map(({ id, componentId }) => [id, componentId]),
    [["badge-example", "badge"]],
  );
  assert.deepEqual(
    usage.slots.map(({ name }) => name),
    ["children-0"],
  );
});
