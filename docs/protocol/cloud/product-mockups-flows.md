# Product Mockup Flows

This page is part of the [Product mockup inventory](./product-mockups.md).

The site's separate tour belongs to Design at
`marketing-site/tour`.

- `app/flows/onboarding`: app/account/sign-up → app/account/magic-link →
  email/sign-in → app/account/create-workspace → app/account/install-app →
  app/account/choose-repository → app/account/project-created →
  app/viewer/branch/live/starting.
- `app/flows/browse`: app/viewer/branch → app/viewer/menus/command-palette/threads →
  app/viewer/pull-request → app/viewer/menus/command-palette/history →
  app/viewer/menus/share.

- `app/flows/invitation`: app/settings/members →
  app/settings/members/invite → email/invitation →
  app/account/sign-in → app/account/invitation-accept.
- `app/flows/cli-login`: app/account/project-created/empty →
  app/account/oauth-authorize → app/account/oauth-code.
- `app/flows/desktop-sign-in`: app/account/sign-in/desktop →
  app/account/sign-in/desktop/waiting → app/account/oauth-authorize/desktop →
  app/account/oauth-authorize/desktop/done → app/account/callback.
- `app/flows/private-project`: app/account/choose-repository →
  app/account/choose-repository/private → app/account/choose-repository/private/opening →
  app/settings/billing/repository-step → app/account/choose-repository/private/team →
  app/account/project-created/private → app/viewer/branch/live/starting.
- `app/flows/agent`: app/viewer/branch/agent/loading →
  app/viewer/branch/agent/working → app/viewer/branch/agent.

- `app/flows/threads`: app/viewer/threads → app/viewer/threads/new →
  app/viewer/threads/starting → app/viewer/threads/menu →
  app/viewer/menus/command-palette/threads.

The two email steps use the Design screens in [Email](./email.md). A journey
may include a Design screen when that document is what the reader sees next.

Onboarding ends inside the new project's viewer, where its Open project action
reaches the default branch's first build running in the stage; a journey may
use a named state entry as a step when that state is part of its scenario, and
the entry is still the owning screen for it. Browse follows Cal from the branch he is reading, through the palette's Threads tab into a pull request, then its history and its link. Agent follows Cal from the
start of a thread's sandbox through a working turn to a finished turn, and then
through a message with files and one with a selection. Threads follows Cal from
the panel through the New thread box, the start and a thread's menu to the
palette. The private project journey follows a Free owner through
Upgrade and the Checkout landing to the repository step on Team and the first
build. The steps omit Stripe's Checkout page.

UseCaseStep has no viewport selector. Serve shows each journey under the
package's [use-case rule](../mokly-shell-canvas-stage.md#use-case), unchanged.
Browser tests walk the same owning mobile screens through Browse.

Every flow step reuses an existing owning screen and reciprocally lists the
flow path through `useCasePaths`; steps use `screenPath`.
The onboarding flow follows Cal. Canonical artboards keep their own
account identities; flows never silently substitute a different actor.
Entry metadata describes state transitions; it does not insert annotations into
the artboard. State examples are reachable as their owning screen's variants
and through contextual recovery links; mockups do not simulate real authentication or
write operations.
