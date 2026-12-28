# mokly-html serialization and normalization

This page is part of the [`mokly-html` README](./README.md). It holds the
serialization and normalization guidance of the crate. The first sections
cover the text modes, `plaintext`, nested `noscript` elements, and the parser
context of the serializer. The last section covers the plaintext check of the
normalization reparse. The [Key Code](#key-code) list names the entry point of
the nested `noscript` rule.

## Text modes and plaintext

The serializer preserves the leading newline in `pre`, `textarea`, and
`listing`, also when a region without a published marker holds it.
`plaintext` consumes the rest of the bytes. It has no synthetic end tag, and
its ancestors have no end tags after it. Parsing applies one extra browser
repair to documents with `plaintext`, including composed content that already
carries private metadata. Formatting clones and later foster-parented
nodes become stable literal text. While plaintext mode is active, serialization
omits private normalization attributes from cloned tags and private markers.
It writes all text raw, including text inside formatting clones and later
nodes, so authored ampersands, markup, and entity spellings stay literal.

## Noscript

Inside HTML `noscript`, raw text instead writes `</noscript` as `&lt;/noscript`,
with case preserved, so scripting-enabled browsers cannot expose its payload.
The guard spans adjacent raw-text writes. The serializer omits the end tag of
a nested element named `noscript` when an enclosing end tag closes it before
the next node or marker. An empty foreign `noscript` can close in its start tag.
Otherwise the serializer keeps the nested element, with its name and
attributes, inside an HTML `applet`, an SVG `g`, or a MathML `mrow`. The end tag
of that wrapper closes the nested element. The serializer ties that end tag to
the wrapper that it opened and writes it only when the parser would close that
wrapper. When the parser has already removed the wrapper, for example at an
HTML start tag that ends foreign content, no end tag follows, so no authored
element with the same name closes early. When an authored end tag would
target a generated wrapper, the parser context looks for the target with
generated wrappers left out. The serializer omits the authored end tag if no
target remains. If an authored target remains, the serializer writes the
conflicting wrappers' own end tags first, then the authored end tag. The
metadata annotation pass applies the same changes to the parser context.
Child combinators and position pseudo-classes see the wrapper as one more
parent. A generated wrapper raises no `html-foster-parented` warning. Content
that the parser moves still raises one. The wrapper stays in the normalized
tree. No private mark of it reaches the served bytes. The outer HTML `noscript`
then ends at the same point in both scripting modes, under the
[comparison tree model](../../docs/protocol/mokly-comparison-tree.md).

## Parser context

Serialization and metadata repair share the parser-context state. Foreign
`plaintext` elements keep escaped text unless an HTML integration point or
foreign-content repair puts the element in HTML parsing mode.
End tags close the surviving matching parser ancestor after foreign-content
repair. This keeps later text in the correct mode when a nested tag was popped.
Every raw-text tag uses the namespace returned by the parser-context helper.
An HTML tag grafted into foreign content therefore keeps its text escaped.

## Normalization

The annotation pass keeps each region as a tree node with a private identity,
and the private serialization writes the two repair comments of each region.
The tag choice of both passes reads the published bytes through
`src/published_nodes.rs`, so a repair comment changes no tag. An enclosing end
tag can close a nested `noscript` after a repair comment. The parser then puts
that comment inside the `noscript`, also when it ignored other end tags before
the comment. Normalization moves the comment back to its recorded parent before
it restores the regions.

Parser repair of a component's content can close the element whose end tag must
close a nested `noscript`, before that element or inside it. The end tag then
closes something else or nothing, and the `noscript` would take the content after
it. Normalization finds this in the parsed tree and parses again with a wrapper
around that `noscript`. It does this once, and once more after the plaintext
retry below. A page that omits no `noscript` end tag needs no second parse for
this rule.

Normalization checks the predicted plaintext start against its reparsed repair
identity in both the full document and the prefix through that start tag.
Later literal text cannot provide a replacement identity. If the parser did
not create an HTML `plaintext` element at the predicted point, normalization
retries with every text node escaped before restoring metadata.
Confirmed plaintext keeps the component's own-page root when it consumes the
trailing repair marker. Root recovery changes no served bytes and keeps Usage
ready. Split instance, slot, and ignore regions retain their existing policy.

## Key Code

- [`src/noscript_tags.rs`](./src/noscript_tags.rs) writes every start tag and
  preserves the leading line feed in `pre`, `listing`, and `textarea`. It also
  chooses how to close nested `noscript` elements in HTML, SVG, and MathML.
