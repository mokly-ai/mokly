# Document Rendering Safety

This continues [Markdown Documents](./mokly-documents.md#rendering).
The structural allowlist applies to Markdown documents. The URL policy also
applies to composed HTML screens, components, and pages.

## Structural Validation

After logical-link rewriting, validate the composed document tree
independently of the Markdown renderer. Validate outer wrappers too, so an
injected HTML/body start tag cannot hide an event attribute by merging it
onto an existing wrapper. `build`, Serve, and the base side of a comparison
use this same boundary before a document is accepted.

Only HTML-namespace elements in this table are allowed in the rendered body:

| Elements                                                                                                 | Attributes and values                                                          |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `p`, `blockquote`, `ul`, `li`, `hr`, `pre`, `em`, `strong`, `del`, `table`, `thead`, `tbody`, `tr`, `br` | None                                                                           |
| `h1` through `h6`                                                                                        | Optional nonempty `id`: Unicode letters, numbers, combining marks, `_` and `-` |
| `code`                                                                                                   | Optional `class` beginning `language-` with a nonempty language                |
| `ol`                                                                                                     | Optional `start`: one to nine decimal digits                                   |
| `a`                                                                                                      | `href`, optional `title`, and a validated package-written `data-mokly-link`    |
| `img`                                                                                                    | `src`, `alt`, optional `title`                                                 |
| `th`, `td`                                                                                               | Optional `align`: `left`, `center` or `right`                                  |
| `input`                                                                                                  | Required `type="checkbox"` and empty `disabled`; optional empty `checked`      |

The template additionally owns its direct-body `main` wrapper with no attributes.
Every other body element or attribute is rejected, including `script`, `style`,
`iframe`, `object`, `embed`, `svg`, `math`, `form`, any `on*` attribute and any
body `style` attribute. Comments are inert; the only comments Mokly writes are the instance and slot
markers of the [comparison contract](./mokly-comparison.md).

The outer `html` permits only `lang="en"` and the template's exact
`style="color-scheme: light"` or `style="color-scheme: dark"`. `head` and `body`
have no attributes. The head permits only the template's UTF-8 charset meta,
viewport meta, text title and one inline stylesheet; title/style have no
attributes. Meta attribute values are restricted to the template's charset and
viewport declarations. This exception never permits a stylesheet in the body.

Failure is `build-invalid` with
`<location>: unsafe rendered document: <reason>`. Reasons are:

- `element <tag> is not allowed`;
- `attribute <name> on <tag> is not allowed`;
- `<attribute> on <tag> is not an allowed URL: <JSON-quoted URL>`, which for
  a `data:` URL ends with
  `; remove the dataurl loader from moduleResolution.loaders so that Mokly delivers the imported file`;
- `<input> must be disabled` or `<input> must have checkbox type`;
- `the template must contain one owned stylesheet`.

Decision: the reason for a `data:` URL names its fix where the author sees it,
because a configured `dataurl` loader makes such URLs, and Mokly delivers
imported files without a loader. A reason without the advice was rejected, and
so was a migration step in the guide alone.

Reject unsafe output rather than silently removing markup. A rejected document
fails `build`; Serve keeps the last good generation, as for every other render
failure.

## URL Policy

After logical-link rewriting, `href` and `src` permit only `http:`, `https:`
and `mailto:` schemes, or portable relative, query, and fragment URLs.
A scheme starts with an ASCII letter and continues with ASCII letters,
digits, `+`, `-`, or `.` before `:`. It must precede the first `/`, `?`, or
`#`. A colon in a path, query, or fragment does not establish a scheme;
`#x:y` and `?t=10:30` pass this check.

Reject other schemes, including `data:`, controls, backslashes, leading or
trailing whitespace, root-absolute URLs and protocol-relative `//` URLs.
Shared link and resource validation still checks portable paths, targets,
fragments and confinement. URL failures use the diagnostic above.

This attribute allowlist covers `href` and `src`. The other URLs at the
reference positions of the
[comparison resource rule](./mokly-comparison.md#resources) use the resource
URL rules of the [public closure](./mokly-public-closure.md):
local references are checked, and external and data references are not copied.
They are resource inputs outside the Markdown attribute allowlist.

## Script Policy

The document template contains no script. It does not add a
`script-src 'none'` CSP meta: the static build adds Mokly's bounded
[frame probe](./mokly-frame-probe.md) script for authenticated link and frame
behavior. That CSP would block the package's instrumentation too. Raw Markdown
is literal text, and the independent final allowlist prevents a renderer error
from introducing executable elements or attributes. A raw `code`, `pre`, `kbd`, or `script` open tag, in any
letter case and with any attributes, is literal text too. Such a tag never
hides the content that follows it. Historical frames use the script-disabled
sandbox of the [removed previews contract](./mokly-removed-previews.md#frames-and-lifecycle).
