# Product Mockup Flows

This page is part of the [Product mockup inventory](./product-mockups.md).

The site's separate tour belongs to Design at
`design/site/tour`.

- `flows/product-onboarding`: product/account/sign-up → product/account/magic-link →
  design/email/sign-in → product/account/create-workspace → product/account/install-app →
  product/account/choose-repository → product/account/project-created →
  product/viewer/standalone/publish/publishing.
- `flows/product-browse`: product/viewer/standalone → product/viewer/switcher →
  product/viewer/pull-request → product/viewer/history → product/viewer/share.

- `flows/product-invitation`: product/settings/members →
  product/settings/members/invite → design/email/invitation →
  product/account/sign-in → product/account/invitation-accept.
- `flows/product-cli-login`: product/account/project-created/empty →
  product/account/oauth-authorize → product/account/oauth-code.
- `flows/product-desktop-sign-in`: product/account/sign-in/desktop →
  product/account/sign-in/desktop/waiting → product/account/oauth-authorize/desktop →
  product/account/oauth-authorize/desktop/done → product/account/callback.
- `flows/product-private-project`: product/account/choose-repository →
  product/account/choose-repository/private → product/account/choose-repository/private/opening →
  product/settings/billing/repository-step → product/account/choose-repository/private/team →
  product/account/project-created/private → product/viewer/standalone/publish/publishing.
- `flows/product-agent`: product/viewer/standalone →
  product/viewer/standalone/agent/new-branch → product/viewer/standalone/agent/loading →
  product/viewer/standalone/agent/working → product/viewer/standalone/agent.

The two email steps use the Design screens in [Email](./email.md). A journey
may include a Design screen when that document is what the reader sees next.

Onboarding ends inside the new project's viewer, where its Open project action
reaches the default branch's first build running in the stage; a journey may
use a named state entry as a step when that state is part of its scenario, and
the entry is still the owning screen for it. Browse follows Cal from the branch he is reading, through the switcher
into a pull request, then its history and its link. Agent follows Cal from the
branch he reads, through the + and the New branch dialog, the start of the new
branch's sandbox and a working turn, to a finished turn. The private project journey follows a Free owner through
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
