# Plans

Implementation plans live here. Each plan is scoped to one coherent change and
stays aligned with the README and protocol docs. Each plan records its status
in the first paragraph below its title. This index lists the plan files that
remain in this branch. Work that waits until after a merge is a follow-up item
under [follow-ups](./follow-ups/).

## Active Plans

- [Captures at full CPU](./capture-window-full-cpu.md) — keep the capture
  window sliding when its bound is full, give base early renders their own
  threads, read captured stylesheets in parallel, and stop restarting healthy
  sidecars in `build` and `publish`.
- [Loading states match their content](./loading-states-match-content.md) —
  draw each wait of the app in the layout that it waits for, and show each
  write's wait on its own control.

## Completed Plans

- [Privacy retention alignment](./privacy-retention-alignment.md) — keep
  successful publications until project or workspace deletion, schedule
  operational and GitHub cleanup, state exact retention in the Privacy Policy
  and route workspace deletion through contact.

The old `mokly-ai/mokly-cloud` repository archived its earlier plans in
[PR #83](https://github.com/mokly-ai/mokly-cloud/pull/83). Its
[archived index](https://github.com/mokly-ai/mokly-cloud/blob/31e810bd0d9ea113f88968b109eda60074845078/plans/README.md)
links to those plans and records their earlier status.
