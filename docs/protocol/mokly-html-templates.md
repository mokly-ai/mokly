# HTML Body Templates

Status: No HTML body is a template yet. Milestone 3 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-3-discovery-checks`, in `mokly-ai/mokly-cloud`) adds the template checks of discovery, Milestone 4 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-4-render-before-the-parse`, in `mokly-ai/mokly-cloud`) adds the render before the parse, and Milestone 5 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-5-exact-locations-and-output-checks`, in `mokly-ai/mokly-cloud`) adds the exact locations, the output checks, and `html-repair`.

## Purpose And Boundary

Every HTML body is a template: the body of a `.screen.html` screen, a
`.component.html` component, and a `.page.html` page, and each saved variant
slot of a component. The core renders the template to text, then parses the
text as HTML under the [HTML screens contract](./mokly-html-screens.md#screen-body).
The template language is MiniJinja 3.1 with the rules of this page. A body
can print values, loop, branch, set variables, define macros, and compute
text. Front matter, Markdown documents, JavaScript components, and the
sidecar are not templates.

Decision: the whole body renders as text before the HTML parse. Expressions
and a `mokly-for` attribute on the parsed tree were rejected. That form could
not build tag or attribute names from data, open and close a tag across
branches, draw trees of any depth, or loop inside `<style>`, `<title>`, or
`<textarea>`.

## Context

The template context holds the props of the entry, the variant, or the
component instance, and nothing else. A page has no props, so its context is
empty. A saved variant slot renders with the props of the variant that
supplies it. Slot content renders with the props of the body that holds it.

The viewport and the colour scheme are not in the context, so one rendered
text serves every view of an entry. `mokly-viewport` selects content by
viewport. Decision: a viewport or colour-scheme value in the context was
rejected, because each view would then need its own render.

## Values

- An undefined value fails with `html-template` when the template prints it,
  iterates over it, or reads an attribute of it. An `if` test treats an
  undefined value as false.
- A declared optional prop that is absent has the absent value. The absent
  value prints as the empty string, tests false, and iterates as empty. An
  attribute read of the absent value gives the absent value, so `{{a.b}}`
  with an absent `a` prints nothing.
- The `defined` and `undefined` tests and the `default` filter treat the
  absent value as undefined.
- `none` prints as the empty string.
- A number prints as JavaScript's `String(number)` prints it. Negative zero
  prints as `0`.
- Printing an array or a map fails with `html-props`.

## Escaping

Every printed value is HTML-escaped. There is no raw form: the `safe` filter
does not exist, and `{% autoescape %}` fails with `html-template`.

## No Input

The render reads only its context, so equal props give equal rendered text.

- There is no template loader. `include`, `import`, and `extends` fail with
  `html-template`.
- A macro is visible only in the body that defines it.
- No function or filter reads files, the clock, random values, or the
  environment.
- Iteration over a map visits the keys in sorted order.

## Plural

The `plural` filter takes two words. `{{ n | plural("task", "tasks") }}`
gives the first word when `n` is 1 and the second word otherwise. It has no
locale rules.

## Limits

One render has a limit on the work that it does, and nesting of `if`, `for`,
and macro calls has a depth limit. A render that passes either limit fails
with `html-template`.

## Syntax

Template syntax opens with `{{`, `{%`, or `{#`. An opening that does not
close fails with `html-template`. `{% raw %}` and the character reference
`&#123;` write literal braces. A character reference never forms template
syntax. Decision: a lone `{{` as ordinary text was rejected, because a full
template language reads it as the start of an expression.

Template syntax works everywhere in the body text, also in attribute values,
in comments, and in raw text elements such as `<style>` and `<title>`.

## Current Forms

These forms keep their meaning:

- `{{name}}` prints a prop, and `{{a.b}}` reads a path into an object prop.
  Whitespace around the expression does not change it.
- An attribute whose whole value is one `{{ expr }}` follows the boolean
  rule. `true` gives an empty attribute. `false`, `none`, and the absent
  value remove the attribute. Any other value prints as text.
- `$name` on a component element and `mokly-if="$name"` read a prop of the
  body. They are [value paths](#value-paths), which also read template
  variables.
- A prop name with a hyphen is readable only through `{{name}}`, a value
  path, and `mokly-if`, because an expression reads `-` as minus.

### Value Paths

A value path is `$`, a root name, and zero or more `.segment` parts. The root
and each segment follow the prop name grammar of the
[HTML screens contract](./mokly-html-screens.md#front-matter). A segment reads
a key of an object.

The core reads a value path in two places only:

- A value that is exactly a value path, in an attribute of a component
  element that is not [reserved](./mokly-html-screens.md#component-elements).
  Here a component element is an element whose authored tag name has a
  hyphen, does not start with `mokly-`, and holds no template syntax. A value
  that starts with `$$` is text without its first `$`. A value with other text
  around a value path is text.
- A `mokly-if` value on any element. A `mokly-if` value that is not exactly a
  value path fails with `html-props`.

On any other element, an attribute value such as `$name` is ordinary text,
also when template syntax builds a hyphenated tag name.

The root names the nearest template variable in scope: a loop variable, a
`set` variable, or a macro argument hides a prop of the same name. A root
with a hyphen always names a prop, because a template variable name cannot
hold a hyphen.

The template analysis checks each value path in every branch:

- A root that names neither a template variable in scope nor a declared prop
  fails with `html-props`.
- When the root names a prop, a path that the prop schema does not have fails
  with `html-props`. For `mokly-if`, a schema `type` at the path that is not
  exactly `boolean` fails with `html-props`.
- A value path whose root names a prop counts as a read of that prop for
  `html-unused-props`.

At render, a value path on a component element gives these results:

- A defined value passes to the component unchanged, also `false`, `null`,
  `0`, `""`, an array, and an object.
- The absent value, from an absent optional prop or a path below it, omits
  the attribute, so the component gets no value.
- An undefined value, such as a missing key of a loop or `set` value, fails
  with `html-props`.

At render, `mokly-if` keeps the element for `true` and removes it for `false`
and for the absent value. Any other value fails with `html-props`, also
`null` and an undefined value.

A value from props, or from a path into props, is equal to the prop value. A
value that the template computes, such as a `set` list or a filtered loop,
converts as props do: a map gives an object, a sequence gives an array, and a
number follows the [number rule](./mokly-entry-props.md#schema-inference) of
props. A value that has no JSON form, such as a macro, fails with
`html-props`. Each render error of a value path names the start of its
attribute, under [Locations](#locations).

Decision: a value path reads any template variable, so one form passes every
value from a loop, a `set`, or a macro to a component unchanged. JSON text
from `tojson`, a `component` function, and passing whole-value `{{ expr }}`
were rejected, because each adds a second way to pass a value, and JSON text
also passes values through text.

## Checks

The core checks each body in three places:

1. Presence checks run on the blanked source before any render. The blanked
   source is the body with each `{{ }}`, `{% %}`, and `{# #}` replaced by
   spaces of the same byte length. These checks cover elements, reserved
   names, slots, and `mokly-viewport` values in every branch.
2. The template analysis runs before any render. It knows the scope of each
   loop and `set` variable. It checks prop reads and `mokly-if` types, and it
   gives the props that no expression reads.
3. Output checks run on each distinct rendered text. They cover duplicate
   attributes, page structure, parser repairs, and forbidden elements that
   data builds.

Decision: duplicate attributes are checked on the rendered text, not over
every branch at once. Two branches can each hold one `class`.

In the analysis, every free name of an expression is a declared prop or a
global function of the template language. Another name fails with
`html-props`. A dotted path from a prop must exist in the prop schema, or it
fails with `html-props`. These checks cover every branch and every variant.
A path from a loop or `set` variable follows the rules of undefined values at
render.

A template syntax error, a forbidden construct, a render failure, and a
passed limit fail with `html-template`.

A parser repair is a change that the HTML parser makes because the rendered
text does not form a valid tree, such as content that it moves out of a
table. A parser repair of a rendered body fails with `html-repair`.
Decision: a repair fails the build and is not a warning, because a template
can build any text, and a silent repair would change the tree with no
message.

## Locations

Every error in a body names the repository-relative file and the one-based
line and column of the authored source, also when the rendered text causes
it:

- A template failure names its own `{{` or `{%`.
- A failure in the rendered text names the authored source that wrote it:
  the start tag of an element, or the `{{` or `{%` that printed it.
- Output that a macro writes names the call of the macro.
- A failure in an attribute value names the start of the attribute. A failure
  that only composition finds, such as a value that the prop schema rejects,
  names the start of the element.
- LF, CRLF, and CR each end one line.

The invocation `source` of an HTML component instance follows the same rule.

## Example

```html
---
title: Task list
props:
  tasks:
    - { id: draft, title: Write the draft, state: done }
    - { id: review, title: Ask for review, state: open }
---

{% set count = tasks | length %}
<h1>{{ count }} {{ count | plural("task", "tasks") }}</h1>
<ul>
  {% for task in tasks %}
  <li class="task task-{{ task.state }}">
    {{ task.title }}{% if task.state == "done" %} (done){% endif %}
  </li>
  {% endfor %}
</ul>
```

The screen renders the heading `2 tasks` and one list item for each task.

## Related Docs

- [HTML screens, pages, and use cases](./mokly-html-screens.md)
- [HTML components](./mokly-html-components.md)
- [Component instance identity](./mokly-instances.md)
- [Rendering and document assembly](./mokly-rendering.md)
- [Entry props and variants](./mokly-entry-props.md)
