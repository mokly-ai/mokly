# Storybook Links

Status: `storybook` and its `url` are still root fields, so the error names `roots[{n}].storybook.url`, and the keys use the Storybook folder of each root. [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the field to the part. A literal Storybook id that is empty, that holds a tab, a line feed, or a carriage return, or that ends in another control character from U+0000 to U+001F can still give a story URL, which opens another story or none. The [link id check item](../../plans/follow-ups/storybook-link-id-url-check.md) keeps a URL only when it gives back the exact id.

This page continues the [Storybook stories contract](./mokly-storybook.md). It
defines how each page of a stories entry links the same story in the
published Storybook of its [part](./mokly-configuration-parts.md). The
published Storybook is the Storybook that the project deploys, at the address
that the part gives.

Decision: an optional Storybook URL gives each story page a link to its story,
because the link is small and useful for every team. An "Open in Mokly" addon
for Storybook was rejected, and so was a view of Changes in Storybook's
sidebar.

## The Storybook URL

The object form of a part's `storybook` field can give `url`, the address of
the part's published Storybook. The object form needs `config`, the
[Storybook folder](./mokly-storybook.md#storybook-folders), also when it gives
`url`. For example, a part with one root:

```json
{
  "roots": [{ "dir": "src" }],
  "storybook": {
    "config": ".storybook",
    "url": "https://storybook.example.com/"
  }
}
```

The [validation rules](./mokly-configuration.md#validation) give the values
that `url` accepts. For any other value, the `config-invalid` error names
`storybook.url`, or `parts[{p}].storybook.url` in the parts shape, under the
[setting names](./mokly-configuration-parts.md#checks-and-messages). A part
without `url` gives the pages of its stories no story URL.

Decision: `url` accepts only `http:` and `https:` addresses, because an
address with another scheme, such as `javascript:`, is unsafe in a link. An
optional `config` was rejected, because the object form would then have a
second meaning for a part with a root without `dir`.

`url` is not a render input. A change of `url` changes only the story URLs of
the read model. It changes no document, view, or comparison. Render and
comparison keys use the effective Storybook folder of each part. Decision: the
link does not change what a story renders, so a render input was rejected.

## Storybook Ids

Storybook's default indexer reads the stories file to assign its published id,
such as `example-menu--collapsed`. The [entry rules](./mokly-storybook.md#the-entry-and-its-variants)
identify each Mokly story by its file path, `#`, and export name.
A literal `parameters.__id` on the story supplies the full published id.
Otherwise, the indexer makes the id from two halves, which `--` joins:

- The first half comes from the meta `id`. Without a meta `id`, it comes from
  the title of the file.
- The second half comes from the export name of the story, such as
  `Collapsed`.

The indexer skips meta fields supplied by a spread. These fields add nothing
to the id.

The first `stories` entry of the `main.*` of the part's Storybook folder that
matches the file gives the title of the file, as in Storybook. That title is
the meta `title`, with the `titlePrefix` of that entry in front of it. A file
without a meta `title` takes the auto title of that entry, which Storybook
makes from the path of the file. When no `stories` entry matches the file, the
title is the meta `title` alone.

The [Storybook main file rules](./mokly-storybook-main.md) say when
Mokly reads `main.*` for these entries. In Serve, an edit of that `main.*`, or
of a local file that its load reads, updates the Storybook ids.

A file that the indexer cannot parse has no Storybook id. A file that has no
meta `id`, no meta `title`, and no matching `stories` entry also has no id.
Its pages have no story URL, and Mokly gives no warning.
Decision: such a file gets no link. A guessed id was rejected, because it
opens a missing story, and so was a warning, because it would fail
`--strict`.

## Story URLs

A page has a story URL when the part of its stories file gives `url` and its
story has an id the Storybook manager can open. Each half of the id, on each
side of `--`, must match Storybook's sanitized form. The story URL is the configured
`url`, with a `/` added to its path when the path does not end with one, then
`?path=/story/` and the Storybook id. For example, the URL
`https://example.com/storybook` and the Storybook id `example-menu--collapsed`
give `https://example.com/storybook/?path=/story/example-menu--collapsed`.

This address opens the story in Storybook's own manager. The configured path,
such as `/storybook/`, stays.

Decision: a literal id outside the sanitized form gives no link or warning,
because the link would open a missing story. Encoding the id was rejected
because the manager passes the decoded id to its preview unencoded.

## The Story Field

Each component entry of a stories file carries the field `story` in its record
of the [catalogue index](./mokly-shell-delivery.md#catalogue-index). The
parent and each variant carry it. No other entry carries it, and no removed
record carries it. The field holds these values:

- `name`: the name of the story that the page renders, under the
  [name rules](./mokly-storybook.md#names-tags-and-the-description). On the
  parent page, this story is the first included story, such as `Collapsed`.
  On a variant page, it is the story of the variant, such as `Expanded`.
- `url`: the story URL of the page, only when the page has one.

The field is optional and additive, so the index keeps its version under the
[version rules](./mokly-catalogue-serialization.md#versions).

## The Story And Storybook Rows

Details of a stories entry show a Story row with the story name, directly
below Source, on every page of the entry. The shell shows the Storybook row
only when the story URL is an absolute `http:` or `https:` URL with a host
and without user info. The row follows the Story row. The Storybook row holds a link with the
text `Open in Storybook`, which opens the story URL. The
[search rule](./mokly-folders.md#titles) also matches the story name. The
[component explorer design](./mokly-component-design.md#storybook-stories)
shows both rows.

Decision: the Story row and the search match let a reader who knows the
Storybook name of a story see and find the page that renders it. A Story row
without the search match was rejected, and so was the name of the first story
in the variant bar.

The link opens the story URL in a new tab, with `rel="noreferrer"`. An icon
and a screen-reader label say that the link opens a new tab. Decision: the
link opens a new tab, so the reader keeps their place, their prop edits, and
the page of a React host. The same tab was rejected, because leaving the page
discards the prop edits.

Every link of the shell that leaves the catalogue takes the form of this link:
its words, then the external-link icon, then the screen-reader label
`(opens in a new tab)`, and it opens a new tab with `rel="noreferrer"`.
Decision: one form serves every external link, so that later external links
look and read the same.

## Added And Removed Entries

The page of an entry that Changes reports as `added` has no Storybook row,
because the published Storybook does not hold that story yet. The page of a
changed story keeps its Storybook row. While `changesStatus` is not `ready`,
as in a catalogue without Changes, every page with a story URL shows its
Storybook row.

Decision: the shell leaves out only the links that Changes knows open a
missing story. A check of the story index of the published Storybook was
rejected, because the build would then depend on the network, or the shell
would contact the Storybook host on each visit.

The page of a removed entry shows neither the Story row nor the Storybook row.
Decision: a removed record has no `story` field, because its story can also be
gone from the published Storybook.

## Related Docs

- [Storybook stories](./mokly-storybook.md)
- [Mokly configuration](./mokly-configuration.md) and
  [configuration parts](./mokly-configuration-parts.md)
- [Folders and search](./mokly-folders.md)
- [Component explorer design](./mokly-component-design.md)
- [Shell delivery](./mokly-shell-delivery.md)
- [Catalogue serialization](./mokly-catalogue-serialization.md)
- [Changes](./mokly-changes.md)
