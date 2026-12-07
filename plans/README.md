# Plans

Implementation plans live here. Each plan is scoped to one coherent change and
stays aligned with the README and protocol docs. Each plan records its status
in the first paragraph below its title. This index lists the plan files that
remain in this branch. Work that waits until after a merge is a follow-up item
under [follow-ups](./follow-ups/).

## Active Plans

- [Build memory when many views are added](./added-views-build-memory.md) —
  keep only the CSS observations that the closing comparison reads, share the
  addresses of the affected-consumer records, skip move signatures that cannot
  pair, and keep one copy of the rule records in a build.
- [Commit-ordered branch catalogue](./commit-ordered-catalogue.md) — make the
  catalogue that a branch or a pull request opens follow commit order, not
  upload order. Every design decision of the plan waits for the user.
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
