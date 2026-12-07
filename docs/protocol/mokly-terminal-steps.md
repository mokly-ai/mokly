# CLI Comparison Steps

Status: The steps of `build` and `publish` with Changes are interim. The [view pass progress and timings item](../../plans/follow-ups/view-pass-progress-and-timings.md) builds their final form.

The [terminal output contract](./mokly-terminal-output.md#spinner-lifecycle)
owns the output modes, the width rules, and the spinner line.

## Comparison Steps

While Changes runs in `serve`, `build`, or `publish`, the animated
`Comparing with <base>` label names the step that runs now. A space, a `·`
separator, and a space join the label and the step:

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

In `build` and `publish` with Changes, the base preparation shows no rendering
step, so the label keeps the earlier step. `rendering base catalogue` starts
when the [view pass](./mokly-build-pass.md) starts. It covers the whole view
pass, with the head and base renders, and the closing validation of both
sides. `finding changes` then covers the catalogue-wide comparison.

A step stays on the label until the next step starts or Changes settles. A
complete source or dependency cache entry shows no step of its own, so the
label keeps the earlier step. Each step label replaces the earlier frame
immediately, and the timer keeps the step on later frames.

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
