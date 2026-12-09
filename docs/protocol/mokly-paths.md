# Paths, Roots, And Identity

Status: On Windows, the base folder of a part, a configured root, or a `main.*` stories directory of a base commit whose Git name has a part with a drive prefix, such as `specs/c:archive`, fails the base with `config-invalid` before discovery runs, so the matched files below it get no `invalid-source-path` issue yet. The [Windows base names item](../../plans/follow-ups/windows-base-names-bypass-the-walk.md) reports them as Linux and macOS do. On Linux and macOS, some code still turns a backslash in a file or directory name into `/`, until [the backslash conversions item](../../plans/follow-ups/backslash-conversions-split-file-names.md) keeps each character of the name.

## Identity

Every entry has exactly one path. A path is one or more segments joined with
`/`, such as `account/billing/invoice`. The last segment is the entry's slug;
every earlier segment names a folder. The path is unique across the whole
catalogue, regardless of kind. It is the entry's identity in the catalogue model,
the public read model, the review result, links, flow steps, and comment
anchors, and it is the entry's URL under [URLs](#urls). Nothing else
identifies an entry: there is no authored id and no label list.

A variant's path is its parent's final path plus exactly one segment, its slug.
Variants have no `path` input; only their parent may declare a complete path.
A variant's slug `index` is an ordinary segment and never collapses. Variants
do not derive from file or directory names; a parent's declared path therefore
also bypasses those names for its variants. The parent
declares the variant, so the relationship is derived and recorded; it is never
authored as a reference. The [variant contract](./mokly-variants.md) owns
inheritance and validation.

## Roots

The `roots` of each [part](./mokly-configuration-parts.md#part-fields) in the
[configuration](./mokly-configuration.md#roots) list the directories Mokly
scans. Each root has:

| Field         | Meaning                                                         | Default                                                                                        |
| ------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `dir`         | Directory inside `repoRoot`, relative to the part's base folder | required unless the part names a [Storybook folder](./mokly-root-discovery.md#roots-from-main) |
| `files`       | Globs relative to `dir` selecting the files to read             | the [default globs](./mokly-root-discovery.md#root-fields)                                     |
| `path`        | Path prefix placed before every derived path from this root     | none                                                                                           |
| `transparent` | Directory names removed from derived paths                      | `[]`                                                                                           |

A matched `.md` file is a document; a matched `.screen.html`,
`.component.html`, `.page.html`, or `.use-case.yaml` file is an HTML or YAML
entry of the [HTML screens contract](./mokly-html-screens.md); a
`.stories.{ts,tsx,js,jsx}` file gives its entry under the
[Storybook stories contract](./mokly-storybook.md#the-entry-and-its-variants);
every other matched file is an
entry module. A configured root that does not exist, or whose globs match no file, fails with
`config-invalid`. The roots of every part merge into one catalogue; the same path from two distinct files,
also of two parts, is a [duplicate path](#diagnostics). Each matched file belongs to exactly one
root; the [roots validation contract](./mokly-configuration.md#roots) rejects a
file matched by two configured roots and permits disjoint file sets in overlapping trees. A root `path` is validated as a
path; each `transparent` name is validated as a segment.

## Derivation

An entry's path is derived in three steps and no others:

1. the root's `path` prefix, if any;
2. the directories between the root and the discovered file, in order, with
   every directory named in `transparent` removed;
3. the leaf: a document's file name up to its first `.`, an HTML or YAML
   file's name with its kind suffix removed, or an entry module export's slug
   under the [slug rule](./mokly-entry-modules.md#slugs).

For TypeScript and JavaScript, "the file" always means the discovered entry
module that exports the definition. A helper's defining-module attribution is
independent and never changes the path or default slug.

An entry's slug `index`, from its file name or field, collapses: it adds
no segment, so the entry owns its folder's path. A document is an index only
when its complete file name is `README.md` or `index.md`, compared without case.
Thus `index.draft.md` has the ordinary leaf `index`; it does not collapse. An index at a root without a prefix would have an empty path and
is a build error; give the file a `path`.

A declared `path`, on an entry or in document front matter, replaces the
derived path completely. It is validated as a path and participates in every
collision rule. The [segment grammar](#segment-grammar) says which name checks
a declared path skips and which still apply. Any explicitly supplied
slug still follows the segment grammar, and variants still require a slug.
A declared path is always complete. Index-ness comes from the `index` slug or an
index document's `README.md`/`index.md` name; the declared path says where that
folder's own page lives. Its relative-link base is that complete path. These rules
also apply to a document's front-matter path. Imported CSS delivery derives
stylesheet routes from the importing module's repository path, in the
[route form](./mokly-imported-styles.md#routes-and-ownership), never from a
declared entry path; importing CSS in a module whose path is not URL-safe
fails with the [dedicated diagnostic](./mokly-imported-styles-errors.md).

No other input changes a path. Mokly never compares a file name with its
directory name, never counts the entries in a file, never changes the
spelling or case of a name, and never derives a path from a title, an export
name, or a kind. The same files produce the same paths on every platform.

## Segment Grammar

A segment matches `^[A-Za-z0-9_-]+$`: ASCII letters, digits, hyphens, and
underscores, with case preserved. It contains no dot, space, or other
character, and its lowercase form is not a Windows device name (`aux`, `con`,
`nul`, `prn`, `com1`–`com9`, `lpt1`–`lpt9`). A path is one or more segments
joined with `/`, with no empty, leading, or trailing segment. Two paths whose
lowercase forms are equal name the same path for every collision rule, because
built files share case-insensitive hosts and filesystems. Links, URLs, and
stored paths use the authored case. The first segment must not equal
`mokly-generated`, compared case-insensitively: that route prefix carries
Mokly's rendered documents and bundled stylesheets under the
[artifact path contract](./mokly-artifact-paths.md). This applies to derived paths, declared paths and root
`path` prefixes; later segments may use that name. Entries fail with the
attributed `invalid-path` diagnostic below; root prefixes use `config-invalid`.

A file or directory name used in derivation, an explicitly supplied slug, a
declared path, root prefix, or transparent name outside this grammar fails the
build under [diagnostics](#diagnostics). A declared path bypasses file and directory
grammar only for that entry; other entries using derivation in the same module
still validate their names. This lets a file whose file or directory name breaks this grammar, and that cannot be renamed, declare its path. The source path rule of [diagnostics](#diagnostics) still applies to that file. Mokly does not
rewrite names, so `Getting Started.md` is rejected rather than normalised, and
no segment is percent-encoded when written. `@mokly/viewer/data` exports
`isPathSegment`, `isEntryPath`, and `isWindowsDeviceName` as the shared
implementation of this grammar.

## Folders And Leaves

A path is either a folder path or a leaf path. A folder exists when at least
one entry's path lies below it; it has no independent definition and no
status. A leaf is an entry. The same path may not be both a leaf and a folder
with these exceptions, which are the only ways a path has children:

- a screen or component with variants is a leaf whose children are exactly its
  variants;
- an index entry or index document is the page of its folder, and the folder's
  other members are its siblings in that folder.

A directory and a file that derive one path, such as `billing/invoice/` and
`billing/invoice.mockup.tsx`, are a [duplicate path](#diagnostics), because the
file's children could only be variants and the directory's members could not
be. Nesting is otherwise unlimited: a directory below an index entry's folder
is an ordinary folder.

## URLs

The catalogue URL of an entry is `/view/<path>/`. `build` writes the shell
stub at `view/<path>/index.html`, which a static host serves for that URL
without rewrites. Serve and the built shell also accept `/view/<path>` and
`/view/<path>/index.html` and normalise them to the canonical form in
history. A folder's own page shares the folder's path, so `/view/<folder>/`
opens its index entry. A path that names no current or removed entry opens the
missing view and never guesses. The
[artifact path contract](./mokly-artifact-paths.md) owns every document route
beneath `view/`, `static/`, and comparison generations, and the
[navigation contract](./mokly-navigation.md) owns in-shell routing.

## Diagnostics

Every message below is a build failure attributed to the files it names. In a
base commit, the same failures make Changes unavailable under the [comparison contract](./mokly-comparison.md#javascript-package-selection). A location is a
repository-relative POSIX path, followed by ` export <name>` for an entry module export.

| Code                  | Exact text                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `invalid-segment`     | `<location>: <field> <json> is not a valid path segment; use letters, digits, hyphens and underscores` |
| `invalid-path`        | `<location>: <field> <json> is not a valid path`                                                       |
| `invalid-source-path` | `<location>: the path has a backslash or a colon; rename the file or its directory`                    |
| `duplicate-path`      | `path <path> is defined twice:` then one `  <location>` line per definition                            |
| `case-collision`      | `paths <path> and <path> differ only by letter case:` then one `  <location>` line per definition      |
| `root-index`          | `<location> has no folder to be the index of; give it a path`                                          |
| `duplicate-index`     | `directory <dir> has two index documents: <name> and <name>`                                           |
| `unknown-link-target` | `<location>: link target <path> does not exist`                                                        |
| `moved-link-target`   | `<location>: link target <path> does not exist; it moved to <path>`                                    |

`<field>` is `file name`, `directory name`, `slug`, `path`, or `movedFrom`.
Root `path` and `transparent` errors use `config-invalid` as specified by
[configuration](./mokly-configuration.md#roots). `duplicate-path` lists locations in UTF-16 order. The
duplicate check runs after collapse and declared paths, so two slug-less
entries in one module, a file beside a same-named directory, and two roots
mapping onto one place all report it. `moved-link-target` is emitted instead
of `unknown-link-target` when the [move pairing](./mokly-moves.md) knows the
new path. HTML and Markdown link diagnostics use the link's one-based line
and column. The CLI inserts the source code after that location under the
[terminal error format](./mokly-terminal-errors.md#plain-compatibility).
Folder record diagnostics live in the
[folder contract](./mokly-folders.md#diagnostics); export collection
diagnostics live in the [entry module contract](./mokly-entry-modules.md).

The build fails with `invalid-source-path` for each matched file whose
repository path breaks the
[source path rule](./mokly-instances.md#optional-invocation-source). The
check covers a file that a folder record excludes too, but no folder record.

The build also fails with `invalid-source-path` for each defining module of a
JavaScript entry whose repository path breaks the rule. The defining module is
the module that calls the definition function, such as `defineScreen`. Its
path is the published `sourcePath` of the entry, under the
[export collection](./mokly-entry-modules.md#export-collection). So the check
also covers a helper module that no root matches. It covers no other module
of the bundle.

The repository path keeps each character of each file and directory name. In
the working tree, only the path separators of the platform become `/`. In a
base commit, the repository path is the Git name of the file: its path in the
Git tree of that commit. A backslash or a colon in a Git name stays a
character of a file or directory name on every platform. A file name of the
working tree can hold a backslash and a colon on Linux and macOS, and neither
on Windows. A Git name can hold both on every platform. On Windows, the
extraction of a base commit skips a module whose Git name holds a backslash or
a colon, under the
[source archive reads](./mokly-git.md#tree-blob-and-source-archive-reads), so
the check of the defining modules does not see such a module.

Each issue names the file by its repository path alone, with no export, line,
or column. In its build failure, each check lists one issue for each such
file, in the UTF-16 order of the repository path. When another discovery check
fails, the build reports that failure and none of these issues. The build
checks the defining modules only when discovery passes.

Decision: such a file fails the build, because a published source path is the
literal repository path, and the source path rule forbids a backslash and a
colon in it. Rejected: a path rule that allows a colon inside a segment,
because a first segment such as `my:specs` reads as a URL scheme, and an
escaped published path, because it is no longer the literal repository path.
Rejected: a skip of such a base file on Windows, because Changes would then
compare against an incomplete base with no diagnostic.

Decision by Cal on 2026-12-05: the build also checks each defining module,
because its path is the published `sourcePath` of its entry, and discovery
does not see a helper module that no root matches. Rejected: a check of every
module of the bundle, because it also fails a build for a module whose path
the build never publishes. Rejected: the path of the exporting entry module in
place of such a defining module, because the `sourcePath` would then name a
file that does not define the entry.

## Related Docs

- [Folders](./mokly-folders.md)
- [Entry modules](./mokly-entry-modules.md)
- [Markdown documents](./mokly-documents.md)
- [Moves](./mokly-moves.md)
- [Public authoring API](./mokly-authoring.md)
- [Artifact paths](./mokly-artifact-paths.md)
- [Configuration](./mokly-configuration.md)
