---
title: "Props and variants"
description: "Validate entry data and save named states without a second render body."
section: "authoring"
order: 11
---

## Give an entry data

Screens and components render over `props`. Their own view uses the saved
props. Each variant uses those props with its top-level overrides.

```yaml
props:
  status: paid
  customer: { name: Ada, plan: pro }
variants:
  - slug: overdue
    title: Overdue invoice
    props:
      status: overdue
      customer: { name: Ada, plan: free }
```

An object override replaces the whole object. It does not merge nested keys.
The variant shares the parent's render body. The body can branch on a prop to
draw a different tree for a state. A variant cannot declare variants of its
own.

## Declare a closed schema

Components require `propSchema`. Screens can declare it or let Mokly infer
it from their own props and every variant's merged props.

```yaml
propSchema:
  type: object
  additionalProperties: false
  required: [label, status]
  properties:
    label: { type: string, minLength: 1, maxLength: 80 }
    status: { enum: [paid, overdue] }
    count: { type: integer, minimum: 0 }
    visible: { type: boolean }
```

Every object schema has `additionalProperties: false`. `required` names its
required keys. Other declared keys are optional. There are no defaults.
Unknown keys fail validation. Null is a value; it does not mean absent.

The schema uses a restricted JSON Schema 2020-12 form. It accepts primitive
types, closed objects, arrays, primitive choices with `enum`, `const`, or
`oneOf` constant members, and unions with `type` lists or `anyOf`. String,
number, and array bounds can narrow those values. References, executable
checks, and `default` are outside this form.

## Print values in an HTML body

An HTML body is a template. Its context holds the props of the entry, the
variant, or the component use, and nothing else. Read
[Write the body as a template](/docs/authoring/screens/#write-the-body-as-a-template)
for loops, branches, and literal braces.

`{{ label }}` prints an escaped value. `{{ customer.name }}` reads a key of an
object prop. Spaces inside the braces do not change the expression.

- A number prints as JavaScript's `String(number)` prints it, so `2.0` prints
  `2`.
- `none`, the template form of a YAML `null`, prints as empty text.
- Printing an array or an object fails with `html-props`. Loop over it, or
  print one of its keys.

In an attribute whose whole value is one `{{ expr }}`, the value decides the
attribute. `true` keeps an empty attribute. `false`, `none`, and the absent
value remove the attribute. Every other value prints as text.

## Absent and undefined values

A declared optional prop that has no value is absent. The absent value prints
as empty text, tests false, and loops as an empty list. A key read below it is
also absent, so `{{ customer.name }}` prints nothing when `customer` is
absent.

A key is also optional when one `anyOf` member declares it and does not
require it. An inferred schema makes a key optional when only some items of a
list have it. In an item that does not have the key, the key is absent, so
`{{ task.note }}` prints nothing.

Only a dot read, a value path, and a plain prop name give the absent value. A
subscript reads only the keys that the props supply, so `{{ task['note'] }}`
fails in that item. `'note' in task` is false there, and `==` and `!=` compare
only the supplied keys.

A value that does not exist is undefined, such as a key that a `set` value
does not have. Printing an undefined value, looping over it, or reading a key
of it fails with `html-template`. An `{% if %}` test treats it as false.

The `defined` and `undefined` tests and the `default` filter treat the absent
value as undefined:

```html
{% for task in tasks %}
<li>{{ task.title }}: {{ task.note | default("No note") }}</li>
{% endfor %}
```

## Names that a body can read

Every name in an expression must be a declared prop, a template variable in
scope, or a function of the template language. A template variable is a loop
variable, a `set` variable, or a macro argument. Another name fails with
`html-props`. A key path from a prop must exist in the prop schema, or it
fails with `html-props`. Mokly checks these names in every branch and for
every variant. A key path from a template variable follows the rules of
undefined values when the body renders.

A prop that no expression reads gives the `html-unused-props` warning.

A prop name can contain a hyphen, and it can be `true`, `false`, `none`, a
capitalized form of these words, or `not`. An expression reads `-` as minus
and reads these words as a literal or an operator. So read such a prop only as
the whole `{{name}}` or `{{a.b}}`, as a `$name` value, or in `mokly-if`.

## Keep an element with mokly-if

`mokly-if="$visible"` keeps the element when the value is `true`. It removes
the element when the value is `false` or absent. Any other value fails with
`html-props`, also `null` and an undefined value. For a prop, the schema
`type` must be exactly `boolean`. A `mokly-if` value that is not exactly a
`$` value path fails with `html-props`. Use `{% if %}` for every other test.

A value path can read into an object and can read a template variable, as in
`mokly-if="$task.done"` inside a loop.

## Pass component attributes

Literal attributes are coerced through the receiving component's schema.
A `type` list or `anyOf` tries its members in declaration order.

A value that is exactly a value path passes the value unchanged. A value path
is `$`, a root name, and optional `.key` parts, such as `$customer` or
`$row.owner`. A key part is any text with no space and no dot, such as `2xl` in
`$sizes.2xl`. It reads a key of an object, never an item of a list. A value
path passes `false`, `null`, `0`, `""`, arrays, and objects unchanged.

- The root names the nearest template variable in scope. A loop variable, a
  `set` variable, or a macro argument hides a prop of the same name. A root
  with a hyphen always names a prop. So does a root that is `true`, `false`,
  `none`, a capitalized form of these words, or `not`.
- A `set` inside an `{% if %}` arm or a `{% for %}` `{% else %}` block hides
  the prop only when that block runs.
- The absent value omits the attribute, so the component gets no value.
- An undefined value, such as a key that a `set` value does not have, fails
  with `html-props`. A key that the schema declares optional is absent.
- A value that the template computes, such as a `set` list, passes as data:
  a map gives an object, and a list gives an array. A macro has no data form
  and fails with `html-props`.
- Write `$$name` for a literal `$name`. A value with other text around the
  value path is text.

Mokly reads value paths only on component elements and in `mokly-if`, which
works on any element. On any other element, `$name` is ordinary text. A
component element is an element whose tag name is the element name of a
component in the catalogue.

Only a literal tag name calls a component. A hyphenated tag name that template
syntax writes, such as `<ui-{{ kind }}>`, fails with `html-element`. To choose
a component from a prop, branch between complete tags:

```html
{% if compact %}
<ui-chip label="$label"></ui-chip>
{% else %}
<ui-card label="$label"></ui-card>
{% endif %}
```

## Name saved states

A variant declares `slug`, `title`, and `props`. Its path is the parent's
path plus its slug. It has its own views and comparison. Its description,
tags, related docs, and color schemes inherit from its parent where those
fields apply. A declared list replaces the inherited list.

A screen variant's `useCasePaths` starts empty. List each flow that names
that variant. A component variant can supply HTML fragments for declared
slots. The component's own page supplies no saved slot content.

Viewport and color scheme remain view axes. They do not create variants.
