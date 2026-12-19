# HTML Body Templates

Status: A parser repair of a rendered body does not fail with `html-repair` yet. Milestone 5 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-5-exact-locations-and-output-checks`, in `mokly-ai/mokly-cloud`) builds it.

## Purpose And Boundary

Every HTML body is a template: the body of a `.screen.html` screen, a
`.component.html` component, and a `.page.html` page, and each saved variant
slot of a component. The core renders the template to text, then parses the
text as HTML under the [HTML screens contract](./mokly-html-screens.md#screen-body).
The template language is MiniJinja 3.1 with the rules of this page. A body
can print values, loop, branch, set variables, define macros, and compute
text. Front matter, Markdown documents, JavaScript components, and the
sidecar are not templates.

Decision: the whole body renders as text before the HTML parse. Expressions and
a `mokly-for` attribute on the parsed tree were rejected. That form could not
build attribute names or plain tag names such as `h{{ level }}` from data, open
and close a tag across branches, draw trees of any depth, or loop inside
`<style>`, `<title>`, or `<textarea>`.

## Context

The template context holds the props of the entry, the variant, or the
component instance, and nothing else. A page has no props, so its context is
empty. A saved variant slot renders with the props of the variant that
supplies it. Slot content renders with the props of the body that holds it.

The viewport and the colour scheme are not in the context, so one rendered text
serves every view of an entry, and `mokly-viewport` selects content by viewport.
Decision: a viewport or colour-scheme value in the context was rejected, because
each view would then need its own render.

## Values

- An undefined value fails with `html-template` when the template prints it,
  iterates over it, or reads an attribute of it. An `if` test treats an
  undefined value as false.
- A prop or a key that the prop schema declares optional, and that the props do
  not supply, has the absent value. A key is also optional when one `anyOf`
  member declares it and does not require it. A root name, a dot read such as
  `{{a.b}}` or `{{a.short-note}}`, and a value path read the absent value. A
  subscript such as `{{a['b']}}` reads such a key as undefined.
- The absent value prints as the empty string, tests false, and iterates as
  empty. An attribute read of it gives the absent value, so `{{a.b}}` with an
  absent `a` prints nothing.
- Iteration, `items`, `length`, `in`, `==`, `!=`, and truth tests of an object
  from props see only its supplied keys. Decision by Cal on 2026-12-19: one
  lookup for all reads was rejected, because `==` was then one-sided and `in`
  saw keys that are not supplied.
- The `defined` and `undefined` tests and the `default` filter treat the
  absent value as undefined.
- `none` prints as the empty string.
- A number prints as JavaScript's `String(number)` prints it. Negative zero
  prints as `0`.
- Printing an array or a map fails with `html-props`.
- The `plural` filter takes two words. `{{ n | plural("task", "tasks") }}` gives
  the first word when `n` is 1 and the second word otherwise. It has no locale
  rules.

## Escaping

Every printed value is HTML-escaped. There is no raw form: the `safe` filter
does not exist, and `{% autoescape %}` fails with `html-template`. A value from
`escape`, a macro, `caller()`, or a `set` block is already HTML. In an attribute
value, such a value keeps its character references, and only its quote
characters are escaped. A plain value in an attribute value writes each CR as
`&#13;`, so the value keeps it. A print that the rendered text puts in raw text,
such as in `<style>`, escapes only `&`, `<`, `>`, and `"`, and a value that is
already HTML first goes back to its plain text.

## No Input

The render reads only its context, so equal props give equal rendered text.

- There is no template loader. `include`, `import`, and `extends` fail with
  `html-template`.
- A macro is visible only in the body that defines it.
- No function or filter reads files, the clock, random values, or the
  environment.
- Iteration over a map visits the keys in sorted order.

## Syntax

Template syntax opens with `{{`, `{%`, or `{#`. An opening that does not
close fails with `html-template`. `{% raw %}` and the character reference
`&#123;` write literal braces. A character reference never forms template
syntax. Decision: a lone `{{` as ordinary text was rejected, because a full
template language reads it as the start of an expression.

Template syntax works everywhere in the body text, also in attribute values, in
comments, and in raw text elements such as `<style>` and `<title>`. A template
comment writes nothing. The core reads a tag name, an attribute name, or an
attribute value next to a template comment, or next to whitespace that a `-`
marker trims, as if that comment or whitespace were absent.

## Current Forms

These forms keep their meaning:

- `{{name}}` prints a prop, and `{{a.b}}` reads a path into an object prop.
  Its keys follow the segment rule of [value paths](#value-paths), so
  `{{sizes.2xl}}` reads a declared key `2xl`. Whitespace around the expression
  does not change it.
- An attribute whose whole value is one `{{ expr }}` follows the boolean
  rule. `true` gives an empty attribute. `false`, `none`, and the absent
  value remove the attribute. Any other value prints as text.
- The core quotes an unquoted attribute value that holds template syntax and is
  not a whole value as one value, so a printed space or an empty print does not
  end it. This holds when each block that opens in the value also closes in it,
  and the value holds no `elif`, `else`, or end tag of an outer block. Otherwise
  the authored text stays as it is.
- `$name` on a component element and `mokly-if="$name"` read a prop of the body.
  They are [value paths](#value-paths), which also read template variables.
- `{{name}}`, `{{a.b}}`, a value path, and `mokly-if` also read a prop whose
  name has a hyphen or is `true`, `false`, `none`, their capitalized forms, or
  `not`. Other expressions read these names as minus, a literal, or an operator.

### Value Paths

A value path is `$`, a root name, and zero or more `.segment` parts. The root
follows the prop name grammar of the
[HTML screens contract](./mokly-html-screens.md#front-matter). A segment is any
non-empty text with no whitespace and no `.`, such as `2xl`, `1`, or `größe`.
A segment reads a key of an object, never an index of an array.

The core reads a value path in two places only:

- A value that is exactly a value path, in an attribute of a component element
  that is not [reserved](./mokly-html-screens.md#component-elements). Here a
  component element is an element whose literal tag name, under the
  [comment rule](#syntax), the component registry holds. A value that starts
  with `$$` is text without its first `$`. A value with other text around a
  value path is text.
- A `mokly-if` value on any element. A `mokly-if` value that is not exactly a
  value path fails with `html-props`.

On any other element, an attribute value such as `$name` is ordinary text.

The root names the nearest template variable in scope: a loop variable, a `set`
variable, or a macro argument hides a prop of the same name. A root with a
hyphen, or a root that is `true`, `false`, `none`, a capitalized form of these,
or `not`, always names a prop, because no template variable has such a name.
A `set` in an `if` arm or in the `else` block of a `for` hides the prop only on
a render that runs that block.

The template analysis checks each value path in every branch:

- A root that names neither a template variable in scope nor a declared prop
  fails with `html-props`. A name that only an `if` arm or a `for` `else` block
  assigns is in scope.
- When the root can name a prop, a path that the prop schema does not have
  fails with `html-props`. A path exists when the schema or one of its `anyOf`
  members declares each key. For `mokly-if`, each schema at the path must have
  `type` exactly `boolean`, or the check fails with `html-props`.
- When template syntax writes the attribute name, the rendered name decides how
  the value reads. The analysis then leaves a path that the prop schema does not
  have unread, and the `boolean` check of `mokly-if` runs at render.
- Where a template block splits a text element or an HTML comment, an error of
  a value path waits until composition reads the value.
- A value path whose root names a prop counts as a read of that prop for
  `html-unused-props`.

At render, a value path on a component element gives these results:

- A defined value passes to the component unchanged, also `false`, `null`,
  `0`, `""`, an array, and an object.
- The absent value, from an absent optional prop or a path below it, omits
  the attribute, so the component gets no value.
- An undefined value, such as a key that a `set` value does not have, fails with
  `html-props`.

At render, `mokly-if` keeps the element for `true` and removes it for `false`
and for the absent value. Any other value fails with `html-props`, also
`null` and an undefined value.

A value from props, or from a path into props, is equal to the prop value. A
value that the template computes, such as a `set` list or a filtered loop,
converts as props do: a map gives an object, a sequence gives an array, and a
number follows the [number rule](./mokly-entry-props.md#schema-inference) of
props. A value that has no JSON form, such as a macro, fails with `html-props`.

Decision: a value path reads any template variable, so one form passes every
value from a loop, a `set`, or a macro to a component unchanged. JSON text from
`tojson`, a `component` function, and passing whole-value `{{ expr }}` were
rejected, because each adds a second way to pass a value.

## Checks

The core checks each body in three places:

1. Presence checks run before any render, on the literal markup of every branch,
   under the [comment rule](#syntax). They skip each name and value that
   template syntax writes, except a hyphenated tag name outside `mokly-` that
   template syntax continues, such as `<ui-{{ name }}>`, which fails with
   `html-element`. They cover slots and `mokly-viewport` values, and in the body
   of a screen, a component, or a page also elements and reserved names. They
   check the slot of content only where they know its parent and its literal
   slot name. In other cases, composition checks the slot on each rendered tree.
   Decision: a written `slot` name stays valid, because
   composition checks it and it adds no render-graph dependency.
2. The template analysis runs before any render, over every branch and every
   variant. It knows the scope of each loop and `set` variable. Every free name
   of an expression is a declared prop or a global function of the template
   language, and a dotted path from a prop exists in the prop schema. Another
   name or path fails with `html-props`. A path from a loop or `set` variable
   follows the rules of undefined values at render. A name that only some
   blocks assign passes, and a read of a prop of that name is still checked. The
   analysis also checks value paths under [Value Paths](#value-paths) and gives
   the props that no expression reads.
3. Output checks run on each distinct rendered text. They cover duplicate
   attributes, page structure, parser repairs, and forbidden elements that data
   builds. A hyphenated tag name outside `mokly-` that template syntax writes,
   such as `<{{ tag }}>` with `ui-card`, fails with `html-element` in a body, a
   macro, and a saved slot. A written `div` stays valid. Decision: duplicate
   attributes are checked on the rendered text, not over every branch at once,
   because two branches can each hold one `class`.

One render has a limit on the work that it does, and nesting of `if`, `for`, and
macro calls has a depth limit. A template syntax error, a forbidden construct, a
render failure, and a render that passes a limit fail with `html-template`.

A parser repair is a change that the HTML parser makes because the rendered text
does not form a valid tree, such as content that it moves out of a table. A
parser repair of a rendered body fails with `html-repair`. Decision: a repair
fails the build and is not a warning, because a template can build any text, and
a silent repair would change the tree with no message.

## Locations

Every error in a body names the repository-relative file and the one-based line
and column of the authored source, also when the rendered text causes it:

- A template failure names its own `{{` or `{%`.
- A failure in the rendered text names the authored source that wrote it:
  the start tag of an element, or the `{{` or `{%` that printed it.
- Output that a macro writes names the call of the macro.
- A failure in an attribute value names the start of the attribute. A failure
  that only composition finds, such as a value that the prop schema rejects,
  names the start of the element.
- LF, CRLF, and CR each end one line.
- The invocation `source` of an HTML component instance follows these rules.

## Related Docs

- [HTML screens, pages, and use cases](./mokly-html-screens.md)
- [HTML components](./mokly-html-components.md)
- [Component instance identity](./mokly-instances.md)
- [Rendering and document assembly](./mokly-rendering.md)
- [Entry props and variants](./mokly-entry-props.md)
