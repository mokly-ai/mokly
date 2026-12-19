---
title: "Screens"
description: "Render a product screen from props for each viewport and color scheme."
section: "authoring"
order: 2
---

## Define a screen

Export one `defineScreen` result from an entry module. Use `render(props,
context)` to return the React content of a view.

```tsx
// specs/account/invoice.mockup.tsx
import { defineScreen } from "@mokly/mokly";

export default defineScreen({
  title: "Invoice",
  description: "One paid invoice.",
  relatedDocs: [],
  props: { state: "paid", lines: 3 },
  render: (props, context) => (
    <main data-viewport={context.viewport}>
      <h1>Invoice</h1>
      <p>
        {props.state}: {props.lines} lines
      </p>
    </main>
  ),
  variants: [
    { slug: "overdue", title: "Overdue", props: { state: "overdue" } },
  ],
});
```

Mokly calls this render for `mobile` and `desktop`, in each enabled color
scheme. The context contains `viewport` and `colorScheme`. A render can ignore
it. Providers and themes belong in your
[renderer](/docs/authoring/viewports-and-color-schemes/).

## Screen paths

With the default `specs` root, this screen has path `account/invoice`.
Its catalogue URL is `/view/account/invoice/`. The root, directories, and file
name determine the path. The file name ends at its first dot.
Set `slug` to replace the last segment. Set `path` to declare a complete path.
Set `movedFrom` to declare the complete path the entry had before a move.

A file named `index.mockup.tsx`, or a definition with `slug: "index"`, supplies
its folder's own page. Several definitions can share one module when their
slugs or declared paths differ. Each export contains one definition.
An array export is an error. Helper functions and ordinary React components
can share the module.

Mokly keeps rendered documents in memory. `build --out` writes the static
catalogue. Authored modules stay in your source tree.

## Props and schemas

Without `propSchema`, TypeScript derives the render's prop type from `props`.
A variant takes a `Partial` of that type. Mokly infers the runtime schema from
the own props and each variant's merged props. It excludes non-data values
with a `props-not-data` warning.

Declare `propSchema` when a prop needs a fixed type or a restricted set of
values. Write it `as const` so TypeScript derives the render type from it.

```tsx
import { defineScreen } from "@mokly/mokly";

export const invoice = defineScreen({
  title: "Invoice",
  description: "An invoice state.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["paid", "overdue"] } },
  } as const,
  props: { state: "paid" },
  render: (props) => <main>{props.state}</main>,
});
```

Props are plain data. A declared schema rejects unknown keys and invalid
values. Every object schema includes `additionalProperties: false`.
See [components](/docs/authoring/components/) for schemas, slots, and controls.

## Saved states

A variant declares `slug`, `title`, and `props`. Its props replace top-level
keys of the parent's props. Nested objects do not merge.
The example's overdue state has path `account/invoice/overdue` and keeps
`lines: 3`. It is a full screen entry with its own views and links.

A screen variant can override `description`, `tags`, `colorSchemes`,
`address`, `relatedDocs`, `useCasePaths`, and `movedFrom`.
An omitted list inherits from the parent, except `useCasePaths`, which defaults
to an empty list. A variant has no `path`, no render, and no nested variants.
The helper returns one definition that carries the saved states.

## Metadata

| Field                                 | Purpose                                             |
| ------------------------------------- | --------------------------------------------------- |
| `title`, `description`, `relatedDocs` | Explain the screen.                                 |
| `tags`                                | Classify it with unique lowercase kebab-case names. |
| `address`                             | Show an address in the Browse tab's Address row.    |
| `useCasePaths`                        | Name flows that include this screen.                |
| `colorSchemes`                        | Restrict the enabled schemes; include `light`.      |
| `controls`                            | Replace the controls derived from the schema.       |

Use `ScreenInput` or `satisfies ScreenInput` to check extra top-level fields
in your own wrappers. Fresh variant literals receive excess-key checks.
Runtime validation applies to JavaScript callers too.

## Stable scrolling regions

Give an inner scrolling region a stable `id` when an edit moves it or changes
its text. Use `data-mokly-scroll="account-activity"` when a product id does
not fit. Use the same unique lowercase kebab-case value in both versions.
Use `data-mokly-scroll="off"` to keep a region independent.

## Keep a render self-contained

Mokly keeps each rendered view until one of its inputs changes. The inputs of
a screen or component are the modules that its entry module imports, directly
or through other modules, the renderer of its part, the class names of their
CSS Modules, the paths and titles of the definitions they import, and the
`package.json` and `tsconfig.json` files beside them. An edit renders again only the views
whose inputs changed.

Let a render depend only on those imports, its props, its slots, and its
render context:

- Import a setup module, such as one that installs a date mock, from each
  entry module that needs it. A setup module that only another entry module
  imports does not reach the cached views of this one.
- Keep files, environment variables, the clock, and random values out of a
  render. A view that reads them can keep its first result across Serve
  restarts until one of its inputs changes. To refresh it, stop Serve, delete
  the Mokly cache, and start Serve again.

## Write an HTML screen

Save a `.screen.html` file inside a configured root. Start with YAML front
matter. Put the screen's HTML after the closing delimiter.

```html
---
title: Invoice
description: One paid invoice.
tags: [billing]
props: { status: paid, overdue: false }
variants:
  - slug: overdue
    title: Invoice, overdue
    props: { status: overdue, overdue: true }
---

<main>
  <h1 id="summary">Invoice: {{status}}</h1>
  <p mokly-if="$overdue">Payment is overdue.</p>
  <p mokly-viewport="mobile">Compact detail</p>
  <p mokly-viewport="desktop">Full detail</p>
  <a href="mock:account/billing">Back to billing</a>
</main>
```

With the default `specs` root, `specs/account/invoice.screen.html` has the
path `account/invoice`. Its variant has the path `account/invoice/overdue`.
The catalogue renders both entries at mobile and desktop. Each entry also
renders in the color schemes it enables.

## Name the screen

`title` is required. `description` defaults to an empty string. The front
matter can also contain these fields:

| Field                             | Use                                                     |
| --------------------------------- | ------------------------------------------------------- |
| `tags`                            | Unique lowercase kebab-case tags                        |
| `path`                            | A complete path that replaces the file-derived path     |
| `movedFrom`                       | The complete path before a move                         |
| `relatedDocs`                     | Related document paths or labels                        |
| `address`                         | The address shown in the Browse tab's Address row       |
| `useCasePaths`                    | Flows whose steps use this screen                       |
| `colorSchemes`                    | A subset of the catalogue schemes that includes `light` |
| `props`, `propSchema`, `variants` | Data, validation, and saved states                      |

A path segment uses letters, digits, hyphens, and underscores. Paths keep
their case. Two paths that differ only by case conflict. A file named
`index.screen.html` is its folder's own screen. Use a `path` override when
catalogue placement must differ from the source directory.

## Write the body as a template

The body after the front matter is a template. Mokly renders the template to
text with the props of the entry, and then reads that text as HTML. The
template language is MiniJinja, a form of Jinja. It has three forms:

- `{{ expr }}` prints a value, such as `{{ status }}` or `{{ user.name }}`.
- `{% ... %}` runs a statement, such as `if`, `for`, `set`, or `macro`.
- `{# ... #}` is a comment. It writes nothing.

Mokly HTML-escapes every printed value. There is no raw form: the `safe`
filter does not exist, and `{% autoescape %}` fails with `html-template`. A
value from `escape`, a macro, `caller()`, or a `set` block is already HTML.

- In an attribute value, such a value keeps its character references. Mokly
  escapes only its quote characters.
- In a raw-text element such as `<style>`, Mokly escapes only `&`, `<`, `>`,
  and `"` in a printed value. It first turns a value that is already HTML back
  into plain text.

One body renders every view of the entry. The template cannot read the
viewport or the color scheme. Use `mokly-viewport="mobile"` or `"desktop"` to
keep an element in one viewport only. `mokly-if="$name"` keeps an element only
when the boolean prop is true. The other attributes remain ordinary HTML. The
rendered screen body is a fragment. It does not contain `html`, `head`,
`body`, `base`, or `script`.

Read [Props and variants](/docs/authoring/props-and-variants/) for the values
that a body reads, the absent and undefined values, and saved states.

## Loop and branch

This screen prints a count, chooses a notice from a string prop, and repeats
one list item for each task:

```html
---
title: Tasks
props:
  status: open
  tasks:
    - { id: draft, title: Write the draft, done: true }
    - { id: review, title: Ask for review, done: false }
variants:
  - slug: closed
    title: Tasks, closed
    props: { status: closed }
  - slug: empty
    title: Tasks, empty
    props: { tasks: [] }
---

{% set count = tasks | length %}
<h1>{{ count }} {{ count | plural("task", "tasks") }}</h1>
{% if status == "closed" %}
<p class="notice">This list is closed.</p>
{% else %}
<p class="notice">New tasks go to the end of the list.</p>
{% endif %}
<ul>
  {% for task in tasks %}
  <li class="task{% if task.done %} task-done{% endif %}">{{ task.title }}</li>
  {% else %}
  <li>No tasks yet.</li>
  {% endfor %}
</ul>
```

The screen shows the heading `2 tasks`. The `empty` variant shows `0 tasks`
and the item `No tasks yet.`.

Mokly infers `status` as a string, so a typo such as `Closed` takes the
`else` branch. To accept only `open` and `closed`, declare
`status: { enum: [open, closed] }` in `propSchema`. A declared schema replaces
the inferred schema, so it must also declare `tasks`. Read
[Declare a closed schema](/docs/authoring/props-and-variants/#declare-a-closed-schema).

- `{% for item in list %}` repeats its content for each item. Its
  `{% else %}` part renders when the list is empty. A loop over an object
  visits the keys in sorted order.
- `{% if %}`, `{% elif %}`, and `{% else %}` choose one branch. Compare a
  prop with `==`, as in `status == "closed"`.
- `{% set name = expr %}` keeps a computed value for later expressions.
- `{% macro %}` defines a piece of markup that the body can call more than
  once. A macro is visible only in the body that defines it.
- The `plural` filter takes two words. It gives the first word when the
  value is 1 and the second word for every other value. It has no locale
  rules.
- MiniJinja's built-in filters and tests, such as `length`, `upper`, `join`,
  and `default`, are available.

A variant can take another branch of the body, so one file can draw a
different tree for each saved state.

## Write literal braces

`{{`, `{%`, and `{#` always open template syntax. This applies in text, in
attribute values, in comments, and inside `<style>` and `<title>`. An opening
that does not close fails with `html-template`.

To show a literal brace, write the character reference `&#123;` in its place,
as in `&#123;{ name }}`. A character reference never opens template syntax.
For a longer passage, put it between `{% raw %}` and `{% endraw %}`. Inside
`<style>`, use `{% raw %}`, because HTML does not decode a character reference
there.

## Know the limits of a body

- A body reads only its props. Equal props give equal rendered text.
- A body cannot load another template. `include`, `import`, and `extends`
  fail with `html-template`.
- No filter or function reads files, the clock, random values, or the
  environment.
- One render has a limit on the work that it does. The nesting of `if`,
  `for`, and macro calls has a depth limit. A render that passes either limit
  fails with `html-template`. A very large loop or a deep recursive macro can
  reach these limits.
- Mokly checks every branch, also a branch that no saved state takes. In the
  body of a file, an element such as `<script>` fails in every branch. A read
  of an undeclared name fails in every branch.
- Mokly checks duplicate attributes on the rendered text. Two branches can
  each write one `class`.
- Each error names the file, the line, and the column in your source, also
  when the rendered text causes the error.

Write markup that the HTML parser does not need to repair. Make sure that
the rendered text closes every element that it opens, in every combination of
branches. Do not put a component element directly inside a `<table>`, a
`<tbody>`, or a `<tr>`. Put it inside a `td`, a `th`, or a `caption`. Then the
tree of the screen is the tree that you wrote.

## Use shared components

A registered custom element renders its component. Attributes supply data.
Children supply declared slots.

```html
<ui-button label="Save" mokly-instance="save" to="account/saved">
  <strong>Save changes</strong>
</ui-button>
```

Use a `$name` attribute value to pass an object or array prop unchanged.
Use `$$` to escape a literal leading dollar. Read
[Components](/docs/authoring/components/) for registration and named slots.

A component element can be inside a loop. A `$` value also reads a loop
variable, so `row="$row"` passes each row object unchanged:

```html
<section class="rows">
  {% for row in rows %}
  <ui-task-row row="$row" mokly-instance="row-{{ row.id }}"></ui-task-row>
  {% endfor %}
</section>
```

`mokly-instance` takes its value from the loop data, so each row keeps its own
instance name when you reorder the rows. Without it, each row gets the same
name and Mokly adds a number with the `instance-numbered` warning. Read
[Keep instance names stable](/docs/authoring/components/#keep-instance-names-stable).

## Build and browse

```bash
npx mokly build --strict
npx mokly serve
```

A build validates every view. It fails on errors. Strict mode also fails on
warnings. Screen documents use
`static/mokly-generated/account/invoice/index.mobile.html` and
`index.desktop.html`; dark views add `.dark` before `.html`.

[Styles](/docs/authoring/styles/) explains stylesheet rules.
[Links](/docs/authoring/links/) explains portable catalogue destinations.
