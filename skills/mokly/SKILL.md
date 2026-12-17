---
name: mokly
description: "Use when you set up Mokly, or write, change or check a Mokly screen, component, page, document, use case or the Mokly configuration: mokly.config.json, a .mockup.tsx, .screen.html, .component.html, .page.html or .use-case.yaml file, or a renderer module."
metadata:
  version: "0.30.0" # x-release-please-version
---

# Mokly

Mokly keeps mockups of an app as code in its repository, and serves them as a
catalogue at mobile and desktop width, in each colour scheme. This skill
describes the `@mokly/mokly` version that `metadata.version` names.

## Guides of this version

The docs site serves each guide as Markdown, such as
<https://mokly.ai/docs/authoring/screens.md>, and shows the newest version.
The installed package holds the guides of its own version in
`node_modules/@mokly/mokly/docs/guides/`: the link `/docs/authoring/screens/`
names `authoring/screens.md` there. When the two differ, follow the package.

## Set up

When the project has no `mokly.config.json`:

1. Run `npx @mokly/mokly init` in the folder of the app's `package.json`. In
   a repository with several packages, add the configuration path, such as
   `--config apps/web/mokly.config.json`.
2. Run the install command that `init` prints. It names the package manager
   of the lockfile.
3. Run the check that `init` prints, and fix each error until it passes.

`init` asks no question, and you can run it again. It never replaces a
configuration, a first screen, a script or an `@mokly/mokly` dependency that
exists. It replaces the copies of this skill and the Mokly block of
`AGENTS.md` with those of the running version, so a run after an upgrade
updates them. `--screen react` or `--screen html` selects the kind of the
first screen under `specs/`. That screen is an example: replace it with the
real screens. Guides: <https://mokly.ai/docs/start/set-up-with-an-agent.md>
and <https://mokly.ai/docs/cli/init.md>.

## Use the app's own code

A mockup shows the real product. In a React app, build it from the app's own
components, styles and providers. Do not copy a component, and do not draw
the app again in plain HTML. Before the first mockup, find in the app:

- the components of each screen, and how the app imports them;
- the providers that these components need, such as a theme, an i18n, a
  router or a data client provider;
- the global stylesheet, and the PostCSS or Vite setup that builds it.

Write a renderer module and name it in the `renderer` field. The renderer
wraps each React screen and component of its part. Import the global
stylesheet there, so that every entry links it.

```tsx
// specs/renderer.tsx
import type { RenderInput } from "@mokly/mokly";
import { ThemeProvider } from "../src/theme.js";
import "../src/styles/globals.css";

export default function render(input: RenderInput) {
  return <ThemeProvider mode={input.colorScheme}>{input.node}</ThemeProvider>;
}
```

Mokly renders each view one time in Node to static HTML. Effects, timers and
client data fetching do not run. Pass sample data through props or a provider.
Keep the clock, random values, environment variables and files out of renders.

When the app is plain HTML and CSS, write HTML entries:

- Link its global stylesheet with one `stylesheets` rule, such as
  `{ "match": "**", "stylesheets": ["styles/app.css"] }`. Do not copy its CSS.
- Put the shared page frame in one `.component.html` file with a `children`
  slot. Move the theme class or attribute of `body` to its root element.
- Copy the other markup of each page into a `.screen.html` file inside that
  frame. Keep the app's classes, and keep cards and other patterns as markup.
  Make each app link in that markup a `mock:` link to the linked page's mockup.
- When the dark palette needs a `body` attribute, such as `data-theme="dark"`,
  keep `colorSchemes` at `["light"]`. No HTML entry can set it for each scheme.

## Configure

`mokly.config.json` holds data only. `$schema` lets the editor check it.
Paths are relative to the configuration file, or to the `dir` of a part.

| Field              | Use                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `roots`            | The source folders, such as `[{ "dir": "specs" }]`. `path` adds a path prefix. The default is `specs`.                    |
| `renderer`         | The module that wraps React renders with the app's providers.                                                             |
| `stylesheets`      | Ordered rules `{ match, stylesheets, lightStylesheets, darkStylesheets }`. The first rule that matches the route applies. |
| `colorSchemes`     | `["light"]` by default. Add `"dark"` when the renderer or CSS can apply the app's dark theme. The list includes `light`.  |
| `postcss`          | A module that exports the app's PostCSS plugins, such as Tailwind, for the default compiler.                              |
| `compiler`         | `"vite"` compiles with the app's Vite setup. Use it when imports need Vite aliases or plugins. It needs Vite 8.           |
| `moduleResolution` | Aliases, conditions and loaders of the default compiler, which also follows the `paths` of `tsconfig.json`.               |
| `parts`            | One part for each product, such as an app and a component library, each with its own `dir`, roots and renderer.           |
| `repoRoot`         | The Git top level, when the configuration is in a subfolder.                                                              |

- Import the CSS of one component in its module. An HTML entry has no module,
  so give it CSS with a `stylesheets` rule. A page links its own CSS.
- With `dark`, pass `input.colorScheme` to the app's theme provider, or use
  `darkStylesheets`. Mokly sets `color-scheme` on the `html` element.

Guides: <https://mokly.ai/docs/authoring/config.md>,
<https://mokly.ai/docs/authoring/styles.md>,
<https://mokly.ai/docs/authoring/viewports-and-color-schemes.md> and
<https://mokly.ai/docs/authoring/vite.md>.

## Choose the entry kind

| File                                 | Kind            | Choose it for                                                   |
| ------------------------------------ | --------------- | --------------------------------------------------------------- |
| `.mockup.tsx` with `defineScreen`    | React screen    | a product screen of a React 19 app, built from its components   |
| `.mockup.tsx` with `defineComponent` | React component | a component with saved states, which screens use                |
| `.screen.html`                       | HTML screen     | a screen of an app without React                                |
| `.component.html`                    | HTML component  | an element that HTML screens use                                |
| `.page.html`, or `definePage`        | page            | one complete HTML document, such as a statement, with no states |
| `.md`                                | document        | notes and specs beside the screens                              |
| `.use-case.yaml`, or `defineUseCase` | use case        | an ordered flow through screens that exist                      |
| `.stories.tsx`                       | Storybook story | stories that exist, which Mokly shows as components             |

The default root reads every kind. Pages and documents:
<https://mokly.ai/docs/authoring/pages.md>.

## Paths

- A path comes from the root, the folders and the file name up to its first
  dot: `specs/billing/invoices.mockup.tsx` is `billing/invoices`, at
  `/view/billing/invoices/`. An `index` file or `README.md` is its folder page.
- `slug` replaces the last segment, and `path` sets a complete path. When you
  move an entry, set `movedFrom` to its old complete path.

## Write a React screen

```tsx
// specs/billing/invoices.mockup.tsx
import { defineScreen, MockLink } from "@mokly/mokly";
import { AppShell } from "../../src/components/app-shell.js";
import { InvoiceTable } from "../../src/billing/invoice-table.js";
import { sampleInvoices } from "./sample-invoices.js";

export default defineScreen({
  title: "Invoices",
  description: "The invoices of one account.",
  relatedDocs: ["docs/billing.md"],
  address: "/billing/invoices",
  props: { invoices: sampleInvoices, loading: false },
  render: (props, context) => (
    <AppShell compact={context.viewport === "mobile"}>
      <InvoiceTable invoices={props.invoices} loading={props.loading} />
      <MockLink to="./invoice">Open an invoice</MockLink>
    </AppShell>
  ),
  variants: [
    { slug: "empty", title: "No invoices", props: { invoices: [] } },
    { slug: "loading", title: "Loading", props: { loading: true } },
  ],
});
```

- `title`, `description` and `relatedDocs` are required. `address` is the
  URL that the screen shows.
- `props` hold plain JSON data, not a function, a React element or a class
  instance. Pass a key, such as `icon: "trash"`, and resolve it in the render.
- Wrap the header or navigation that repeats on every screen in
  `<ReviewIgnore id="app-shell">`, so that its changes do not mark each screen.

## Saved states

Show each state of a screen or a component, such as empty, loading, error or
a long list, as a variant, not as a second file with the same render.

- A variant has `slug`, `title` and `props`. Its path is the parent path and
  its slug, such as `billing/invoices/empty`. Its props replace the top-level
  keys of the parent props. Nested objects do not merge.
- A variant has no render and no variants. A state that needs another tree is
  a screen of its own.

Guide: <https://mokly.ai/docs/authoring/props-and-variants.md>.

## Register a component

```tsx
// src/components/button.mockup.tsx
import { defineComponent } from "@mokly/mokly";
import { Button } from "./button.js";

export const button = defineComponent({
  title: "Button",
  description: "The action of a form.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label"],
    properties: {
      label: { type: "string" },
      disabled: { type: "boolean" },
    },
  } as const,
  props: { label: "Save" },
  render: (props) => <Button disabled={props.disabled}>{props.label}</Button>,
  variants: [
    { slug: "disabled", title: "Disabled", props: { disabled: true } },
  ],
});
```

- `propSchema` is required, `as const`. Each object schema has
  `additionalProperties: false`. A schema has no defaults.
- To record where a component is used, render `<button.Component>` in a
  screen. Give each repeated use a unique kebab-case `moklyInstance`.
- `slots: ["children"]` declares props that take React content.
  `element: "app-button"` lets HTML entries use the component.
- A root such as `{ "dir": "src/components", "path": "components" }` keeps
  registrations beside the components. A file can match one root only.

Guides: <https://mokly.ai/docs/authoring/screens.md>,
<https://mokly.ai/docs/authoring/components.md> and
<https://mokly.ai/docs/authoring/storybook.md>.

## Write an HTML entry

```html
---
title: Invoice
description: One paid invoice.
props: { status: paid, overdue: false }
variants:
  - { slug: overdue, title: Overdue, props: { status: overdue, overdue: true } }
---

<main>
  <h1 id="summary">Invoice: {{status}}</h1>
  <p mokly-if="$overdue">Payment is overdue.</p>
  <app-button label="Pay" to="billing/pay"></app-button>
</main>
```

- The front matter holds `title`. The body is a fragment: no `html`, `head`,
  `body`, `base` or `script`.
- `{{name}}` inserts an escaped prop. `mokly-if="$name"` keeps an element
  when a boolean prop is true. `mokly-viewport="mobile"` keeps it on mobile.
- A component element takes kebab-case attributes. `$name` passes a prop
  with its type. A `.component.html` file declares `element`, `propSchema`
  and `slots`, and places `<slot>` elements in its body.

## Link entries

Link each action to the screen that it opens, so a person can click through.

- HTML and Markdown: `<a href="mock:billing/invoice#summary">`. A relative
  path, such as `mock:./invoice`, starts at the parent of the entry. An index
  entry starts at its own folder, and a variant at the base of its parent.
- A styled control: `to="billing/invoice"` and `fragment="summary"` on an
  `a`, `button`, `div` or `span`, or on a component element. `to` holds no
  `mock:` and no `#`.
- React: `<MockLink to="billing/invoice" fragment="summary">`. `to` also
  takes an imported definition. `mockLink("../invoice", "summary")` returns
  `"mock:../invoice#summary"` for an `href` prop of an app component.
- A link to a missing entry fails the build. A fragment names an id that
  each view of the destination has.

Guide: <https://mokly.ai/docs/authoring/links.md>.

## Related docs and use cases

- `relatedDocs` lists repository paths of the docs that explain an entry,
  such as `docs/billing.md`. A path to a Markdown document of the catalogue
  becomes a link. Other values show as labels. Write `[]` when no doc applies.
- A use case lists `steps`, each with a `screenPath` and an optional
  `title`. Each screen or variant that a step names lists the use case in
  `useCasePaths`. A step cannot name a page or a document.

Guide: <https://mokly.ai/docs/authoring/use-case-flows.md>.

## Check each change

1. After each change, run the `mokly:check` script with the package manager
   of the project, such as `npm run mokly:check`. Without that script, run
   `npx mokly build --strict --no-changes`. Git must ignore `mokly-static/`
   and `.mokly-export-reservations/`, which the check writes.
2. Read each error and warning, with its code and place. Fix the source.
3. Run the check again until it passes with no error and no warning.

Do not delete a mockup, a variant or a link to stop an error. Some codes:
`props-not-data` (a prop that is not plain data), `instance-numbered` (two
uses need different instance names), `html-unused-props` (a prop that the
body does not read) and `config-invalid` (the message names the field).
Guide: <https://mokly.ai/docs/cli/check.md>.

## Show the catalogue

Give the person the command that runs the `mokly` script with the package
manager of the project, such as `npm run mokly`, or `npx mokly serve`. It
serves the catalogue at port 4173 or the next free port, prints the URL and
watches the sources. It runs until the person stops it, so do not use it as a
check. Guide: <https://mokly.ai/docs/cli/serve.md>.
