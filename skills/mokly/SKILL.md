---
name: mokly
description: "Use when you create, change, or check Mokly mockups or a Mokly catalogue: mokly.config.json, *.screen.html, *.component.html, *.page.html, *.mockup.tsx, *.stories.tsx, *.use-case.yaml, _folder.json, Markdown documents in a Mokly root, or the commands mokly build, mokly serve, and mokly publish."
---

# Mokly

Mokly builds a static, browsable catalogue of product mockups from files in
the repository. Each screen renders at mobile and desktop sizes, in each
enabled color scheme. Changes compares the branch with its Git base. The
repository keeps its own components, styles, and renderer. Mokly reads them.

## Find the setup

1. Find `mokly.config.json`. Mokly searches upward from the current folder.
   A command can name another JSON file with `--config {path}`.
2. Read the configuration before you write an entry:
   - `roots` select the source folders. Without `roots`, the root is `specs`
     beside the configuration file.
   - `parts` hold several products, each with its own base folder, roots,
     renderer, and styles.
   - `colorSchemes`, `renderer`, `stylesheets`, and `compiler` change how
     entries render.
3. Run `npx --no-install mokly --version` to see whether the repository has
   Mokly. When it has none, follow the install guide below.
4. Read the guides of the installed version. See "Guides" at the end.

## Entry files

The default root patterns match these files. Custom `files` globs in a root
can match others.

| File                          | Entry                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `*.screen.html`               | A screen: YAML front matter, then an HTML body                                           |
| `*.component.html`            | A component with a custom element name and `propSchema`                                  |
| `*.page.html`                 | One complete HTML document                                                               |
| `*.mockup.ts`, `*.mockup.tsx` | `defineScreen`, `defineComponent`, `definePage`, `defineUseCase`, `defineFolder` exports |
| `*.stories.{ts,tsx,js,jsx}`   | A Storybook file: one component, its stories are variants                                |
| `*.use-case.yaml`             | A use-case flow                                                                          |
| `*.md`                        | A Markdown document                                                                      |
| `_folder.json`                | The title, order, and excludes of a folder                                               |

The catalogue path of an entry is the root `path` prefix, the folders below
the root, and the file name up to its first dot. A file named `index.*`,
`README.md`, or `index.md` is the own page of its folder. An entry opens at
`/view/{path}/`. Set `slug` or `path` to change the path. Set `movedFrom`
when you move an entry and change it in the same commit.

## Author an entry

Follow the existing entries of the repository first. Then apply these rules:

- Use the product components of the repository. Do not copy their markup
  into a mockup.
- Props are plain JSON data. Functions, React elements, and class instances
  are not props. Expose callbacks and icons as string keys.
- A variant has `slug`, `title`, and `props`. Its props replace top-level
  keys of the parent props. Nested objects do not merge. A variant has no
  variants of its own.
- Use variants for saved states, such as empty, loading, and error. Mobile,
  desktop, light, and dark are view axes, not variants.
- Every object in a `propSchema` has `additionalProperties: false`. A
  component requires `propSchema`. In TypeScript, write the schema `as const`.
- An HTML body is a fragment, without `html`, `head`, `body`, `base`, or
  `script`. Use `{{name}}` for an escaped value, `mokly-if="$flag"` for a
  boolean prop, and `mokly-viewport="mobile"` or `"desktop"` for one view.
- A component element name is lowercase, has a hyphen, and does not start
  with `mokly-`. A `$name` attribute passes a prop with its type.
- Give repeated uses of one component in a view different names with
  `mokly-instance` in HTML or `moklyInstance` in React. Keep the names when
  you reorder the uses.
- Link entries with `mock:{path}#{fragment}` in an `href`, with `to` and
  `fragment` on a control, or with `MockLink` in React. The fragment must
  exist in every view of the destination.
- The steps of a flow and the `useCasePaths` of each screen name each other.
  Change both when you add, move, or remove a step.
- Keep a render self-contained. It reads only its imports, props, slots, and
  render context. It does not read files, environment variables, the clock,
  or random values.
- Do not edit or commit generated output, such as `mokly-static/` and
  `.mokly-export-reservations/`. Git must ignore both.

## Check the work

Check every change before you say that it is done.

When the MCP tools `list_entries`, `render_entry`, and `build_errors` are
available, they read a running `mokly serve`:

1. Call `build_errors`. Fix each error that it lists, then call it again.
2. Call `list_entries` to find the path of each entry that you changed.
3. Call `render_entry` for each changed entry. Look at the picture in each
   viewport and color scheme that the change affects.

Then run the strict build. Without the MCP tools, run only the strict build:

```shell
npx mokly build --strict --no-changes --out {folder}
```

- `{folder}` is a folder that Git ignores, inside the repository and outside
  each source root. Check it with `git check-ignore {folder}`. A relative
  path resolves beside the configuration file.
- `--strict` makes each warning fail the build. `--no-changes` skips the Git
  comparison, so the check needs no base history.
- A failure exits `1` and prints `[mokly/{code}]` with the source and the
  cause. Fix the source and run the build again until it exits `0`.
- You can delete the folder after the check.

To let the user look at the catalogue, run `npx mokly serve`. It prints its
URL, starts at port `4173`, and watches the sources. Add `--open` to open a
browser. Serve keeps the catalogue in memory and writes nothing into the
repository.

Do not run `mokly publish` unless the user asks. It uploads the catalogue.

## Guides

The installed package holds the guides of its own version at
`node_modules/@mokly/mokly/docs/guides/{section}/{slug}.md`. In a workspace,
the package can be in the `node_modules` folder of the repository root. When
the package folder is missing, read the guides at
https://github.com/mokly-ai/mokly/tree/main/docs/guides. That branch can
describe a newer release than the installed one.

| Task                                     | Guide                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| Install Mokly, Node versions             | `start/install.md`                                                               |
| Create or read the configuration         | `start/configure.md`, `authoring/config.md`                                      |
| Write a first screen                     | `start/your-first-screen.md`                                                     |
| Write a screen in HTML or React          | `authoring/screens.md`                                                           |
| Write a component, slots, instance names | `authoring/components.md`                                                        |
| Props, schemas, variants                 | `authoring/props-and-variants.md`                                                |
| Mobile, desktop, dark, the renderer      | `authoring/viewports-and-color-schemes.md`                                       |
| Folders, folder order, tags              | `authoring/collections-and-tags.md`                                              |
| Use-case flows                           | `authoring/use-case-flows.md`                                                    |
| HTML pages, Markdown documents           | `authoring/pages.md`                                                             |
| Links between entries                    | `authoring/links.md`                                                             |
| Repeated chrome in Changes               | `authoring/review-ignore.md`                                                     |
| CSS, CSS Modules, assets, PostCSS        | `authoring/styles.md`                                                            |
| Storybook stories                        | `authoring/storybook.md`                                                         |
| The Vite adapter                         | `authoring/vite.md`                                                              |
| The catalogue screens                    | `catalogue/browse.md`, `catalogue/details.md`, `catalogue/search-and-filters.md` |
| Changes between a branch and its base    | `catalogue/changes.md`                                                           |
| The strict check                         | `cli/check.md`                                                                   |
| Build, serve, every option, exit status  | `cli/build.md`, `cli/serve.md`, `cli/options-and-exit-status.md`                 |
| Static hosting                           | `catalogue/export-and-host.md`, `cli/export.md`                                  |
| Publish, CI                              | `cli/publish.md`, `ci/publish-from-ci.md`, `ci/github-action.md`                 |
| Upgrade from an earlier release          | `start/upgrade.md`                                                               |

Use only the commands, options, and fields that the guides of the installed
version give. When you are not sure of an option or a field, read its guide.
