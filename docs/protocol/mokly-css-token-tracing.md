# CSS Token Tracing

Continuation of [CSS Change Attribution](./mokly-css-attribution.md).

A design token is a CSS custom property (`--*`). A token often lives in a
`:root` rule, and a `:root` rule matches every document. A changed token
therefore reaches every view, but it shows only where a rule or a `style`
attribute reads it. This page narrows a token change to the views where a
reader of the token matches an element. It applies to linked stylesheets,
owned head styles, and ownerless head styles alike. The
[kept constructs](./mokly-css-attribution.md#kept-constructs) hold the
decision.

## Terms

- **Token change:** an added, removed, or changed rule of the
  [rule diff](./mokly-css-attribution.md#rule-diff-representation) whose two
  sides differ only in custom declarations. Every other declaration, every
  `url()` reference, the enclosing conditions, and the selectors are equal on
  both sides. An added or a removed rule is a token change when it has no
  declaration except custom declarations.
- **Changed names:** the custom property names whose declared value differs
  between the two sides of a token change. A name that one side declares and
  the other side does not declare is changed.
- **Style sources:** the stylesheets that a composed document reaches, with
  their `@import` chains, its owned and ownerless head styles, its authored
  body `<style>` elements outside `template`, and the `style` attributes of
  its elements. A `<style>` element that a browser does not read as CSS is not a
  style source. Each side of the document has its own style sources. A body
  `<style>` element is read only for readers: its own changes reach the view
  through the view's content. A `<style>` element or a stylesheet link inside
  a [Review-ignore region](./mokly-changes-serving.md#review-ignore) is not a
  style source. On this page, a Review-ignore region is one that holds
  [ignored content](./mokly-css-attribution-rules.md#matched-elements), so a
  region whose id exists on one side only is ordinary content.
- **Reader:** a style rule of a style source of the same document, on either
  side, changed or unchanged, with a declaration that is not a custom
  declaration and that uses a changed name through `var()`. A `var()`
  fallback counts. A `style` attribute that uses a changed name in such a
  declaration is a reader too, and its element is its only match.
- **Closure:** a custom declaration that uses a changed name through `var()`
  makes its own name a changed name. Repeat until no new name joins. The
  closure reads the declarations of both sides and of every style source of
  the document. A custom declaration alone does not make its rule a reader.

## Tracing

1. A token change does not become `unresolved` only because its selector is
   global: `:root`, `html`, `body`, or a universal selector without an
   anchor. Its own selector still decides whether it can apply. When a
   resolved selector matches nothing on either side, the token change gives
   no record, like any other unmatched rule. Shadow-scoped selectors,
   selectors that the matcher cannot parse, and nesting that cannot be
   resolved keep the token change `unresolved`.
2. A token change whose selector matches is traced to its readers in the
   same document. An embedded document has its own readers. Each reader
   selector is matched against both sides' composed documents with the
   [matchability](./mokly-css-attribution.md#stages) rules of a changed rule:
   nesting, state broadening, the `:has()` depth bound, ignored content, and
   the closed keep list. A reader selector that a selector entry of the keep
   list keeps, such as `body { color: var(--x) }`, is `unresolved`.
3. The token change keeps the view when at least one reader matches an
   element, or when at least one reader selector is `unresolved`. With no
   such reader, it gives no record. Its source is still examined, so it can
   give the one `excluded` record of the
   [Reduce stage](./mokly-css-attribution.md#stages).
4. A rule change that changes a custom declaration and any other declaration
   is not a token change. The changed custom property entry of the
   [kept constructs](./mokly-css-attribution.md#kept-constructs) applies to
   it.
5. Serve, `build`, and `publish` give the same records for a token change.

## Evidence

The records keep the `RuleEvidence` fields of the
[evidence schema](./mokly-css-attribution-membership.md#evidence-schema).

- A traced record keeps the `stylesheet` of the token change: the public
  route of its stylesheet, or the containing public document route of its
  head style. The record never names the stylesheet of a reader. The
  [rule identity](./mokly-css-attribution-rules.md#rule-identity-across-stylesheets)
  of the record is the identity of the token change.
- The `selector` of a traced record is a reader selector, as the parser wrote
  it, with the match proof of that reader. A `style` attribute reader has the
  selector `[style]`. Readers with equal selector text give one record for
  each owner. An `unresolved` reader takes precedence over a `matched` reader
  with equal selector text only within one owner. A component therefore keeps
  its `matched` record when the entry gets an `unresolved` record for the
  same selector text.
- The reader matches are the matches of the token change. They decide the
  components that the token change changes on their own pages, the page rows,
  and the owner of each record, under the
  [rule membership contract](./mokly-css-attribution-rules.md). A reader match
  inside a component region therefore attributes the change to that
  component. The claim rules of the token change's source apply: physical
  containment for linked CSS and ownerless head styles, and the declared
  owner for an owned head style.
- A token change in a [conservative case](#conservative-cases) gives
  `unresolved` records with its own selectors, as an unresolved changed rule
  does.

A traced record adds no wire field, and the shell copy does not change. The
shell lists the reader selectors under the sentence that names the styles
that apply. Decision: show the reader selectors, because they say where the
change shows on the screen; the token name stays in the file. Rejected: a
new evidence field for the token name, because it needs a new record field, a
mockup, and new copy.

## Conservative Cases

Each case keeps the token change `unresolved` on that document. The cases
extend the closed list of
[kept constructs](./mokly-css-attribution.md#kept-constructs).

- A stylesheet or a `<style>` element of the document cannot be read or parsed
  on either side. A syntax error in a `style` attribute does not keep the
  token change `unresolved`. Decision: read a declaration of the attribute
  only when it has a property name, a colon, and a first argument in each of
  its `var()` calls outside `if()`, because CSS drops the other declarations.
  CSS accepts each other first argument and finds the name when it computes
  the value. A name that a function or a `{}` block gives cannot be read. Any
  other first argument that is not one custom property name names no property,
  so the call reads only its fallback. The name of such a call, and of a call
  with no first argument inside `if()`, cannot be read when the declaration
  uses a function other than `var()`, because that function can read a token
  too. A `{}` block outside a custom declaration ends its statement, and the
  next declaration starts after it. The attribute can hide no reader.
  Rejected: an `unresolved` record for the attribute, because it adds a row
  for a change that cannot show.
- A changed name appears in a selector-less at-rule, such as `@keyframes`,
  `@font-face`, `@property`, or `@page`.
- A changed name appears in a condition prelude, such as
  `@container style(--x: 1)`.
- A style source holds a `var()` reference whose name cannot be read, such
  as an escaped name or a name built from other tokens.
- The document holds a style element or a stylesheet outside its style
  sources, such as a `<style>` element inside a `template`.
- The document holds a declarative shadow root, a `template` whose
  `shadowrootmode` is `open` or `closed`, outside Review-ignore content on
  either side. Tracing does not read shadow content, so its `style`
  attributes and frames stay unknown readers.
- An SVG `use` element outside Review-ignore content references another file
  that holds `var(` or cannot be read. Tracing does not read the elements
  that `use` copies from that file.
- The document holds a `<style>` element or a stylesheet link inside a
  Review-ignore region on either side. Tracing does not read ignored CSS, so
  its readers stay unknown. Rejected: no record for such a document, because
  ignored CSS can style elements outside the region.

## Limits

- A script that reads a custom property is not a reader. The analysis reads
  no scripts.
- Tracing does not check that a reader's element descends from an element
  that the token change matches. It does not evaluate the cascade of a
  reader declaration either. The kept set can be larger than the views that
  look different, never smaller.
- A token in a private source, such as a token module, follows the
  [inputs](./mokly-css-attribution.md#inputs): only its delivered bytes are
  analysed.
