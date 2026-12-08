# CLI Comparison Steps

Status: In `build` and `publish` with Changes, the base steps do not show on the `Preparing catalogues` label yet. They show on the `Comparing with <base>` label, and that label also shows `rendering base catalogue` during the view pass. The [view pass progress and timings item](../../plans/follow-ups/view-pass-progress-and-timings.md) moves the base steps and leaves only `finding changes` on that label.

The [terminal output contract](./mokly-terminal-output.md#spinner-lifecycle)
owns the output modes, the width rules, and the spinner line.

## Comparison Steps

While Changes runs in `serve`, `build`, or `publish`, the animated label names
the comparison step that runs now. A space, a `·` separator, and a space join
the label and the step:

```text
  ⠋ Comparing with origin/main · installing base dependencies
```

| Step       | Starts when                                         | Label text                     |
| ---------- | --------------------------------------------------- | ------------------------------ |
| Reading    | Changes begins to read the base commit.             | `reading base catalogue`       |
| Extracting | The source cache writes the base commit's files.    | `extracting base sources`      |
| Installing | The dependency cache installs the base packages.    | `installing base dependencies` |
| Rendering  | The base catalogue begins to render.                | `rendering base catalogue`     |
| Comparing  | Both sides are ready and the classification begins. | `finding changes`              |

In Serve, each step shows on the `Comparing with <base>` label. In `build` and
`publish` with Changes, the base steps `reading base catalogue`,
`extracting base sources`, and `installing base dependencies` show on the
`Preparing catalogues` label, such as
`Preparing catalogues · installing base dependencies`. The
`Comparing with <base>` label shows only `finding changes`, after the
[view pass](./mokly-build-pass.md) and its closing validation. The step
`rendering base catalogue` shows only in Serve. The
[progress contract](./mokly-terminal-progress.md#phases) gives the phases of
`build` and `publish` and the decision that places these steps.

A step stays on its label until the next step starts, its phase ends, or
Changes settles. A complete source or dependency cache entry shows no step of
its own, so the label keeps the earlier step. Each step label replaces the
earlier frame immediately, and the timer keeps the step on later frames.

In rich output, the step never reaches a durable line. `Changes ready` and
`Changes unavailable` keep their form and their duration. A forced-rich pipe
shows no step, because it does not animate the spinner. Plain `build` and
`publish` print each step as a
[step line](./mokly-terminal-progress.md#plain-lines), and plain Serve shows no
step. In Serve, a step of a replaced comparison never changes the label of the
comparison that replaced it.

In Serve, [eager base preparation](./mokly-eager-base-preparation.md#reporting)
shows no step and changes no label before its classification adopts it. At
adoption, the label starts as for any comparison. Serve then shows each step
that the eager work reached, in the order in which the steps started, and then
each later step when it starts. So the steps and their order are the same with
and without eager preparation. Only their timing differs.

Decision: show the step on the one spinner line. Rejected: one durable line
for each step, because watched Serve compares again after each change, and the
repeated lines would fill the terminal.
