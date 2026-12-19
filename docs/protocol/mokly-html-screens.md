# HTML Screens, Pages, And Use Cases

Status: A parser repair of a rendered body does not fail with `html-repair` yet, and discovery still gives the `html-foster-parented` warning for a component element that the parser would move out of an authored body. Milestone 5 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-5-exact-locations-and-output-checks`, in `mokly-ai/mokly-cloud`) builds both.

## File Kinds Without JavaScript

| Kind      | File suffix       | Body                                              |
| --------- | ----------------- | ------------------------------------------------- |
| screen    | `.screen.html`    | an HTML fragment rendered at both viewports       |
| component | `.component.html` | see [HTML components](./mokly-html-components.md) |
| page      | `.page.html`      | one complete HTML document, no viewport variants  |
| use case  | `.use-case.yaml`  | ordered steps that reference existing screens     |
| document  | `.md`             | see [Markdown documents](./mokly-documents.md)    |

The [default root globs](./mokly-root-discovery.md#root-fields) include these
suffixes. The [path contract](./mokly-paths.md)
derives paths from each file's root and removes the suffix before deriving its
slug. HTML and YAML sources are protected from public delivery, watched, and never bundled.

## Front Matter

A screen, component, or page file starts with a front matter block: a first
line of exactly `---`, YAML, and a closing line of exactly `---`, after an
optional byte-order mark. LF and CRLF line endings are accepted. The YAML
follows the [front matter YAML rules](./mokly-front-matter-yaml.md). A use
case file is one YAML document with the same keys and no body. Front matter
is required because `title` is required; a missing block fails with
`html-front-matter`.

| Key            | Type             | Meaning                                                                                           |
| -------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| `title`        | string, required | entry title                                                                                       |
| `description`  | string           | defaults to the empty string                                                                      |
| `tags`         | string list      | kebab-case tags, unique, authored order kept                                                      |
| `path`         | string           | declared complete path replacing the derived one                                                  |
| `movedFrom`    | string           | previous complete path for the [move contract](./mokly-moves.md)                                  |
| `relatedDocs`  | string list      | related document links                                                                            |
| `address`      | string           | screens: the address that the Address row of the Browse tab's Details shows                       |
| `useCasePaths` | string list      | screens: use cases the screen belongs to                                                          |
| `colorSchemes` | string list      | screens and components: non-empty subset including `light`                                        |
| `propSchema`   | map              | a JSON Schema object under the prop schema profile; optional for screens, required for components |
| `props`        | map              | screens and components: the entry's own prop values                                               |
| `variants`     | list             | screens and components: see Variants                                                              |
| `steps`        | list             | use cases: `{ screenPath, title?, description? }` in order                                        |

An unknown key fails with `unknown field <field>`. Keys that do not apply to
a kind are unknown for that kind. A [removed field](./mokly-authoring.md#removed-fields) is not unknown: it gives the `removed-field` warning. A prop name matches
`^[A-Za-z][A-Za-z0-9_-]*$`; a prop that no expression of the body reads, under
the [template checks](./mokly-html-templates.md#checks), is the
`html-unused-props` warning. Props, schema inference, and variants follow the
[entry props contract](./mokly-entry-props.md).

## Screen Body

The body after the closing `---` is a [template](./mokly-html-templates.md)
that renders to an HTML fragment. The core parses the rendered text with the
HTML fragment algorithm, with `body` as the context element. Raw HTML elements
pass through unchanged. `script`, `html`, `head`, `body`, and `base` elements fail
with `html-element`, under the [document safety](./mokly-document-safety.md)
script policy. One body renders both viewports; an element with
`mokly-viewport="mobile"` or `mokly-viewport="desktop"` is kept in that
viewport only and removed from the other. An element with `mokly-if="$path"`
reads the [value path](./mokly-html-templates.md#value-paths); it is kept when
the value is true and removed when it is false or absent. Every other
attribute is ordinary HTML and is never interpreted. A component body uses
the same template language with its own props and adds slot placeholders under the [HTML components contract](./mokly-html-components.md#body).
Checks and warnings read each body in the parser's text modes, with scripting disabled, so raw text holds no elements.

A literal hyphenated tag name resolves against the component registry. Its name
comes from the `element` of an HTML component or JavaScript component; the
sidecar `describe` call reports JavaScript names. An unknown hyphenated name
fails with `html-element` because plain rendering would lose the component.
Every `mokly-` name is reserved: `mokly-ignore` and `mokly-ignore-scope` are
defined below, `mokly-slot` belongs to the [render sidecar](./mokly-sidecar-fragments.md#slots-for-javascript-components), and any other `mokly-` name fails with `html-element`.
Another hyphenated name that template syntax writes or continues fails with
`html-element` under the [template checks](./mokly-html-templates.md#checks).
Decision by Cal on 2026-12-19: only a literal registered tag name calls a
component, so every stage shares one test. Computed calls were rejected,
because planning cannot see them before a render.

## Component Elements

- An attribute name is kebab-case and maps to the camelCase prop key. The
  value is coerced through the component's prop schema: `string` takes the
  text; `boolean` accepts an empty value, `true`, or `false`; `number` and
  `integer` accept a JSON number; `null` accepts `null`; `enum`, `const`, and
  `oneOf` accept the text equal to the string form of exactly one value; a
  `type` list or `anyOf` takes the first member that accepts. Array and object
  props need a value path.
- A value that is exactly `$path` passes the value of the
  [value path](./mokly-html-templates.md#value-paths) unchanged for any prop
  type, also `false`, `null`, an array, and an object; `$$` escapes a literal
  leading dollar. The absent value omits the attribute, so the component
  receives no value. Schema validation runs after substitution and reports
  the component and the property path.
- `to`, `fragment`, `slot`, `mokly-instance`, `mokly-viewport`, and `mokly-if`
  are reserved on component elements and never reach props. Registering an
  `element` whose schema declares `to`, `fragment`, `slot`, `moklyViewport`, or
  `moklyIf` fails.
- Element children fill the `children` slot; a child with `slot="name"` fills
  that named slot. Several children can fill one slot, in document order.
  Content for a slot the component does not declare fails with `html-slot`.
- `mokly-instance` names the instance for comparison and inspection, under
  the [instance contract](./mokly-instances.md); it defaults to the slug rule.
- A component element that the parser moves out of the rendered body, such as
  one directly in a table, fails with `html-repair`. HTML5 parsing of the
  composed document can still move a component's output, such as blocks in
  `p` and nested anchors. Mokly uses the re-parsed browser tree.
  `html-foster-parented` names the component and parent. Split instance, slot,
  and ignore regions lose their regions; their nodes belong to the enclosing
  region, and ignored content then compares normally. Use a parent that permits
  the output, such as `td`, `th`, or `caption` in tables.

## Links And Markers

Authored comments starting with `mokly-` after leading whitespace are removed
without an error. Served documents reserve this prefix for package markers.
Ordinary comments remain content. Composed `href` and `src` follow the
[URL policy](./mokly-document-safety.md#url-policy), which rejects `data:`
and protocol-relative `//` URLs.

- `href="mock:<path>[#fragment]"` on an anchor is rewritten after render under
  the [navigation contract](./mokly-navigation.md).
- `to="<path>"`, with an optional `fragment`, on a component element or on a
  raw `a`, `button`, `div`, or `span` makes that element a catalogue link
  control under the [link control contract](./mokly-link-controls.md), with
  the same root, tier, and fragment rules as `MockLink asChild`.
- `<mokly-ignore id="…" material-key="…">` marks a Review-ignore region and
  `<mokly-ignore-scope enabled="true|false">` a scope, with the semantics of
  `ReviewIgnore` and `ReviewIgnoreScope`. An ignore region becomes an ignored
  region under the [comparison contract](./mokly-comparison.md). Scopes leave
  nothing in the output. Disabled scopes suppress their ignore regions, and
  the innermost scope wins. Components inherit that state and nest their own
  scopes inside it. Slot content takes the state at its placeholder.

Ignore ids use lowercase kebab-case. `mokly-ignore` accepts `id` and
`material-key`; `mokly-ignore-scope` accepts `enabled`. Both accept `mokly-if`
and `mokly-viewport`. Invalid ids fail with `html-element`. Unknown attributes
warn once per shared body and attribute. Their values are not evaluated and do not enter document keys.
When several wrappers carry the same unknown attribute, its warning names the wrapper whose start tag comes first in the HTML text. This rule applies also when HTML parsing moves a wrapper.
A page callback document is the HTML that a JavaScript `definePage` callback returns. Unknown attributes on its wrappers warn in the same way, once per page document and attribute, with the page's `entry` subject and the message of an authored body.
The core reports these warnings, also when the document then fails another check. Leaving callback documents without these warnings was rejected, because a misspelled wrapper attribute would then pass without a message.
Strict builds fail. The reserved navigation names `data-mokly-link` and `data-mokly-link-control…` are not unknown attributes: a body or callback output that supplies one fails, and a saved slot warns that the name is rejected.
In referenced authored HTML files and `srcdoc` values, elements named `mokly-ignore` or `mokly-ignore-scope` keep every attribute for resource and style checks.
The [public closure](./mokly-public-closure.md) and Changes never see unknown attributes on wrappers in authored bodies or in sidecar output.

## Variants

A screen `variants` entry declares `slug` and `title` and may declare
`description`, `tags`, `colorSchemes`, `address`, `relatedDocs`,
`useCasePaths`, `movedFrom`, and `props`. A [removed field](./mokly-authoring.md#removed-fields) gives the `removed-field` warning. A variant `props`
map replaces matching top-level keys and never deep merges, under the
[entry props contract](./mokly-entry-props.md). Metadata inheritance follows the
[variant contract](./mokly-variants.md). The body is shared: a variant changes
what it shows through the props that the body reads, also when a branch of
the body draws another tree.

## Pages And Use Cases

A page body is one complete document starting with `<!doctype html>`. It may
use component elements, links, and markers like a screen, and it renders once,
with no viewport or colour-scheme variants, under the
[page contract](./mokly-pages.md). A use case file carries the front matter
keys and `steps`; each step's `screenPath` must name an existing screen,
including a variant.

## Rendering

HTML components render as templates and then by slot filling, recursively.
JavaScript components render through the [sidecar](./mokly-sidecar.md), with
slot placeholders that report their scope state. The
[rendering contract](./mokly-rendering.md) owns document composition and
assembly. Rendering writes nothing to the repository. Serve, `build`,
Changes, and publish use the same rendering. The
[sidecar start rules](./mokly-sidecar-pool.md#sidecar-pool) say when a
catalogue starts a sidecar.

## Diagnostics

| Code                    | Meaning                                                                                                                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `html-front-matter`     | missing block, YAML error, unknown or invalid key                                                                                                                                                                                  |
| `html-element`          | forbidden element, unknown hyphenated element, hyphenated element name that template syntax writes, component cycle                                                                                                                |
| `html-attribute`        | a value the prop schema rejects, or a reserved prop name                                                                                                                                                                           |
| `html-props`            | a read of an undeclared name, a path that the prop schema does not have, printing an array or a map, a `mokly-if` value that is not a value path or not a boolean, or a value path that is undefined or has no JSON form at render |
| `html-template`         | a template syntax error, a forbidden construct, a render failure, or a passed render limit                                                                                                                                         |
| `html-repair`           | the HTML parser repaired the rendered text of a body                                                                                                                                                                               |
| `html-slot`             | content for an undeclared slot, or an unrendered placeholder                                                                                                                                                                       |
| `html-unused-props`     | warning: a prop that no expression of the body reads                                                                                                                                                                               |
| `html-foster-parented`  | warning: HTML5 parsing of the composed document moved component content                                                                                                                                                            |
| `html-ignore-attribute` | warning: an unknown attribute or a reserved navigation name on an ignore wrapper                                                                                                                                                   |

The warning messages are exactly
`prop "<name>" is not read by the body` for `html-unused-props` and
`component element <element> is moved out of <parent> by HTML parsing` for `html-foster-parented`.
On a `mokly-ignore` wrapper, the `html-ignore-attribute` message is exactly `unknown attribute <name> on <mokly-ignore> is ignored` for an unknown attribute and `reserved navigation metadata <name> on <mokly-ignore> is rejected` for a reserved navigation name.
The wrapper tag in angle brackets is literal text: on a `mokly-ignore-scope` wrapper, `<mokly-ignore-scope>` takes the place of `<mokly-ignore>`.
In these messages, `<name>` is the attribute name in ASCII lowercase. For example, `<mokly-ignore-scope enabled="true" Typo="x">` gives `unknown attribute typo on <mokly-ignore-scope> is ignored`.
Discovery checks each shared body once. Discovery and render warnings name the
parent entry, including for variants, and equal warnings are reported once.
Component bodies use a component subject; screen bodies use an entry subject.

Errors are `build-invalid` failures with the repository-relative file and
one-based line and column under the [template locations](./mokly-html-templates.md#locations).
Warnings use the [build warning record](./mokly-build-warnings.md).

## Example

`specs/account/home.screen.html`:

```html
---
title: Account home
description: The account landing screen.
tags: [account]
useCasePaths: [account/sign-in]
props:
  user: { name: Ada, plan: pro }
  renews: true
variants:
  - slug: free
    title: Account home, free plan
    props:
      user: { name: Ada, plan: free }
      renews: false
---

<ui-header user="$user"></ui-header>
<main class="account">
  <h1>Welcome back, {{user.name}}</h1>
  <ui-button label="Manage billing" to="account/billing"></ui-button>
  <ui-card tone="info" mokly-viewport="desktop" mokly-if="$renews">
    <p>Your plan renews on 1 November.</p>
  </ui-card>
</main>
```

`account/home` renders both viewports with the three registered components.
The `account/home/free` variant replaces props and removes the card when
`renews` is false. Inference gives `user` an object schema and `renews` a
boolean schema. The paragraph fills the card's `children` slot.

## Related Docs

- [HTML components](./mokly-html-components.md)
- [HTML body templates](./mokly-html-templates.md)
- [Entry props and variants](./mokly-entry-props.md)
- [Paths, roots, and identity](./mokly-paths.md)
- [Entry modules](./mokly-entry-modules.md) for the JavaScript form
- [Rust core architecture](../architecture/rust-core.md)
