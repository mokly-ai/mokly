# Printed Paths

This contract gives the exact text of a native path in four places of the
[terminal output](./mokly-terminal-errors.md):

- the output directory of the `Built Mokly to` line, in plain and rich mode
- the directory of the `Mokly publish build` line
- the private directory that a successful `publish` could not remove
- each `Recovery path:` line, also in Serve

The path of the `Built Mokly to` line is relative to the repository, with `/`
separators. Each other path is relative to the invocation directory when it is
inside it, and `.` is that directory itself. A path outside prints whole.

Every other printed path, such as one in an error message, a warning, the cache
line, or JSON output, is outside this contract. It can hold U+FFFD in the place
of bytes that are not UTF-8.

## Form

A path that is valid Unicode without a control character prints as it is. Each
other path prints in the quoted form: after its root, if any, between `./$'`
and `'`. A Windows root whose share name is not such text prints between the
marks too. The text between these marks gives the path exactly:

| Part of the path                             | Text                                                  |
| -------------------------------------------- | ----------------------------------------------------- |
| `'` or `\`                                   | The character after a `\`                             |
| A control character                          | `\x` and two uppercase hex digits for each UTF-8 byte |
| A byte that is not UTF-8, on Linux and macOS | `\x` and two uppercase hex digits                     |
| An unpaired surrogate, on Windows            | `\u{`, its lowercase hex digits, and `}`              |
| Every other character                        | The character                                         |

| Path                                               | Printed text              |
| -------------------------------------------------- | ------------------------- |
| `site-` and U+FFFD                                 | `site-�`                  |
| `site-` and the byte `ff`                          | `./$'site-\xFF'`          |
| `a`, a line feed, and `b`                          | `./$'a\x0Ab'`             |
| `/tmp/tmp-`, the byte `ff`, and `/site`            | `/./$'tmp/tmp-\xFF/site'` |
| `C:\site-` and the surrogate `d800`, with `\` kept | `C:\./$'site-\u{d800}'`   |

A printed path has no `.` part, and no name holds a `/`. So no path that prints
as it is has the mark `./$'` at its start or after its root, also when a name holds quotes or the
text `\xFF`. Two different paths thus print different texts, except where the
[token exposure rule](./mokly-upload.md#token-exposure) hides a secret or the
[width rule](./mokly-terminal-output.md#colour-glyphs-and-width) cuts the rich
summary line of `build`. On Linux and macOS, Bash reads the quoted form as the
same path.

Decision in force: the mark holds a `/`. Rejected: quotes alone, because a name
can hold them, so a valid path could print as an escaped one; the raw bytes,
because they are not safe text for a terminal; the escape `\u000a` for a control
character without a mark, because a name can hold that text.

## Secrets

The token exposure rule reads a quoted path in two spellings, each with or
without the marks: the path with U+FFFD in the place of each run of bytes that
is not UTF-8, and the text that prints. A value that matches one of them is
hidden.
