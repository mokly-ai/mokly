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
| `*.screen.html`               | A screen in HTML                                                                         |
| `*.component.html`            | A component in HTML                                                                      |
| `*.page.html`                 | One complete HTML document                                                               |
| `*.mockup.ts`, `*.mockup.tsx` | `defineScreen`, `defineComponent`, `definePage`, `defineUseCase`, `defineFolder` exports |
| `*.stories.{ts,tsx,js,jsx}`   | The Storybook stories of one component                                                   |
| `*.use-case.yaml`             | A use-case flow                                                                          |
| `*.md`                        | A Markdown document                                                                      |
| `_folder.json`                | The title, order, and excludes of a folder                                               |

By default, the catalogue path of an entry is the root `path` prefix, the
folders below the root, and the file name up to its first dot. A Markdown
file named `README.md` or `index.md` is the own page of its folder. So is
another entry file whose name up to its first dot is `index`. An entry opens
at `/view/{path}/`. The guide of each file type says whether an entry can
declare `slug`, `path`, or `movedFrom`.

## Author an entry

Before you create or change an entry, read the guide of its file type in
"Guides". That guide gives the rules of the file type, such as props,
variants, schemas, template syntax, and component names. These rules differ
between file types, so do not apply the rules of one file type to another.
The strict build in "Check the work" reports each format error.

Follow the existing entries of the repository first. These rules apply to
every file type:

- Show product UI with the components of the repository. Do not copy their
  markup into a mockup.
- Show a saved state, such as empty, loading, or error, as a variant or a
  story, when the file type has them. Do not add one for mobile, desktop,
  light, or dark. Mokly renders those views itself.
- Link entries in the forms that `authoring/links.md` gives. Do not link to
  a URL or a file of the generated catalogue. A link fragment must exist in
  every view of the destination.
- When you move an entry, change every reference to its path, such as
  links, flow steps, and `useCasePaths`. When you also change its content in
  the same commit, declare its earlier path with `movedFrom` if its file
  type has that field.
- Keep the clock, random values, and runtime reads of files and environment
  variables out of a render. A view that reads them can keep a stale result.
- Do not edit or commit generated output, such as `mokly-static/` and
  `.mokly-export-reservations/`. Git must ignore both.

## Place an entry in the tree

The catalogue tree is the map of the product that the reader browses. The
tree has two sections: Specs and Components. Each folder path must tell the
reader where the entry is in the product. These rules apply to folders, root
`path` prefixes, declared `path` values, and folder titles:

- Name each folder for a product area, a screen family, or a group of
  components that the reader knows, such as Settings, Billing, Viewer, or
  Forms.
- Do not name a folder for its place in the repository or its role in the
  source. Words such as Shared, Common, Library, Design, Mockups, Specs,
  Misc, and Other tell the reader nothing about the product.
- Do not repeat the section. The Components section holds only components,
  so a folder named Components or Shared components adds nothing.
- Do not add a wrapper folder whose name adds nothing to the folder above
  it. Put its groups directly in that folder. A section whose top holds only
  one folder has such a wrapper, for example Components › App when only the
  app uses components.
- Group the entries of a folder in one way. Do not put one subfolder beside
  many loose entries of the same kind. Either group every entry, or group
  none.
- Group components by what they are for, such as Forms, Layout, or Status,
  not by the product area that uses them. Add a product level, such as App
  or Site, only when more than one product has its own components.
- One catalogue tree holds both sections. A folder shows in a section only
  when it holds an entry of that section's kind. So components and the
  screens of the same product area can use different top-level folders.
- Do not let a source folder name, such as `library` or `design`, become a
  catalogue folder.

After each change to a path, a root, or a folder record, build the catalogue
and read the folder path of each changed entry in each section, for example
Components › Viewer › Chrome › Top bar. Also read the top two levels of each
section as a whole. Each step must narrow the place in the product. When a
step repeats another step, names the source, or sits beside loose entries,
move the entries.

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
- `--strict` makes each warning fail the build, except base dependencies
  warnings. `--no-changes` skips the Git
  comparison, so the check needs no base history.
- A failure exits `1` and prints `[mokly/{code}]` with the source and the
  cause. Fix the source and run the build again until it exits `0`.
- You can delete the folder after the check.

To let the user look at the catalogue, run `npx mokly serve`. It prints its
URL, starts at port `4173`, and watches the sources. Add `--open` to open a
browser. Serve keeps the catalogue in memory and writes nothing into the
repository.

Do not run `mokly publish` unless the user asks. It uploads the catalogue.

For design work, also use the design skills when they are installed: `mokly-screen-states` for the states of a screen, `mokly-user-flows` for a flow of screens, `mokly-design-review` before you say that a mockup is done, and `mokly-design-first` when the user asks to design before the code.

## Guides

The installed package holds the guides of its own version at
`node_modules/@mokly/mokly/docs/guides/{section}/{slug}.md`. In a workspace,
the package can be in the `node_modules` folder of the repository root. When
the package folder is missing, read the guides at
https://github.com/mokly-ai/mokly/tree/main/docs/guides. That branch can
describe a newer release than the installed one.

| Task or file type                       | Guide                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Install Mokly, Node versions            | `start/install.md`                                                               |
| Create or read the configuration        | `start/configure.md`, `authoring/config.md`                                      |
| Write a first screen                    | `start/your-first-screen.md`                                                     |
| `*.screen.html`, `defineScreen`         | `authoring/screens.md`, `authoring/props-and-variants.md`                        |
| `*.component.html`, `defineComponent`   | `authoring/components.md`, `authoring/props-and-variants.md`                     |
| Mobile, desktop, dark, the renderer     | `authoring/viewports-and-color-schemes.md`                                       |
| `_folder.json`, `defineFolder`, tags    | `authoring/collections-and-tags.md`                                              |
| `*.use-case.yaml`, `defineUseCase`      | `authoring/use-case-flows.md`                                                    |
| `*.page.html`, `definePage`, `*.md`     | `authoring/pages.md`                                                             |
| Links between entries                   | `authoring/links.md`                                                             |
| Repeated chrome in Changes              | `authoring/review-ignore.md`                                                     |
| CSS, CSS Modules, assets, PostCSS       | `authoring/styles.md`                                                            |
| `*.stories.*`                           | `authoring/storybook.md`                                                         |
| The Vite adapter                        | `authoring/vite.md`                                                              |
| The catalogue screens                   | `catalogue/browse.md`, `catalogue/details.md`, `catalogue/search-and-filters.md` |
| Changes between a branch and its base   | `catalogue/changes.md`                                                           |
| Keys of the catalogue screens           | `catalogue/keyboard-shortcuts.md`                                                |
| The strict check                        | `cli/check.md`                                                                   |
| Build, serve, every option, exit status | `cli/build.md`, `cli/serve.md`, `cli/options-and-exit-status.md`                 |
| Static hosting                          | `catalogue/export-and-host.md`, `cli/export.md`                                  |
| Publish, CI                             | `cli/publish.md`, `ci/publish-from-ci.md`, `ci/github-action.md`                 |
| Upgrade from an earlier release         | `start/upgrade.md`                                                               |

Use only the commands, options, and fields that the guides of the installed
version give. When you are not sure of an option or a field, read its guide.
