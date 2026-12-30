# Comparison Tree Model

Status: A `form` that is not correctly nested in a `noscript` can keep that `noscript` open past its end tag. The content after the `noscript` then becomes a part of it in the published bytes, and a browser with scripts hides that content. The misnested form item (`plans/follow-ups/misnested-form-in-noscript-hides-later-content.md`) fixes it.

The [comparison contract](./mokly-comparison.md) uses the following tree model.

A deeply nested rendered tree never aborts comparison. Canonical equality,
move fingerprints, and tree release work at any rendered depth. This rule
covers rendered trees.
Authored-input parsing, props, schemas, and CSS follow their own contracts.

Both sides of a view are the trees the core composed; a sidecar fragment is
parsed by a spec-compliant HTML parser, with its markers as comment nodes,
before it is grafted in. An element's owner is the innermost instance, slot,
or root region that contains it; slot content belongs to the region that
supplied it. The implied `html`, `head`, and `body` elements and every element
outside any region belong to the entry. On a component page the core attaches
the root region, id `r-0`, to the root component itself, with no marker. An
element inside an ignore region is
ignored. An ignore scope is resolved while the document is composed: a
disabled scope suppresses the ignore regions inside it, the innermost scope
wins, and no scope reaches comparison, as `ReviewIgnoreScope` defines. The core sends the enclosing scope state with each
component render, the sidecar resolves nesting from it, and the core applies no
outer scope to a fragment; slot content takes the state its placeholder reports
as its innermost scope.

Formatting clones that the adoption agency algorithm creates and elements that
the parser implies take their position in the tree; nothing refers to the
token that created them.

A `template` element whose `shadowrootmode` is `open` or `closed`, in any
letter case, stays with the element that a browser attaches its shadow root to.
When the parser moves the other children of that element into a formatting
clone, the template does not move. The rules of the HTML standard decide which
elements can host a shadow root. An element hosts only its first such template,
so a later one moves like other content. A region that holds no other content than
the template and white space stays around the template on the host, and the white
space moves. The served bytes write the mode in
lowercase, and a browser attaches the same shadow root for them as for the
authored markup.

Usage and comparison ownership derive from the tree that the HTML5 parsing
algorithm builds from the composed bytes. Content moved by that parser
produces `html-foster-parented`, naming the component element and its parent.
An instance, slot, or ignore marker pair that no longer shares one parent
loses its region. Its nodes belong to the enclosing region; a split ignore
range compares as ordinary content. A slot record can remain without a range.
Remaining logical inputs and placements use that repaired ownership and their
corresponding identity keys. If a re-owned instance key collides, that instance
also loses its region; the repair remains a warning.

An HTML `plaintext` start tag consumes the rest of a document. Foreign-content
`plaintext` elements do not activate this mode. HTML integration points retain
their HTML parsing rules. Serialization omits the HTML `plaintext` end tag
and the end tags of ancestors entered before it. Formatting clones inside it
and nodes moved after it become part of the literal payload that the browser
receives. The repaired tree and its bytes stay stable on
further parse/serialize passes, including repair of annotated composed content.
Serialization writes text raw throughout plaintext mode, including formatting
clones and later nodes. Authored characters and entity spellings stay literal.
Plaintext on a component's own page retains its root range and ready Usage
through repair, even though plaintext consumes the trailing root boundary.
The parsed element must confirm the predicted HTML plaintext start. If it
does not, composition escapes all text so authored text stays inert. That
output keeps its end tags and region markers.

Inside HTML `noscript`, raw text escapes every case-insensitive `</noscript` to `&lt;/noscript`, preserving case but changing authored characters to prevent browser markup activation.
The served bytes inside an HTML `noscript` also hold no end tag of an inner
element named `noscript`, in the HTML, SVG, or MathML namespace. A browser
that runs scripts ends the outer element at the first `</noscript` end tag,
and a browser without scripts parses the content as elements. Serialization
omits the inner end tag when an end tag of an enclosing element closes the
inner element, with no other node or marker between them, so the parse keeps
the authored tree. An end tag does not count when parser repair has already
closed its element. Otherwise an empty SVG or MathML element named `noscript`
closes in its start tag. A Review-ignore region writes no marker, so only its
content counts for these rules. Any other inner element keeps its name, its
attributes, and its children inside a wrapper of its namespace: an HTML
`applet`, an SVG `g`, or a MathML `mrow`. The wrapper adds one parent to the
parsed tree. The end tag of a wrapper closes the inner element and no authored
element outside the wrapper. No authored end tag targets a wrapper. An authored
end tag closes the same element it closes without the wrapper. If that element
encloses the wrapper, the wrapper closes with it. The ownership rule above
still applies to parser repair of the composed content. For example, an HTML
start tag can end foreign content. Child combinators and position
pseudo-classes see that parent.
Browsers with and without scripts then end the outer `noscript` at the same
point, and parse the same elements outside it.

Usage and comparison read the parsed tree with its wrappers. No private mark of
a wrapper reaches the served bytes. A generated wrapper produces no
`html-foster-parented`. Content that the parser moves still produces it, also
inside a wrapper.

Decision: one serialization rule, not a flattened tree, which changes the
selectors that match the `noscript` content and does not cover SVG and MathML
elements, and not a build warning, because a new warning fails
`build --strict`. Decision: the inner element keeps its name inside a wrapper,
because a replacement element changes which selectors and scripts match the
fallback, and each replacement must parse and draw as the authored element,
which an HTML `span` and an SVG `defs` do not. A replacement element, such as
an HTML `applet`, an SVG `mokly-noscript`, or a MathML `mrow`, was rejected,
because selectors and scripts that name `noscript` miss it.

Serialization omits private markers and attributes inside plaintext mode. Other
HTML text modes follow the parser-context namespace, including component grafts
inside SVG and MathML. Foreign raw-text tag names keep text escaped.
`pre`, `textarea`, and `listing`
preserve the leading line feed that the HTML parser would otherwise remove,
also when a Review-ignore region holds it.

## Srcdoc Documents

The `srcdoc` value of an HTML `<iframe>` is a document. The canonical form of a
view holds that document in its own canonical form, not as attribute text. The
[materiality rule](./mokly-comparison.md#materiality) applies to it with these
differences:

- Two values with equal text are equal, also when a move changes the file that
  a relative URL in them names. The
  [resource evidence](./mokly-comparison.md#resources) of the view then
  reports each file that differs.
- Each URL in a reference position, in a `style` attribute, or in `<style>`
  text compares by its catalogue route, with its query and fragment. A file
  that moved with equal bytes compares by the route of its counterpart, under
  the [move rule](./mokly-moves.md#normalisation).
- Head `<style>` elements, `mokly-` comments, and `data-mokly-` attributes
  stay material, because no rule evidence and no link metadata exists for them.
- Text in `listing`, `plaintext`, and `xmp` elements keeps its white space, as
  in `pre`, because a browser shows it.
- A `srcdoc` document holds no region. An ignore wrapper in it is an ordinary
  element, and its content counts.

A value can hold more `srcdoc` values. The outermost value has level 1. A value
at level 9 or deeper compares as text, because each level repeats the text of
all levels inside it.

A `<base href>` in a `srcdoc` document can change the file that each of its URLs
names. The URLs of that document, and of each `srcdoc` document in it, then
compare as written. A `<base href>` in the view does the same for each `srcdoc`
document of the view.

So these differences are not material: the relative spelling and the depth of a
URL, attribute order, quotes, entity spelling, letter case of names, runs of
white space outside raw text, and markup that the HTML parser repairs to the
same tree. Text, attribute values, CSS, comments, and the files that the URLs
name stay material. A `srcdoc` document is never in quirks mode, so the public
and system ids of its doctype do not count.
