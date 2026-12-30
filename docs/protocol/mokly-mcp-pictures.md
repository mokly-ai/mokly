# Mokly MCP Pictures

This page gives the rules of the `render_entry` tool of the
[Mokly MCP server](./mokly-mcp.md). The tool makes a picture of one view of
the catalogue, as serve renders it now.

## Input

The `render_entry` tool takes `path`, and the optional `viewport`,
`colorScheme` and `fullPage`. `viewport` is `mobile` or `desktop`.
`colorScheme` is `light` or `dark`. `fullPage` is a boolean, and it has no
effect on a component.

## Answer

The tool returns a PNG picture of one view as serve renders it now. One text
line follows the picture:
"{path} · {Frame} · {Scheme} · {width} × {height} · revision {n}", such as
"example/screens/welcome · Desktop · Light · 1280 × 800 · revision 3".

- The frame is Desktop, Mobile or Reading. Reading is the frame of a page or
  a document without a viewport.
- The line of a component names Desktop.
- The line ends with " · cut at 4,000 pixels" when the server cut a side of
  the picture.
- The line ends with " · without content from other sites" when the browser
  ran without the sandbox of Chromium, as [Browser](#browser) says. This part
  comes after the cut part.

When the newest rebuild of serve failed or has not finished, one more text
follows the line: the [rebuild line](./mokly-mcp.md#rebuild-line).

## View Choice

A screen takes the first view of the index that matches the given values. The
index has mobile before desktop and light before dark.

A component always takes its desktop view, as its frame in the viewer does.
`viewport` has no effect on a component, as `fullPage` has none.

A page has one light document. A document has the colour schemes of its
catalogue.

## The Picture

The picture shows the document of the view as the frame of the viewer shows
it. The device scale factor is 1. The document has the colour scheme of the
view.

Scripts are off in the document and in each of its frames, as in the frame of
the viewer. Decision: the browser turns scripts off in each of its renderer
processes from their start, not only on the page, because a frame in another
process, such as a frame from another site, otherwise runs its scripts.

A screen lays out at the
[canvas frame](./mokly-shell-device-chrome.md#canvas-frames) of its viewport.
Desktop is 1280 × 800, and mobile is 390 × 844.

A page or a document lays out at the frame of the given viewport. Without a
viewport, it lays out at the reading frame, 760 × 800. That width is the width
of the widest reading frame of the viewer.

With `fullPage`, the picture of a screen, a page or a document takes the
content height, from the frame height to 4,000 pixels.

A component first lays out at the desktop frame. The server measures its
[content box](./mokly-frame-content-box.md). The component then lays out again
at its own frame, as the viewer sizes the frame of a component. On each axis,
that frame is twice the offset of the box plus the size of the box, rounded
up. Each side is from 1 to 4,000 pixels. Without a content box, the picture is
the desktop frame.

The picture follows the load, the fonts and the images of the document.

Decision: the frame sizes of the viewer and its documents with scripts off,
so that the agent sees what a member sees. Decision: a browser makes the
pixels. The render sidecar was rejected, because it returns HTML only.

The server first reads the document from serve, with a limit of 180 seconds.
At most two pictures run at a time, and later calls wait. A picture runs until
its browser has ended, also when its call is cancelled or reaches its limit
before that. Decision: two pictures, to bound the memory of the browsers in a
sandbox.

The picture and its line show one state of serve. After each picture, the
server reads the index again. When that read fails, or when its
`deploymentId` or its `live.generation` differs from the read before the
picture, the server takes the picture again from the newer index. An index
without `live` compares its `revision` instead. The line names the revision
of the read before the picture that the tool returns. When serve answers the
load of the browser with a status other than 200, the picture does not count.
If the index did not change, the tool gives the text of that status from
[Picture Errors](#picture-errors). A browser that gives no status, such as a
Chromium before version 109, skips this check, so only the index read after
the picture decides whether its picture counts. Decision: the server compares
the render inputs, not the revision, because serve also raises the revision
for a Changes state and for the usage of a first render, which keep each
pixel.

A picture shows the newest publication of serve. After an edit, serve
publishes again only when its rebuild ends, so a picture right after an edit
can show the catalogue before it. The rebuild line says so only while serve
reports the rebuild of that edit, so a picture without the line does not
prove that it shows the edit. `build_errors` waits until serve has taken the
edit.

## Picture Errors

| Case                                 | Text                                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No current entry has the path        | The catalogue has no current entry at {path}. Call list_entries for the paths.                                                                                                  |
| The entry is a use case              | {path} is a use case, which has no document of its own. Render one of its step screens: {steps}.                                                                                |
| No view matches                      | {path} has no {viewport} {colorScheme} view. Its views: {views}.                                                                                                                |
| A page with the dark scheme          | {path} is a page, which has only a light document.                                                                                                                              |
| A document without the scheme        | {path} has no {colorScheme} document. Its schemes: {list}.                                                                                                                      |
| Serve answers 404 for the document   | Serve has no document for {path} now. The catalogue changed while the picture was made. Try again.                                                                              |
| Serve answers 500 for the document   | Serve could not render {path}. Serve shows the cause only on its terminal. To see it, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores. |
| Serve answers another status not 200 | Serve answered {status} for the document of {path}.                                                                                                                             |

`{viewport}` and `{colorScheme}` are `any` when the call does not give them.
For a component, `{viewport}` is `desktop`, and the text lists its desktop
views only.
`{folder}` stays in the text as written. The command is the check of the
[catalogue validation guide](../guides/cli/check.md). Decision: the text names
that check, because the agent cannot read the terminal of serve.

## Browser

The server uses Chromium. It finds the browser at each call, in this order:

1. `MOKLY_BROWSER`, the absolute path of an executable.
2. The first of `chrome-headless-shell`, `chromium`, `chromium-browser`,
   `google-chrome-stable`, `google-chrome` and `chrome` in the absolute
   entries of `PATH`.
3. On macOS, the Google Chrome and the Chromium app bundles.

Decision: Mokly bundles no browser, because the Chromium of each platform is
about 150 MB, and the machine of the agent can install one. A bundled browser
was rejected for that reason.

Each picture starts its own headless browser with a private profile folder.
The folder has mode `0700`, and the server deletes it after the picture. It is
in the system temporary folder. When that folder is inside the checkout of the
server's working directory, the profile folder is in `/tmp` instead, or else in
`/var/tmp`. When the checkout holds each of them, the browser does not start.
Decision: no browser file goes into the checkout, because Git and the watch of
Serve would see it.

The browser writes its other temporary files into the `tmp` folder inside the
profile folder, so the server deletes them too. One of them is a socket. When
its path there would pass 107 bytes, or 103 on macOS, the browser uses the
folder that holds the profile folder instead, and a small folder of the browser
can stay there. The usual temporary folder of a macOS account is too long in
this way. Decision: a folder that stays costs less than a browser that does not
start.

The server controls the browser over a private pipe, not a network port. No
other local process can then control it. The browser ends when the server ends.
When a picture ends, fails or is cancelled, the server ends the browser and
each process that the browser started.

The browser runs in the sandbox of Chromium. When a browser with the sandbox
stops before it answers, the server starts the browser again without the
sandbox. When that browser answers, the server starts each later browser
without the sandbox too, for the rest of its run. When the server runs as
root, each browser starts without the sandbox. At the first browser without
the sandbox, the server writes one warning line to standard error:

```text
! The picture browser runs without Chromium's sandbox: {cause}.
```

`{cause}` is "the server runs as root", or else the error line of the browser
with the sandbox. Without an error line, it is "the browser in the sandbox
stopped before it answered".

A browser without the sandbox loads only the serve origin. Each request to
another origin fails, also a request to another port or another name of the
same machine. Such a picture can lack an image, a font or a frame that the
member's frame shows.

Decision: the sandbox first, because a document can load images, fonts and
frames from other sites, and the sandbox keeps their parsers away from the
rights of the server's user. A refusal of the picture without the sandbox was
rejected, because the sandbox cannot start as root and on many hosts.
Decision: a browser without the sandbox loads only serve, because its
renderers parse each image, font and frame with the rights of the server's
user. A picture that shows each site, as the member's frame does, was
rejected for that reason. Decision: a browser that also stops without the
sandbox turns nothing off, because its cause is not the sandbox.

The browser gets only the variables of the server's environment that it needs:
`HOME`, `PATH`, `TMPDIR`, `TZ`, `LANG`, `LANGUAGE`, the `LC_`, `XDG_` and
`FONTCONFIG_` variables, `DISPLAY`, `WAYLAND_DISPLAY`, and the proxy
variables. A relative or empty `TMPDIR` becomes the system temporary folder.
The browser then gets the folder of its temporary files as its `TMPDIR`.
Decision: the other variables, such as a credential of the agent, stay out of
the browser, so that content from other sites cannot read them.

A picture has a limit of 120 seconds, its retries included. The limit starts
when the call gets its first picture slot. It covers each retry as a whole: its
reads, its wait for a slot and its browser. No browser starts after the limit.
The index read after each picture is outside the limit and keeps its own limit
of [30 seconds](./mokly-mcp.md#index-reads). So a picture that finished in time
is the answer when that read ends after the limit and finds the same render
inputs. When it finds other inputs or fails, the call ends with the limit
error. Decision: the read keeps its own limit, so that a slow read does not
discard a finished picture.

| Case                                 | Text                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `MOKLY_BROWSER` is not valid         | MOKLY_BROWSER must be the absolute path of a Chromium executable.                                          |
| No browser is found                  | No Chromium browser was found. Install Chromium or Google Chrome, or set MOKLY_BROWSER to the path of one. |
| The picture passes its limit         | The browser did not finish the picture in 120 seconds.                                                     |
| The browser stops early              | The browser {program} stopped before it answered: {error line}.                                            |
| The browser does not start           | The browser {program} could not start: {cause}.                                                            |
| The browser cannot load the document | The browser could not load {url}: {cause}.                                                                 |
| The browser cannot make the picture  | The browser could not make the picture: {message}.                                                         |

`{error line}` is the last line of the browser's error output that holds
`:FATAL:`, or else its last line that holds text and does not end a stack
trace. Without such a line, it is "no output".
