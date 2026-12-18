# Entry Props And Variants

Status: The `props-not-data` warning names a component entry with the `entry` subject, not the `component` subject that the warning record gives. The warning subject item (`plans/follow-ups/warning-subject-type-picked-by-hand.md`) changes it. HTML bodies do not branch on props as templates yet, and a value path cannot read a template variable yet. Milestone 4 of the MiniJinja templates plan (`plans/mokly-html-minijinja-templates.md#milestone-4-render-before-the-parse`, in `mokly-ai/mokly-cloud`) builds both.

## One Model

Every screen and component is a render over props:

- A render: an HTML body, a React function of props, or a
  [Storybook story](./mokly-storybook.md#the-entry-and-its-variants).
- `propSchema`: a JSON Schema object under the
  [profile](#prop-schema-profile) below. It is required for a component,
  optional for a screen, where [inference](#schema-inference) supplies it,
  and always inferred for a stories file.
- `props`: the entry's own prop values. They default to the empty map and
  must satisfy the schema, so a component whose schema requires a prop
  declares `props`.
- `variants`: optional. Each declares `slug`, `title`, and `props`, plus the
  metadata overrides of the variants contract. The entry's complete props are
  its own props. The complete props of a variant in this list are the entry's
  props with the top-level keys of the variant's `props` replaced, never deep
  merged. The complete props of a story variant are only the data args of its
  own story, under the
  [Storybook stories contract](./mokly-storybook.md#the-entry-and-its-variants).
- Controls: derived from the schema. A text control for `string` with
  `maxLength`; a toggle for `boolean`; a number control for `number` and
  `integer` with `minimum` and `maximum` as its bounds and a step that offers
  only valid values: `multipleOf`, counted from zero, with the first value the
  smallest multiple at or above `minimum`, else 1 for `integer`, else none; a
  select for `enum` and for `oneOf` of `const` members, each option labelled
  by its `title`, else by the string itself for a string value, else by the
  JSON text of the value; every other shape is shown but not editable. `title`
  and `description` label a control. `defineScreen` and `defineComponent` may
  declare `controls` to replace the derived ones.

The entry's own view renders `props`. Each variant is an entry of the
parent's kind at the parent's path plus its slug, with `variantOf`, its own
views, its own Changes row, and its own comparison, and it renders the
parent's render with its complete props. A story variant renders its own story
under the
[Storybook stories contract](./mokly-storybook.md#the-entry-and-its-variants).
A component needs no variant, and a component page shows the entry's own props
first, then each variant. Light and dark and the viewports stay view axes,
never variants.

## Prop Schema Profile

A prop schema is a JSON Schema 2020-12 object schema restricted to this
profile. A keyword outside it, or a keyword used outside its rule, fails with
the kind's schema diagnostic: `html-front-matter` for an HTML file, the
component diagnostics of the [components contract](./mokly-components.md)
for a JavaScript definition.

| Keyword                                                      | Rule                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                                                       | `string`, `number`, `integer`, `boolean`, `null`, `object`, `array`, or a list of them; the root is `object`                                                                                                                                                  |
| `properties`, `required`, `additionalProperties`             | the declared props, when `type` is or includes `object`; every object schema, the root included, carries `additionalProperties: false`, and one without it fails; an undeclared key fails; `required` names declared properties, each once                    |
| `enum`, `const`, `oneOf`                                     | JSON primitives; `oneOf` holds `const` members only, each with an optional `title`                                                                                                                                                                            |
| `items`, `minItems`, `maxItems`                              | when `type` is or includes `array`; arrays are dense, and an absent `items` accepts any JSON value                                                                                                                                                            |
| `minLength`, `maxLength`, `minimum`, `maximum`, `multipleOf` | the string bounds when `type` is or includes `string`, the number bounds when it is or includes `number` or `integer`; finite JSON numbers, never negative zero, a lower bound never above its upper bound; lengths and item counts are non-negative integers |
| `anyOf`                                                      | a union; any matching member accepts the value unchanged                                                                                                                                                                                                      |
| `title`, `description`, `$schema`                            | annotations; `$schema`, on the root only, is exactly `https://json-schema.org/draft/2020-12/schema`                                                                                                                                                           |

Every schema declares `type`, or one of `enum`, `const`, `oneOf`, and
`anyOf`. `default`, `$ref`, `$defs`, `if`, `allOf`, `not`, `pattern`, `format`,
`patternProperties`, `dependentSchemas`, and every other keyword are rejected,
so a schema is self-contained, declares no default, and coerces nothing. Props
are plain JSON: a function, a React element, a class instance, a non-finite
number, or a cycle is not a prop. The core validates schemas and props
against this profile. The viewer validates control input with a validator for
this profile that generates no code, so an exported site needs no
`unsafe-eval`. The TypeScript props type of `render(props, context)` derives
from an `as const` schema. A `defineScreen` input without `propSchema` is
generic over the type of its `props` literal, and a variant's `props` is a
`Partial` of it.

## Schema Inference

Every authored number, including props and schema keywords, uses its nearest
binary64 value before inference, schema validation, rendering, and keys.
Integers outside `[-9007199254740991, 9007199254740991]` emit a warning.
Ties round to the even binary64 value. Nested objects and arrays follow the same
rule. Each affected saved entry or component invocation emits a
`props-unsafe-integer` warning with the property path. `--strict` makes it fatal.
The core and viewer use that same rounded value. Safe integers and negative zero
keep their values. Rounding with a warning keeps recoverable inputs usable and
visible, instead of rejecting them or rounding silently.
Saved props are the complete props of an entry or a variant. A warning
for saved props names that entry or variant. Its message is
`prop <JSON-quoted-pointer> is outside the JavaScript safe integer range and uses the nearest binary64 value`,
with a JSON pointer relative to those props, such as `"/count"` or
`"/user/count"`.
A component invocation is a component element in HTML, a component wrapper
in React, or a [story component use](./mokly-story-component-uses.md). A
warning for an invocation names the rendered entry, including a
variant. Its message is
`component <JSON-quoted-path> instance <JSON-quoted-id> prop <JSON-quoted-pointer> is outside the JavaScript safe integer range and uses the nearest binary64 value`,
with the invoked component's resolved path, the instance id under the
[instance contract](./mokly-instances.md), and a JSON pointer relative to the
invocation's props. Naming only the prop path in an invocation warning was
rejected, because the warning would then name an entry that has no such prop,
and the warnings of different instances would merge into one line.
Each unsafe schema keyword emits `props-unsafe-integer` once for its parent
entry, with a JSON pointer relative to `propSchema`. Its message is
`schema keyword <JSON-quoted-pointer> is outside the JavaScript safe integer range and uses the nearest binary64 value`.
Numeric `enum`, `const`, and `oneOf` choices use the rounded value for HTML
choice matching and for the resulting prop.
Unsafe numbers in authored control bounds, lengths, and choices also emit
`props-unsafe-integer`. Explicit declarations name the parent entry; applied
Storybook hints name their entry. Paths are JSON pointers relative to `controls`.
The message follows the same form: `control <JSON-quoted-pointer> is outside the JavaScript safe integer range and uses the nearest binary64 value`.
Schema-derived limits keep their schema warnings. Equal code, subject, and
message records merge under the [warning contract](./mokly-build-warnings.md#record).
`--strict` treats control warnings like the other unsafe-integer warnings.

When an entry declares no `propSchema`, the schema is inferred, in the
profile, from the complete props of the entry and of every variant. Each key
seen is a property. At the top level, a key is `required` when the complete
props of the entry and of every variant contain it, and every other key is
optional. Inside an object, a key present in every object value of that key is
`required`. A value's
`type` comes from the value: `string`, `number`, `boolean`, `null`, `object`
with inferred properties and `additionalProperties: false`, or `array` whose
`items` is inferred from every element across the sets. Kinds that differ across sets or across elements form a `type`
list, and an array that is empty in every set has no `items`. A function, a
React element, or any other non-data value is not a prop: it is excluded from
the schema and from the props, with the `props-not-data` warning naming the
key. Its subject is the entry, with the kind that the
[warning record](./mokly-build-warnings.md#record) gives its entry type. The
[Storybook stories contract](./mokly-storybook.md#args-and-props) says which
args of a story are excluded without this warning. A declared `propSchema` is
the schema, and props it rejects fail.

## Kinds

| Kind                   | Render                                                                                                                                                        | Props                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| React screen           | `render(props, context)` in `defineScreen`                                                                                                                    | `propSchema`, `props`, `variants`, and `controls` in the input                                           |
| React component        | `render(props, context)` in `defineComponent`                                                                                                                 | `propSchema` under the profile, and optional `slots`, `controls`, `props`, and `variants`                |
| HTML screen            | the body, in the [template language](./mokly-html-screens.md#screen-body) of the HTML screens contract                                                        | front matter `propSchema`, `props`, and `variants`                                                       |
| HTML component         | the body, in the same template language and component element rules, with slot placeholders, under the [HTML components contract](./mokly-html-components.md) | front matter `propSchema`, `props`, and `variants`                                                       |
| Storybook stories file | a story, under the [Storybook stories contract](./mokly-storybook.md#the-entry-and-its-variants)                                                              | story `args` and `argTypes`, under the [Storybook stories contract](./mokly-storybook.md#args-and-props) |

A screen without `props` and without `variants` renders once per view with
the empty map. A React screen variant has no `mobile` or `desktop` of its
own; a state such as empty, error, or loading is a conditional inside the
render. An HTML screen variant shares the body; it changes what the body shows
through the props that its [template](./mokly-html-templates.md) reads, also
when a branch of the body draws another tree.

## Titles And Defaults

A variant's `title` is its own. The
[Storybook stories contract](./mokly-storybook.md#names-tags-and-the-description)
gives the titles of a stories file entry and its variants. A variant's
description, tags, related docs, colour schemes, and declared slots default to
the parent's; its supplied slots default to empty. A story variant takes its
tags from its own story under the
[Storybook stories contract](./mokly-storybook.md#names-tags-and-the-description).

## Validation

- The complete props of the entry and of every variant must satisfy the
  schema. For HTML kinds a rejected value fails with `html-attribute` naming
  the variant slug, when any, and the property path; for React kinds the
  component diagnostics of the [components contract](./mokly-components.md)
  apply; for a stories file the story is named.
- A slug outside the segment grammar, two variants with one slug, a nested
  `variants`, and an unknown key keep the diagnostics of the variants
  contract.
- In any body, a name that `{{name}}`, a
  [value path](./mokly-html-templates.md#value-paths), or `mokly-if` reads
  fails with `html-props` when it is neither a template variable in scope nor
  a prop that the body's entry declares. A `mokly-if` path into a prop whose
  schema `type` is not exactly `boolean` fails with `html-props` too. An
  absent optional prop removes a `mokly-if` element and omits a value path
  attribute.

## Read Model

The [entry details](./mokly-entry-details.md#files) carry the prop fields of
screens and components: `propSchema`, `props`, which holds the complete props,
and `controls`. The
[family schema rule](./mokly-catalogue-serialization.md#family-schema) says
which file holds the prop schema and the controls.

In the [public catalogue read model](./mokly-catalogue.md), a component
parent has its own `views`, rendered from its own props without caller slot
content, and an empty `suppliedSlots`; only a variant's `slots` and a
composing caller fill slots. `variantOf` is present exactly on the variants of
either kind.

`propSchema` is the declared or inferred schema, unchanged, as a
JSON Schema object under the profile; the viewer exports its type as
`PropSchema`. The generated
[`PropSchema`](../../packages/model/src/generated/catalogue/PropSchema.ts)
type defines its shape.

## Related Docs

- [Variants](./mokly-variants.md)
- [HTML screens, pages, and use cases](./mokly-html-screens.md)
- [HTML components](./mokly-html-components.md)
- [Registered components](./mokly-components.md)
- [Component prop schema](./mokly-component-props.md)
- [Render sidecar](./mokly-sidecar.md)
- [Public catalogue read model](./mokly-catalogue.md)
