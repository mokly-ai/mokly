---
title: "Serve"
description: "Open the catalogue in your browser while you work."
section: "start"
order: 5
---

## Start the server

```shell
npx mokly
```

`mokly` on its own is `mokly serve`. It starts at port `4173`, prints the URL
and watches your sources. Navigation and previews are available immediately;
each screen is rendered when you open it, and the complete build and the
comparison with your Git base finish in the background.

To open the URL in your default browser as soon as the server is ready, run:

```shell
npx mokly --open
```

## Choose a port

If `4173` is taken, or Windows reserves it, Mokly tries each following port
until one is free. Ask the operating system for any free port with `--port 0`,
or name your own:

```shell
npx mokly serve --port 4300
```

A watched server keeps the port it resolved, so the URL stays the same across
restarts.

## Work without watching

```shell
npx mokly serve --no-watch
```

That serves one deterministic snapshot: the same fast start, without picking
up later edits.

Serve keeps the rendered catalogue in memory and writes nothing into your
repository. [Build](/docs/start/build/) the catalogue when you need it as files.

## What you can do there

Every entry has the address `/view/<path>/`, so the screen at
`specs/account/account-home.mockup.tsx` opens at
`/view/account/account-home/`. Browse the catalogue by folder, search it, see
every frame of a screen at once on a canvas that pans and zooms, inspect an
entry and the components on its frames, and compare a changed screen with its
base. The Catalogue section describes each of those.
