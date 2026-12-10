---
title: "Storybook stories"
description: "Use portable React stories as component entries with saved states."
section: "authoring"
order: 12
---

## Add a stories file

A root can match `*.stories.ts`, `*.stories.tsx`, `*.stories.js`, or
`*.stories.jsx`. Default root patterns include them.

Mokly first tries to resolve `@storybook/react` from the configuration
directory. If that fails, Mokly looks for it through the framework package
named in `main.*` in the Storybook folder of the story's part. For example, Mokly can use
the copy of `@storybook/react` that `@storybook/react-vite` provides. If you
install a direct copy later, it takes precedence. Storybook's loader resolves
imports in `main.*` as Node does. Mokly's `moduleResolution` aliases,
conditions, main fields, extensions, and loaders do not affect these imports.

```tsx
// specs/components/Button.stories.tsx
import type { Meta, StoryObj } from "@storybook/react";
import { Button } from "./button.js";

const meta = {
  title: "Controls/Button",
  component: Button,
  tags: ["forms"],
  parameters: {
    docs: { description: { component: "Buttons trigger actions." } },
  },
  args: { label: "Continue" },
  argTypes: {
    label: { name: "Button label", options: ["Continue", "Save"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
export const Default: StoryObj<typeof meta> = { args: { label: "Save" } };
export const Disabled: StoryObj<typeof meta> = {
  name: "Disabled button",
  args: { disabled: true },
};
```

The first included story in source order becomes the component entry's parent
page. Its data args supply the entry's props. Each other included story
renders as a variant at the entry path plus its export name. Under the default
`specs` root, `Default` renders at `components/Button`. `Disabled` renders at
`components/Button/Disabled`. Mokly does not repeat `Default` as a variant.

A stories file's path comes from its folders and its file name up to the
first dot. For example, `Button.compact.stories.tsx` gives the path segment
`Button`. See [Screen paths](/docs/authoring/screens/#screen-paths).

An `index.stories.tsx` file supplies its folder's own page. The component
appears first in that folder. If it is the only entry and the folder has no
`_folder.json` record, the component takes the folder's place in the tree.
Open story variants from the Browse tab's **Variants** list.

Mokly does not render a page for the meta itself, so the meta's `args` do not
need to be complete. The last segment of the meta's `title` gives the entry's
display title. It does not change the path. If the meta omits `title`, Mokly
uses the component's `displayName`, else its `name`, else the same file name
it uses for the path.

Each variant's title is its story's `name`, else its `storyName`, else
Storybook's start case of the export name. For example, `LargeButton` shows as
`Large Button`. Its slug stays `LargeButton`.

## Choose a Storybook folder

Each [part](/docs/authoring/config/#parts) of the catalogue has at most one
Storybook folder. Set `storybook` to select it. In a flat configuration, set it
at the top level. In a configuration with `parts`, set it in the part. Give a
folder path or an object such as `{ "config": ".storybook" }`. Mokly resolves
the path from the part's base folder.

Without `storybook`, a part uses `.storybook` in its base folder when that
folder exists. In a flat configuration, that is `.storybook` beside
`mokly.config.json`. Mokly does not look for `.storybook` in parent folders.

In a monorepo, give each package with its own Storybook its own part. Each
part's stories then get the preview of their own package. This example has an
app without a Storybook folder and a UI package with `packages/ui/.storybook`,
the default folder of its part.

```json
{
  "parts": [
    { "dir": "apps/site", "roots": [{ "dir": "src/mockups" }] },
    { "dir": "packages/ui", "roots": [{ "dir": "src", "path": "components" }] }
  ]
}
```

Two parts can name the same folder. They then share its preview and its
`main.*`. A part without a Storybook folder gives its stories no preview.

Mokly selects the first `preview.*` file in the folder using Storybook's
extension order. It checks `.js`, `.ts`, `.jsx`, `.tsx`, `.mjs`, `.mts`,
`.mtsx`, `.cjs`, `.cts`, then `.ctsx`.

To select files from Storybook's `stories` list, see
[Read stories from `main.*`](/docs/authoring/config/#read-stories-from-main).

Mokly turns off Storybook's telemetry, even if `main.*` or an environment
variable turns it on. When Mokly reads `main.*`, loads Storybook's setup, or
renders a story, Storybook writes no files, such as its cache in
`node_modules/.cache`.

### Use the Storybook Vite setup

With the Vite adapter, Mokly starts with the app's Vite config and adds
Storybook's Vite plugins. It runs Storybook's `viteFinal` hooks, including the
hook in `main.*` if you set one. Use a Storybook framework that builds with
Vite, such as `@storybook/react-vite`. Mokly's tests use one Storybook 10.6 release.
See [Enable the adapter](/docs/authoring/vite/#enable-the-adapter).

A part with a Storybook folder compiles its mockups, stories, and renderer
with this setup. The default `.storybook` folder counts. If Mokly cannot load a
folder's setup, the build fails and names the folder. To use the app's Vite
setup, return `app()` from the [optional setup file](/docs/authoring/vite/#choose-a-setup-file).

With several setups, each setup compiles the entries of its parts and their
imports with its own aliases, plugins, environment values, and preview mocks.
A part without a Storybook folder compiles with the Vite config of its base
folder, and no preview mocks apply to it. See
[Use the project setup](/docs/authoring/vite/#use-the-project-setup).

Set `STORYBOOK_*` values in `.env` files in the folder's parent directory.
For example, `packages/ui/.storybook` uses `packages/ui/.env`.
An `env` preset in `main.*` or an addon can add values.
Read a value by name, such as `import.meta.env.STORYBOOK_API_URL`.

### Style stories from the preview

Add a CSS import such as `import "./theme.css"` to the selected preview file.
Mokly bundles this CSS and links it only in documents for that folder's stories.

After any configured and component-declared stylesheets, a successful story
document links the available bundles in this order.

1. The stylesheet of the renderer of the story's part.
2. The selected preview's stylesheet.
3. The stories file's stylesheet.

So the CSS that a part's renderer imports, such as fonts and tokens, reaches
every story of the part, as it reaches the part's screens and components. A
renderer has a stylesheet only when it imports CSS.

The preview bundle leaves out files that the renderers of the parts with its
folder already deliver. The stories file's bundle leaves out files that the
renderer of its part delivers, and files that its preview already delivers.
Vite applies this rule only to stylesheets that JavaScript imports.
A CSS Module counts as delivered only when the earlier bundle scopes it under
the same path.
See [Imported styles in Vite](/docs/authoring/vite/#imported-styles).

With several setups under the Vite adapter, Mokly compiles the renderer
stylesheet of each part with the setup of that part. A story links the copy
from its own part's setup. This holds also for a part whose setup renders only
stories or HTML entries. A screen or component with no React content, such as
an HTML screen that uses only HTML components, links the renderer stylesheet
of its own part, from the setup of its part. The
[styles guide](/docs/authoring/styles/#import-css) gives the links of a screen
that uses the components of another part.

### Next.js fonts

With `@storybook/nextjs-vite` and the Vite adapter, stories and screens can
use `next/font/google` and `next/font/local`. Each font gives the font object
of your Storybook, with fields such as `className`, `style`, and `variable`.
Mokly names a local font from the repository path of each font file and from
the font options. So a local font gets the same class names and font family in
every checkout folder and on both sides of Changes. These names differ from
the names that your Storybook gives the font.

Mokly puts the font rules that a page uses in the head of that page. This
includes a font that a component uses only through its `style` object. Mokly
delivers each local font file as an
[imported asset](/docs/authoring/styles/#import-images-fonts-and-media).

Mokly gets the CSS of a Google font from Google Fonts, as Storybook does. So
Mokly needs the network to compile a story or screen that uses a Google font.
Each page that uses a Google font then loads its font files from Google. A
Mokly Cloud publication loads fonts only from its own origin, so it shows the
fallback font in place of a Google font.

## Link to your published Storybook

Add `url` to the part's `storybook` object to link to your published
Storybook. Keep the `config` path in the object. In a flat configuration, the
object sits at the top level.

```json
{
  "storybook": {
    "config": ".storybook",
    "url": "https://storybook.example.com/ui"
  }
}
```

Use an absolute `http:` or `https:` URL without a query, a fragment, or user
info. Mokly reports an invalid URL as `config-invalid` and names
`storybook.url`, or `parts[<index>].storybook.url` in a configuration with
`parts`.

The **Story** row in Details shows the story name on the parent page and
each variant. The parent page shows the first included story, such as
`Default` in the button example. Search by story name to find the page,
even if you leave `url` out.

When the story's part has a `url` and the story has a Storybook ID, the
**Storybook** row follows. Select **Open in Storybook** to open the same story in a new tab.
Mokly adds a trailing slash to the URL if needed, then appends `?path=/story/`
and the ID. With no title prefix, the `Disabled button` story above opens at
`https://storybook.example.com/ui/?path=/story/controls-button--disabled`.

Mokly follows Storybook's ID rules. It uses the first available value from
the meta `id`, the meta `title`, and Storybook's auto title. The first
matching `stories` item in the `main.*` of the part's folder gives the auto
title from the file path and adds any `titlePrefix` to either title. If the file has no
meta `id`, no meta `title`, and no matching `stories` item, Mokly leaves out
the link without a warning.

Mokly hides the link when Changes marks a page as added. The published
Storybook may not have that story yet. A changed page keeps its link.
A removed entry shows neither row.

Changing `url` updates the links without rendering the stories again.

## Story formats

Mokly reads three forms of Storybook's Component Story Format, or CSF:

- **CSF 2:** A default-export meta and function stories with static `args`.
- **CSF 3:** A default-export meta and story objects, as in the example above.
- **CSF Factories:** A meta from `preview.meta()` and stories from
  `meta.story()`, without a default export.

In a factories project, `.storybook/preview` uses `definePreview` from your
Storybook framework package, such as `@storybook/react-vite`:

```ts
// .storybook/preview.ts
import { definePreview } from "@storybook/react-vite";

export default definePreview({});
```

The same component entry can use CSF Factories:

```tsx
// specs/components/Button.stories.tsx
import preview from "../../.storybook/preview";
import { Button } from "./button.js";

const meta = preview.meta({
  title: "Controls/Button",
  component: Button,
  args: { label: "Continue" },
});

export const Default = meta.story({ args: { label: "Save" } });
export const Disabled = meta.story({ args: { disabled: true } });
```

Mokly gets the meta and preview of a factories file from its stories.
The preview's decorators wrap each story. An untitled factories meta uses the
same component and file name fallback.

## Tags and descriptions

Mokly adds its default tag, `mokly`, to Storybook's default `dev` and `test`
tags. Tags combine from the preview, the meta, and the story, in that order.
Mokly includes a story when its combined tags keep both `dev` and `mokly`.

`!dev` hides a story from both Storybook's sidebar and Mokly. Add `!mokly`
to leave a story out of the Mokly catalogue while keeping it in Storybook.

```tsx
export const StorybookOnly: StoryObj<typeof meta> = {
  tags: ["!mokly"],
  args: { label: "Preview only" },
};
```

Put either exclusion tag on the preview, meta, or story. A later tag can add
a removed tag again. Storybook's `includeStories` and `excludeStories` filters
also apply. A file with no included stories gives no entry and no warning.

Custom tags use lowercase kebab-case, such as `forms` or `empty-state`.
The entry gets the custom tags of its first included story in source order.
Each variant gets the custom tags of its own story. Search for `tag:forms` in
the catalogue to filter by that tag. See [Folders and tags](/docs/authoring/collections-and-tags/).

Mokly drops its own `mokly` tag and Storybook's built-in tags, such as `dev`,
`test`, `autodocs`, and `play-fn`. It also drops tags that do not match the tag
grammar, without a warning.

Set `parameters.docs.description.component` to a string for the entry's
description, as in the first example. Mokly uses the value from the first
included story. Each variant keeps that description.

## Props and controls

Each story starts with the data args that Storybook composes for it, including
shared args from the meta. A variant does not inherit props from the parent
page. In the example, `Default` sets `label` to `"Save"`. `Disabled` keeps
`"Continue"` from the meta.

Mokly infers one prop schema from all included stories. A top-level prop is
required only when every included story sets it. In the example, `label` is
required and `disabled` is optional.

`argTypes` supplies control hints such as options, number bounds and step,
a label, and help text. It does not supply a schema or change validation.

Each story keeps the meta's select choices and number bounds, even for an
entry prop that the story does not set. A story's own `argTypes` can override
these hints.

Mokly uses the story's composed `argTypes`, including the types Storybook
infers from arg values. A callback such as `onClick: fn()` stays outside the
data props and schema without a warning. It needs no annotation.

An arg with `control: false`, `table.disable: true`, an `action`, or a
function type also stays outside the data props and schema without a warning.
React element args and arrays of React elements do too. Their file values
remain available to the story. Other non-data args, such as a `Map`, still
give a `props-not-data` warning.

Mokly starts each render with exactly the data props it shows for that story.
If you unset an optional prop in `mokly serve`, the story renders without it.
Non-data args start with the values the file defines. As in Storybook's
preview, `argTypes.mapping` supplies mapped control values to the component
and `argTypes.if` omits args whose conditions are false.

## Use story components in screens

Mokly records a use when a screen, product component, or story renders the
`component` from a stories meta in JSX that Mokly compiles. The JSX type and
the meta's component match when either wraps the other through any number of
`memo` or `forwardRef` wrappers. Sibling wrappers such as `memo(Button)` and
`forwardRef(Button)` do not match. Use the same JSX as in the product.
A stories entry's own pages record only uses of other story components.
For a `defineComponent` wrapper, follow the [wrapper rules](/docs/authoring/components/#use-the-wrapper).

### Name repeated uses

Give each repeated use a `key` that is unique among its siblings.
For a stories entry at `components/button`, Mokly gives these uses the ids
`button-save` and `button-cancel`.

```tsx
// specs/profile/edit.mockup.tsx
import { defineScreen } from "@mokly/mokly";
import { Button } from "../components/button.js";

export const edit = defineScreen({
  title: "Edit profile",
  description: "Save or cancel profile edits.",
  relatedDocs: [],
  render: () => (
    <>
      <Button key="save" label="Save" />
      <Button key="cancel" label="Cancel" />
    </>
  ),
});
```

Without a usable `key`, Mokly tries `id`, `name`, `data-testid`, then
`aria-label` by default. Set `instanceNameProps` in `mokly.config.json` to
change the list. Mokly appends the first name it finds in lowercase
kebab-case to the last segment of the stories entry's path. Without a name,
Mokly uses the last segment alone.

If an id repeats in one input scope, Mokly adds the first free number from 2,
such as `button-2`. Each numbered use gives an `instance-numbered` warning.
`mokly build --strict` fails on this warning. Give the numbered use a `key`
that yields a unique id in that scope.

### Compare supplied content

By default, Mokly gives each element in `children` or another prop its own
slot. Changes compares each slot in the screen that supplied it. When every
supplied slot renders, Changes shows the component's own render edits once,
on its page.

Changes compares data props such as string children. It also compares the
type, `key`, and data props of each element you pass in. If `Tabs` reads a
tab's `title` prop, an edit to that title shows in the screen's comparison.
The recorded inputs omit function props.

If `Card` is a story component, Changes keeps this paragraph in the screen's
comparison.

```tsx
<Card>
  <p>Your changes are ready to save.</p>
</Card>
```

When a supplied element never renders in its slot, Changes compares the
whole output of that use on the screen. The component's own render edits
then show on each screen with such a use.

In this example, `Panel` reads `heading.props.children` and renders the text
in its own `<h2>`. It leaves the supplied `<strong>` unrendered.

```tsx
<Panel heading={<strong>Account settings</strong>} />
```

### Keep React element types

Mokly keeps the type of each component it compiles from your project. Define
the component at the top level of a module under a name or as a default export.
A check such as `child.type === Tab` then works as in the product.
`Children.toArray`, `Children.only`, Radix `asChild`, and string children also
work as in the product.

When Mokly creates content slots for supplied HTML elements or elements
from installed packages, it renders them through Mokly elements.
If your component checks the type of such a child, set
`parameters: { mokly: { contentSlots: false } }` on the component's meta.
The first included story's composed parameters set this field for the whole
entry. This disables content slots for uses of that entry. Mokly then omits
the Mokly elements that those slots would add. The component's page still
lists its uses. Changes compares its rendered output on each screen that
uses it.

A story component that Mokly cannot compile, such as one defined as an
object member, keeps its own Mokly element. If your component checks that
child's type, define the child's story component at the top level of a
project module. Give it a name or make it the default export.

Another story component can pass on a child that its own content slots wrap
in a Mokly element. The child can be a supplied HTML element or an element of
a component that Mokly cannot compile, such as one from an installed package.
If your component checks that child's type, set `contentSlots: false` on the
meta of the component that passes it on.

### JSX that records no use

These elements record no use at the call site.

- An element from a `createElement` call.
- JSX with a `key` after a spread. Put the `key` before the spread.
- JSX that an installed package ships compiled.
- An element whose JSX runtime replaces its type. Emotion does this to apply
  the `css` prop.

An element in the first three cases can still record a use as content of
another use.
Mokly must compile its story component and keep content slots enabled.

A class component with an explicit `ref` records no use. Mokly also records
no use if the instance's own `render` is already an accessor or a property
that Mokly can neither write to nor redefine.

With an explicit `ref`, a compiled `forwardRef` use has no record if it
shares that ref and equal props with another use. It also has no record if
other code changes its props before it renders.

These elements render normally. Their output stays in the comparison of the
screen or component that renders them.

When a `Suspense` boundary shows its fallback, the uses in the branch that it
replaces record nothing for that view. The component's page does not list
them for that view.

## Decorators and themes

Mokly uses Storybook's portable story composition. It applies the preview
annotations of each part's Storybook folder to the part's CSF 2 and CSF 3
stories. Storybook decorators wrap the story. The renderer of each part wraps
the part's React mockup screens and components. Stories use their Storybook
providers.

A decorator can read the globals `moklyViewport` and `moklyColorScheme` to
select a layout or product theme. Mokly creates a view of each included story
for every combination of viewport and enabled color scheme.

Use the `mokly` parameter to set Storybook globals for each view. The
`colorSchemes` field maps `light` or `dark` to an object of globals. The
`viewports` field maps `mobile` or `desktop` to an object of globals. Set
or override the parameter in the preview, the meta, or the story. Mokly
reads the composed parameters for each story.

Mokly starts with the story's composed globals and applies these values in
order. Later values win when they set the same global.

1. The mapped globals for the view's viewport.
2. The mapped globals for the view's color scheme.
3. The values of `moklyViewport` and `moklyColorScheme` for the view.

This preview's theme decorator reads `globals.theme`. It sets
`data-theme="dark"` on the story wrapper in dark views.

```tsx
// .storybook/preview.tsx
import type { Preview } from "@storybook/react";

const preview = {
  decorators: [
    (Story, { globals }) => (
      <div data-theme={globals.theme === "dark" ? "dark" : "light"}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    mokly: {
      colorSchemes: { dark: { theme: "dark" }, light: { theme: "light" } },
    },
  },
} satisfies Preview;

export default preview;
```

Mokly applies the valid mappings and ignores malformed values. Examples
include the unknown field `colourSchemes`, the unknown view name `tablet`,
and a string where the mapping expects a globals object. The build gives a
`storybook-parameter-ignored` warning that names the story page and the
ignored value's path. `mokly build --strict` fails on this warning.

Consumer JavaScript runs during static rendering. It does not run in the
catalogue's frames. Use data args and static component output for the states
you want to show.

## Loaders and hooks

Before each story render, Mokly runs the story's loaders and `beforeEach`
hooks. They get the same args as the render. These are the story's own
non-data args and exactly the data props the preview shows. When you edit a
prop in `mokly serve`, the loaders and hooks see the new value. When you unset
an optional prop, Mokly leaves it out of the args. If a loader or a
`beforeEach` hook changes the story's args, the decorators and the render
get the updated args, as in Storybook's preview.

The render receives the loader results through `loaded`. This story uses
`Button` and `meta` from the first example.

```tsx
export const Loaded: StoryObj<typeof meta> = {
  loaders: [async () => ({ label: "Ready" })],
  render: (args, { loaded }) => <Button {...args} label={loaded.label} />,
};
```

A `beforeEach` hook can return a cleanup function to undo its setup before
another story or screen renders. Mokly runs the cleanups once each, in reverse
order, at the end of the story render whose hooks returned them. It runs them
even if a loader, a hook, or the render fails. If a `beforeEach` cleanup
throws, it fails that render. Storybook's own preview runs a story's cleanups
when the next story loads.

Each render process keeps one active `beforeAll` setup at a time. The setup
belongs to a Storybook folder and a bundle generation, which is a compiled
set of stories. Mokly runs the preview's hook before the first story render
for that setup. Mokly runs the active setup's cleanup only when a story render
switches folders or bundle generations. It runs the cleanup before the
story's preview hook.

Mokly sets `moklyViewport` and `moklyColorScheme` before the loaders and hooks
run. Loaders and `beforeEach` hooks can read them from `context.globals`.

A loader, hook, `beforeAll` cleanup, or render that throws fails the current
render. If `beforeAll` throws, Mokly reuses that error for later story renders
that need the same folder and generation's setup. Mokly runs no `play`
function or `afterEach` hook.

Loaders and hooks run in Node during the static render.

## Mocks

Use `sb.mock()` in `preview.*` to mock an import with Storybook's merged Vite
setup. A mock applies to modules that Vite compiles with that setup,
including modules that mockups import.

```ts
// .storybook/preview.ts
import { sb } from "storybook/test";

sb.mock(import("../src/analytics.ts"), { spy: true });
```

To replace a local module, put a file with the same name in `__mocks__` beside
it. For this example, use `src/__mocks__/analytics.ts`. Without a replacement
file, `sb.mock()` uses an automock. Use `{ spy: true }` to keep the original
behavior and record calls. `clearAllMocks()` from `storybook/test` clears the
spies of every folder in the same render process.

Storybook cannot automock every module. For example, it cannot automock a
module that uses `export *`. Such a module runs without a mock, and no spy
records its calls. Use a replacement file in `__mocks__` for such a module.

For an installed package, pass its name to `sb.mock()`. The mock targets the
file Vite resolves for the server. Put a replacement for `my-package` in
`__mocks__/my-package.js` in the Vite root. Use a replacement file for a
CommonJS package. An automock or spy on a CommonJS package fails with
`bundle-failed`.

A mock cannot reach an import inside a package that Node loads directly.
Add the package that imports the mocked module to `ssr.noExternal` in the
[optional setup file](/docs/authoring/vite/#choose-a-setup-file) so Vite
compiles it.

Serve picks up new and edited replacement files for registered mocks.

If the optional setup file returns `app()`, Mokly ignores the folder's mocks
without a warning. If the adapter is off, Mokly gives a
`storybook-mock-without-vite` warning for each selected preview that calls
`sb.mock()`. A build or publish with `--strict` fails on this warning.

## When a story cannot render

If story composition, a loader, a hook, a cleanup, or the render throws while
Mokly renders a view, that view shows an error document. The build continues
with the other stories.

The error document names the story. It shows the failure reason with absolute
paths removed. It uses only its own styles. Its colors follow the view's light
or dark scheme.

The error document tells you to add `!mokly` to leave the story out of the
catalogue. See [Tags and descriptions](/docs/authoring/storybook/#tags-and-descriptions).

`mokly build` prints one `story-render-failed` warning for each failed view.
For example, a story that renders a portal into `document.body` gives this
warning:

```text
[mokly/warning] Portal/index.desktop.html: story "specs/Portal.stories.tsx#Portal" could not render; add the "!mokly" tag to leave it out: document is not defined
```

`mokly build --strict` and `mokly publish --strict` fail on this warning. A
render timeout or crash stops the build. An error in Mokly's own components
and helpers still stops the build. Invalid props for a `defineComponent`
wrapper are one example.

An error while Mokly reads the stories in a file stops the build with
`bundle-failed` before any views render. The fix depends on the code that
throws:

- When the composition of one story throws, for example its `args`, fix the
  story or add `!mokly` to its tags. Mokly does not compose a story that its
  tags leave out, and the tag keeps the story in Storybook.
- When the stories file, or a module that only it imports, cannot load on the
  server, fix that code. You can also leave the file out of the catalogue with
  the `exclude` glob of a [folder record](/docs/authoring/collections-and-tags/#give-a-folder-a-title-and-an-order).
  Storybook still shows the file.
- When the meta, the preview, or a module that several stories share throws,
  fix that code. A `!mokly` tag on one story does not skip it.

Use code that can render on the server without browser APIs such as `window`
or `document`.

In `mokly serve`, the story's frames show the error document. If rendering
edited props fails, the Props tab shows a failure alert.

In Changes, a failed view counts as a change if it rendered on the other
side. If the two error documents are equal, for example because the story
keeps its name and fails again with the same reason, Changes shows the view
as unchanged.
