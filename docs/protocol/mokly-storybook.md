# Storybook Stories

Status: A story that a destructured declaration exports does not take its place in source order yet, so the parent page can be a later story. A type-only export with the name of a story lists that story twice. The story parent order item (`plans/follow-ups/story-parent-order-storybook-index.md`) decides the order of the stories, also for an authored `__namedExportsOrder`, a preview `storySort`, and a story with `!autodocs`. The saved props of a story can miss an arg that the setup of its folder adds or changes. So a render can keep an added arg that its request leaves out, and it can drop an arg that the setup turns into an element. The setup before describe item (`plans/follow-ups/storybook-setup-before-describe.md`) decides when the setup runs. Live stories wait for Milestone 4 of the live screens plan (`plans/live-screens.md#milestone-4-browser-compile-with-vite-and-storybook`).

## Stories Files

A stories file is a `*.stories.{ts,tsx,js,jsx}` file that a root matches. The
[render sidecar](./mokly-sidecar.md) reads each story through Storybook's own
story composition from `@storybook/react`, and it renders the story to static
markup. The sidecar applies the preview annotations of the story's
[Storybook folder](#storybook-folders) once to each story. Mokly reads the
composed args, argTypes, parameters, and tags of each story. When
`@storybook/react` does not resolve under the
[resolution rule](./mokly-storybook-main.md#the-framework-lookup), `bundle`
fails with `bundle-failed` that names the missing package.

Decision: the sidecar renders each story on the server, as it renders every
other entry, so Mokly keeps its usage and CSS evidence. A DOM emulator was
rejected, and so was a browser capture of failed stories or of every story.

Mokly reads these forms of stories files:

- CSF 2: a default-export meta and function stories with static `args` and
  `storyName` fields.
- CSF 3: a default-export meta and story objects.
- CSF Factories: stories from `meta.story()` on a meta from `preview.meta()`,
  without a default export. Mokly takes the meta and the preview of such a
  file from its stories.

## Storybook Folders

Each [part](./mokly-configuration-parts.md) has at most one Storybook folder.
The part's `storybook` field names it, as a folder path relative to the part's
[base folder](./mokly-configuration-parts.md#paths), or as an object whose
`config` field holds that path. Without the field, the part's Storybook
folder is `.storybook` in its base folder, when that folder exists. The
[configuration contract](./mokly-configuration.md#validation) validates a named
folder, and its [roots rules](./mokly-configuration.md#roots) say what two
parts that name one folder share. Decision: a part names its Storybook folder,
so a monorepo keeps the preview of each package's own Storybook. A folder for
each root was rejected, because each part has one setup, and a part with two
folders would have two. `mokly init --storybook` was rejected, and so was
composition with the framework package and its preview annotations.

Decision: a part without the field uses `.storybook` in its base folder, so
every path of a part resolves from its base folder, and each part finds the
Storybook of its own package without a field. Rejected: `.storybook` in the
repository root for every part, which gives a part of another package the
Storybook of the repository, and one default for each shape, which gives one
field two defaults. Rejected: no default, because a project with `.storybook`
at its root then loses the preview of its stories without a warning until it
names the folder. Rejected: the nearest `.storybook` upward from the base
folder, with or without a value that turns the default off, because Storybook
looks for `.storybook` only where it starts, so the search can give a part a
Storybook that its package never uses.

The object form can also give `url`, the address of the part's published
Storybook, under the
[Storybook link rules](./mokly-storybook-links.md#the-storybook-url).

The preview file of a Storybook folder is the first file of `preview` with
one of these extensions that exists in the folder, in this order: `.js`, `.ts`,
`.jsx`, `.tsx`, `.mjs`, `.mts`, `.mtsx`, `.cjs`, `.cts`, and `.ctsx`. This is
Storybook's own order. A part without a Storybook folder, and a folder without
a preview file, give their stories no preview annotations, and Mokly gives no
warning. The stories of a part get the preview of that part's folder, so two
parts with different folders give their stories different previews.

On the esbuild path, Mokly compiles a preview file with any of the extensions
above, and it gives Storybook each preview module in the form that Storybook
reads. So Storybook reads the same default and named settings from an ES
module and from a CommonJS file. Under the
[Vite adapter](./mokly-vite-adapter.md), the project's Vite setup compiles each
preview file as it compiles every other module. A preview file that the setup
cannot compile or evaluate fails with `bundle-failed`, as every other module
does.

The [Storybook main file rules](./mokly-storybook-main.md) define each read of
the `main.*` file of a Storybook folder. They say when each read runs, what a
failure gives, and which edits load the file again.

## Included Stories

The combined tags of a story start with Storybook's default tags, `dev` and
`test`, and Mokly's default tag, `mokly`. The tags of the preview, the meta,
and the story follow, in that order. A `!name` tag removes the tag `name`. A
story is included when its combined tags contain `dev` and `mokly`. So `!dev`
or `!mokly` in the preview, the meta, or the story leaves the story out,
unless a later tag adds the removed tag again. The meta's `includeStories`
and `excludeStories` filters also apply, as in Storybook. Mokly composes no
story that its tags or these filters leave out. Decision: Mokly applies
Storybook's own tag rule. `!dev` hides a story from Storybook's sidebar and
from Mokly, and `!mokly` hides it from Mokly only.

A stories file without an included story gives no entry and no warning.
Decision: such a file gives no warning, because a warning would fail `--strict`,
and Storybook's sidebar shows no story without the `dev` tag either.

## The Entry And Its Variants

A stories file with an included story gives one component entry at the path
derived from the file under the [path contract](./mokly-paths.md). A Storybook
title never changes a path. Decision: paths stay derived from the file. Paths
from Storybook titles and from Storybook's automatic titles were rejected, so
that no catalogue path changes.

The first included story in source order is the parent page. Its
[data args](#args-and-props) are the parent's props, and the parent's views
render that story. Each other included story is a variant at the parent's
path plus its export name as the slug. Its props are only its own data args,
and its views render that story. Mokly does not lay a variant's props over the
parent's props. The entry is a component entry, so the read model needs no new
kind. Decision: the first story is the parent page, as on
Storybook's docs page. The meta then needs no complete args, and no page
repeats the state of the first story. A meta page with a fallback and a
summary page were rejected. The parent and variants share one
[family detail file](./mokly-entry-details.md#files). Their index records use
the same [parent and variant rules](./mokly-catalogue.md#index-records) as
other component entries.

The story id is the file path, `#`, and the export name. `describe` lists
every included story of the generation. Mokly infers the schema, with its
required keys, from the props of every included story under the
[entry props contract](./mokly-entry-props.md#schema-inference). Each included
story renders with its own non-data args and exactly the data props of its
render request. A data arg that the render request leaves out is not in the
story's args. A requested data prop wins over a non-data arg of the story with
the same key, as Storybook lays extra args over the story's own args.

Decision: each story shows, edits, compares, and renders exactly its own args,
so that each story renders as in Storybook. A render that lays the requested
data props over the story's own args was rejected, because an optional prop
that a control unsets then keeps the story's value. Inheritance from a parent
with only the args that every story shares was rejected, and so was one schema
for each story, because some args then have no control.

Under the [story component use rules](./mokly-story-component-uses.md), each
other render of the meta's `component` records an instance of this entry.
Decision: such a render records a use with no change to the screens, so
projects get usage evidence as their screens are. Leaving such a render
unrecorded was rejected, and so was a `fromStories` helper that each screen
calls.

## Args And Props

Mokly classifies the args of a story by the composed argTypes of that story.
These argTypes include the argTypes that Storybook infers from arg values. For
example, Storybook infers the type `function` for a function arg. An arg is
not a prop when its argType has `control: false`, `table.disable: true`, an
`action`, or a `type` of `function`. An arg whose value is a React element, or
an array of React elements, is not a prop either. Such an arg stays out of the
props, the schema, and the fragment key without a warning. The story renders
with the file's own value for it. Every other arg whose value is not data
stays out of the props with the `props-not-data` warning of the
[entry props contract](./mokly-entry-props.md#schema-inference). The args that
remain are the data args of the story.

Each story render applies the argTypes `mapping` and `if` of its composed
story, as Storybook's own preview does. A mapped arg reaches the decorators,
the loaders, the `beforeEach` hooks, and the render with its mapped value. An
arg whose `if` condition does not hold is not in their args.

Decision: Mokly follows the composed argTypes and leaves React element args
out without a warning, so Storybook's own example stories pass `--strict`.
Leaving out function args only was rejected, and so were slots for React
element args. A React element arg gets no warning, because Storybook also
renders such an arg and cannot edit it.

## Controls

Story argTypes give control hints. They never change the prop schema. The
parent and each variant take their hints from the composed argTypes of their
own story. A story gives hints for every prop of the entry, also for a prop
that the story does not set. An argType's `options` give the choices of the
derived select. Its `control.min`, `control.max`, and `control.step` give the
bounds and the step of the derived number control. Its `name` and
`description` give the label and the help text of the control. The bounds
apply to the complete merged props during live validation. A saved arg
outside the bounds gives a `props-control-bounds` warning under the
[component controls contract](./mokly-component-controls.md).

## Names, Tags, And The Description

The entry's title is the last segment of the meta `title`. Without a meta
`title`, the entry's title is the display name of the meta's component, else
the component's name, else the slug derived from the file name under the
[slug rule](./mokly-entry-modules.md#slugs). A CSF Factories meta whose
`title` is `ComposedStory` counts as a meta without a `title`, because
Storybook writes that placeholder into a factories meta that has no title. A
variant's title is its story name as Storybook gives it: the `name` of a story
object, else the story's `storyName`, else its export name in start case, such
as `Large Button` for `LargeButton`. Decision: the catalogue shows the names of
Storybook's sidebar.

The entry's tags are the custom tags of the first included story. Each
variant's tags are the custom tags of its own story. A custom tag is a
combined tag that matches the kebab-case
[tag grammar](./mokly-authoring.md#entry-kinds), is not `mokly`, and is not one
of Storybook's built-in tags, such as `dev`, `test`, `autodocs`, and
`play-fn`. Mokly drops every other tag without a warning. Decision: Storybook
tags have no grammar, so a warning would fail `--strict` for normal stories
files.

A string `parameters.docs.description.component` of the first included story
is the entry's description. Mokly shows no story description, and each
variant keeps the entry's description. Decision: story descriptions stay
hidden, because the variants of a stories entry have no description of their
own.

## Story Setup

The [story setup rules](./mokly-storybook-setup.md) define how the sidecar
runs the loaders, the `beforeEach` and `beforeAll` hooks, and their cleanups.
They also define the globals that each view gives a story.

## Live Stories

A story of a part with `live` on is a [live screen](./mokly-live-screens.md)
in the Browse tab. In the browser, it composes with the same preview
annotations, decorators, args, argTypes `mapping` and `if`, globals, loaders,
and `beforeAll` and `beforeEach` hooks as its server render. Its cleanups run
when the frame unloads. No `play` function and no `afterEach` hook runs.

## Failed Stories

The [story failure rules](./mokly-storybook-failures.md) define what Mokly does
when a story cannot render. They define the failed view, its
`story-render-failed` warning, its error document, and the reason that both
give.

## Storybook Links

The [Storybook link rules](./mokly-storybook-links.md) define how each page of
a stories entry links the same story in the published Storybook of its part.
They define the Storybook URL of a part, the Storybook id and the story URL of
each story, the `story` field of the read model, and the Story and Storybook
rows of Details.

## Related Docs

- [Storybook main files](./mokly-storybook-main.md)
- [Root discovery](./mokly-root-discovery.md),
  [configuration](./mokly-configuration.md), and
  [configuration parts](./mokly-configuration-parts.md)
- [Render sidecar](./mokly-sidecar.md) and [live screens](./mokly-live-screens.md)
- [Entry props and variants](./mokly-entry-props.md)
- [Variants](./mokly-variants.md)
- [Build warnings](./mokly-build-warnings.md)
- [Sidecar definition transport](./mokly-sidecar-definitions.md)
