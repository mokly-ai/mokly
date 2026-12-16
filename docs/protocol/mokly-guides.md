# Mokly Guides Contract

Status: The setup guide and the CLI reference page of `init` do not exist yet. Agent-first onboarding (`plans/agent-first-onboarding.md#milestone-1-public-protocol-and-guides` in `mokly-ai/mokly-cloud`) adds the setup guide, and its Milestone 3 (`plans/agent-first-onboarding.md#milestone-3-mokly-init` in `mokly-ai/mokly-cloud`) adds the `init` page with the command.

## Scope

This contract makes this repository the owner of the versioned
documentation for the public Mokly CLI and catalogue. The guides are plain
Markdown shipped in `@mokly/mokly` beside the published protocol documents and
changelog. The public documentation site under `apps/site` renders these
files from the workspace `@mokly/mokly` package.

The site also owns its Mokly Cloud, Review and edit, changelog, legal, and
marketing pages. The package is the version boundary: the site renders the
guides, protocol documents, and changelog of the package version in the same
commit.

## Guide Sources And Routes

A guide lives at `docs/guides/<section>/<slug>.md`. Its directory is the
section id, its filename without `.md` is the route slug, and the cloud route is
`/docs/<section>/<slug>/`. Slugs use lowercase kebab-case.

Sections appear in this order:

| Order | Section id  | Title                  | Summary                                                                          |
| ----- | ----------- | ---------------------- | -------------------------------------------------------------------------------- |
| 1     | `start`     | Getting started        | Install Mokly, point it at your screens and open the catalogue.                  |
| 2     | `authoring` | Authoring              | Describe screens, components, flows, pages and documents in HTML and TypeScript. |
| 3     | `catalogue` | Catalogue              | Browse, search and compare the catalogue, and build the static site.             |
| 4     | `ci`        | Continuous integration | Publish a catalogue from a workflow on every branch.                             |
| 5     | `cli`       | CLI reference          | Every command, the options it takes and what it writes.                          |

The cloud site under `apps/site` may add `cloud`, `reference`, and `review`
sections. They are not valid section values in the `@mokly/mokly` guides.

## Frontmatter

Every guide starts with a `---` frontmatter block containing exactly four
single-line fields in this order:

```yaml
---
title: "Install"
description: "Add Mokly to the repository that holds your screens."
section: "start"
order: 1
---
```

`title`, `description`, and `section` are double-quoted JSON strings, without
YAML collections, aliases, tags, or multiline forms. `order` is an unquoted
base-10 integer. The fields mean:

- `title` is the page title and navigation label and is not empty.
- `description` is the page summary, has no leading or trailing whitespace, and
  contains 1 to 180 Unicode characters.
- `section` is one of the five ids above and equals the containing directory.
- `order` is positive and unique within its section. Pages in a section render
  in ascending order.

No other field is allowed. In particular, `status: ahead` is reserved for
cloud-owned pages and never appears in a packaged guide.

## Markdown Body

Guide bodies use CommonMark with GitHub-style tables and fenced code blocks.
Every fence names a language. The info string of an opening fence is the
language alone, except for an [HTML sample](#html-samples). The frontmatter
supplies the page title, so the body contains no level-one heading and does
not repeat that title. Body headings start at level two, and the same heading
text does not occur twice in one page.

Outside code fences, HTML is forbidden except for comments. Comments carry
release automation markers but render no reader-visible content. JSX, ESM
imports, MDX components, and other executable extensions are forbidden outside
code examples. Shell commands belong in language-labelled code fences.

## HTML Samples

A guide can show an HTML screen beside the view that it renders. An HTML
sample is a fenced code block whose info string is `html` and one more word,
`sample=<path>`:

````markdown
```html sample=specs/welcome.screen.html
---
title: Welcome
props: { name: Ada }
---

<main>
  <h1>Welcome, {{name}}</h1>
</main>
```
````

- `<path>` is the file's path from the project root, under the default
  `specs` root, such as `specs/welcome.screen.html`. It ends in
  `.screen.html`. A `/` separates its segments, and no segment is empty, `.`
  or `..`.
- The block holds the complete file: its front matter and its body, as the
  [HTML screen rules](./mokly-html-screens.md) define them.
- The sample renders alone. Its body uses no registered component and no
  `mock:` link.
- The documentation site under `apps/site` renders the sample beside its
  code, at each viewport and saved state. Any other Markdown reader shows an
  ordinary `html` code block, because CommonMark takes the first word of the
  info string as the language.

Decision 10, option C, makes the sample a general fence for every guide, not
a showpiece for one guide, because one fence serves every guide. The sample
mark is one info-string word, not an MDX component or embedded HTML, so the
guide stays plain CommonMark.

## Setup Prompt

The guide `start/set-up-with-an-agent.md` is the first guide of the `start`
section. It holds the setup prompt: the text that a person gives a coding
agent to set Mokly up in a repository. The prompt is the one fenced block of
the guide whose language is `text`. The docs site and the cloud app read the
prompt from that block when they build, so the package owns the prompt, as
it owns every install snippet.

The prompt tells the agent, in this order, to:

1. run `npx @mokly/mokly init`;
2. read the [agent skill](./mokly-agent-skill.md) that `init` installs, and
   follow it for every step;
3. install the dependencies;
4. write mockups of the three most important screens with the project's own
   components;
5. run the `mokly:check` script and fix every error until it passes;
6. give the person the command that serves the catalogue.

Its first line names the Markdown twin of the guide,
`https://mokly.ai/docs/start/set-up-with-an-agent.md`. It holds
`npx @mokly/mokly init` once, with no option, so that the cloud app can add
`--config` and the config path of a project to that command.

## Guide Links

Guide links use only these forms:

- another guide: `/docs/<section>/<slug>/`;
- one of the published protocol documents:
  `/docs/reference/<reference-slug>/`;
- the documentation or changelog site route: `/docs/` or `/changelog/`; or
- an absolute HTTP or HTTPS URL.

A fragment may follow an allowed route or absolute URL. A guide never links to
a repository file path, relative Markdown path, unversioned GitHub source, or
another cloud-owned route.

## Published Protocol Documents

The package ships all protocol sources, but the cloud Reference section
publishes only these documents in this order:

| Order | Package source                            | Reference slug     |
| ----- | ----------------------------------------- | ------------------ |
| 1     | `docs/protocol/mokly-export-delivery.md`  | `export-delivery`  |
| 2     | `docs/protocol/mokly-export-ownership.md` | `export-ownership` |
| 3     | `docs/protocol/mokly-upload.md`           | `upload`           |
| 4     | `docs/protocol/mokly-upload-exchange.md`  | `upload-exchange`  |
| 5     | `docs/protocol/mokly-navigation.md`       | `navigation`       |
| 6     | `docs/protocol/mokly-link-controls.md`    | `link-controls`    |
| 7     | `docs/protocol/mokly-pages.md`            | `pages`            |

The cloud renderer removes a published protocol document's first level-one
heading and uses it as the page title. It preserves fragment-only and absolute
HTTP(S) links. A relative link to another allowlisted protocol source maps to
that source's Reference route, retaining its fragment. Any other relative
repository link maps to the corresponding file at the package's immutable
release tag:

```text
https://github.com/mokly-ai/mokly/blob/v<package-version>/<repository-path>
```

Authors therefore keep protocol links relative. The cloud renderer resolves
and normalizes the target against the source document before applying this
mapping and rejects a path that escapes the repository.

## Versions And Releases

Guides write package versions as literals, never placeholders. Every semantic
version literal in `docs/guides/` equals the `@mokly/mokly` package version.
`start/install.md` uses it both in the pinned install command and in the
sentence naming the documented version. `ci/github-action.md` uses it as the
example Action `version`.

Those version-bearing lines are enclosed by these HTML comments:

```markdown
<!-- x-release-please-start-version -->

The version-bearing prose or fenced block is here.
<!-- x-release-please-end -->
```

Markers sit outside a fenced block rather than inside it. Each release PR
updates the marked literals to the new package version under the
[release management contract](./npm-release-management.md).

## Package Publication

A packed `@mokly/mokly` package contains the complete guide tree, all
protocol documents, and `CHANGELOG.md` beside the runtime files that the
[package contract](./mokly-package.md#packages) lists. The package excludes
tests, plans, examples, site sources, and repository-only tooling.

The cloud site reads documentation only from an installed package. It does not
copy an unpublished working tree or mix guides, references, or changelog text
from different package versions.

## Writing And Verification Rules

- Guides document only shipped commands, flags, fields, exports, and
  behavior. Guide examples run in the installed version. A guide never
  presents future target behavior as shipped.
- Use present tense for current behavior and conditional language for a
  target. Do not use "coming soon", invent customers or figures, or list
  unrelated absent features in place of actionable guidance.
- Prefer one concept per page and keep a guide around 200 lines or fewer.
- Use product nouns in headings. Put exact code identifiers in code spans,
  tables, or examples.
- Write reader-facing outcomes and actions. Keep internal schema, pipeline,
  environment, and implementation vocabulary out of headline copy unless it is
  itself the documented public interface.

Guide reference content matches the shipped interface:

- Each command has a CLI reference page. Its option table lists exactly the
  options that the command's help prints, except `--help` and `--version`,
  with the same value and short forms.
- The CLI options page lists every option of every command, with the same
  value and short forms and the commands that accept it.
- A `mokly` command line in a guide passes only options that its command
  accepts.
- A configuration field table lists every field of the `config.schema.json`
  object that it documents, except `$schema`, and no other field.
- Every name that a guide imports from `@mokly/mokly`, or lists in a table of
  exported types, is exported at that package path.

## Related Docs

- [Package and authoring contract](./mokly-package.md)
- [CI and npm release contract](./npm-release.md)
- [Release management contract](./npm-release-management.md)
