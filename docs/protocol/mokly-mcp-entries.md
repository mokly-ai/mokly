# Mokly MCP Entries

Status: The server has no `entry_details` and no `describe_element` yet. The private plan Agent selection context (`plans/agent-selection-context.md` of `mokly-ai/mokly-cloud`) adds both in Milestone 5 (`plans/agent-selection-context.md#milestone-5-mokly-mcp-tools`).

This page gives the rules of the tools of the
[Mokly MCP server](./mokly-mcp.md) that read the entries of the catalogue:
`list_entries`, `entry_details` and `describe_element`. Each reads serve as
[Index Reads](./mokly-mcp.md#index-reads) says. When the newest rebuild of
serve failed or has not finished, each answer ends with one more text, the
[rebuild line](./mokly-mcp.md#rebuild-line).

The JSON text of one answer of these tools holds at most 50,000 characters.
Decision: a bound, because a client refuses or saves aside a large tool
result, as Claude Code does past its limit.

## Entry List

The `list_entries` tool takes an optional `query`. It gives one JSON object
with `revision`, `changesStatus` and `entries`.

`entries` holds each current entry, its variants included, sorted by path. It
holds no removed entry. Each entry has these fields:

- `path`, `kind`, `title` and `sourcePath`.
- `variantOf`, on a variant only.
- `change`, which is `added`, `changed` or `unmodified`, only while Changes is
  ready.
- `viewports` and `colorSchemes`, on a screen.
- `colorSchemes`, on a component and on a document.
- `steps`, the paths of the step screens, on a use case.

`query` keeps the entries whose path or title holds it, in any letter case.

When the entries do not fit in one answer, the answer keeps the first entries
in path order that fit. It then adds `omitted`, the number of the other
entries, and `hint`, the text "Give query to narrow the list, such as a folder
of the paths." An answer that fits has neither field.

## Entry Details

The `entry_details` tool takes `path`, the path of one current entry. It reads
the index and the [detail file](./mokly-entry-details.md#files) of the
entry's family. It gives one JSON object with these fields:

- `revision`, and the `path`, `kind`, `title`, `sourcePath` and `variantOf`
  of the entry, as [Entry List](#entry-list) gives them.
- `description`, the description of the entry, when it has one.
- `props`, the complete props of a screen or a component.
- `steps`, the paths of the step screens, on a use case.
- `components`: each registered component that a view of the entry uses,
  sorted by path, with its `path`, `title` and `sourcePath`. A component
  entry does not list itself.
- `views`: each view of the entry, in the order of its index record, with its
  `viewport` when it has one, its `colorScheme`, and its `instances`.

`instances` holds the used instances of the view, in the order of the usage
records. Each has its `key`, its `id`, its `component`, which is the path of
its registered component, its `owner`, which is the key of the instance that
renders it or null for the entry, the `name` of its receiving slot when it
has one, and its `props`. `instances` is `pending` while the view waits for
its first render in serve, and `unavailable` when serve has no usage of the
view.

Decision: the tool gives the instances with their keys, because the context
of an agent message names an instance by its key. Decision: the source file
of each component, not the line of each instance, because a detail file
carries no source location.

When the answer does not fit, it keeps every field but `views`, then the
views in order with as many instances as fit. It then adds `omitted`, the
number of the instances that it leaves out, and `hint`, the text "Call
describe_element for one element, or render_entry for one view." An answer
that fits has neither field.

| Case                            | Text                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------ |
| No current entry has the path   | The catalogue has no current entry at {path}. Call list_entries for the paths. |
| Serve answers 404 for the file  | Serve has no details for {path} now. The catalogue changed. Try again.         |
| Serve answers another status    | Serve answered {status} for the details of {path}.                             |
| Another entry detail version    | Serve gives entry detail version {n}; this Mokly reads version {supported}.    |
| A detail file that is not valid | Serve gave details of {path} that this Mokly cannot read: {cause}.             |

`{supported}` is the entry detail version of the
[format inventory](./mokly-format-versions.md#version-inventory).

## Element Details

The `describe_element` tool takes `element`, an
[`ElementRef`](./mokly-element-references.md#element-reference) object, such
as the one that the context of an agent message gives. It finds the element in
the view that the description names, as serve renders it now, and describes
it.

- The view is the view of the description's `screenPath`, `viewport` and
  `colorScheme`. A `stepIndex` takes the view of that step's screen. A
  component takes its desktop view, as [View Choice](./mokly-mcp-pictures.md#view-choice)
  says.
- The tool loads the document of the view in the browser of
  [Mokly MCP pictures](./mokly-mcp-pictures.md#browser), with scripts off, at
  the frame size of [The Picture](./mokly-mcp-pictures.md#the-picture). The
  limits of a picture hold: 120 seconds for each call, and at most two calls
  of `render_entry` and `describe_element` at a time.
- The tool matches the description by the
  [matching rules](./mokly-element-references.md#matching) of the viewer,
  against the elements of the loaded document.
- Decision: a match in the browser of the server, as the viewer matches, so
  that the agent gets the same element that the member selected. A search
  of the source files was rejected, because a source file does not hold the
  rendered element.

The answer is one JSON object:

- `revision`, and `match`, which is `exact` or `guess`.
- `tag`, `id` and `className`, the values of the found element.
- `text`, the element's text content, with each run of white space as one
  space, cut to its first 500 characters.
- `html`, the outer HTML of the element, cut to its first 2,000 characters.
- `box`: `x`, `y`, `width` and `height` of the element's border box in CSS
  pixels, from the top left of the document.
- `styles`: the computed value of each of these properties: `display`,
  `position`, `width`, `height`, `margin`, `padding`, `border`,
  `border-radius`, `color`, `background-color`, `font-family`, `font-size`,
  `font-weight`, `line-height`, `gap`, `flex-direction`, `align-items`,
  `justify-content`, `opacity` and `box-shadow`.
- `component`: the instance region that holds the element, with its `key`,
  its `id`, the `path`, `title` and `sourcePath` of its registered component,
  and its `props`. A slot region gives the instance that owns the slot. An
  element outside every instance region, or in the root region of a
  component's own page, gives null.

A cut text ends with the mark " … {n} more characters", where `{n}` counts
the characters that it leaves out. Decision: a fixed list of styles, rather
than every computed style, because the full list has more than 300 values,
most of them defaults.

| Case                          | Text                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No current entry has the path | The catalogue has no current entry at {path}. Call list_entries for the paths.                                 |
| No view matches               | {path} has no {viewport} {colorScheme} view. Its views: {views}.                                               |
| No step has the index         | {path} has no step {stepIndex}. Its steps: {steps}.                                                            |
| No element matches            | No element of {path} matches this description now. The page changed since it was described. Call render_entry. |

A failed read of the document or of the browser gives the text of
[Picture Errors](./mokly-mcp-pictures.md#picture-errors) and of
[Browser](./mokly-mcp-pictures.md#browser).
