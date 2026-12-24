# Site Gallery

This is the gallery sub-contract of [Site](./site.md). Site owns the route
and the [consent rule](./site.md#gallery), which decides whose projects the
page lists. [Site design pages](./site-design-pages.md#gallery) owns the
look, and [Site delivery](./site-delivery.md) owns the files of the pictures
and the checks.

Decision: the gallery is a page of the static site, built from a list in this
repository. A switch in the project settings with a live page that the app
serves was rejected, because it needs a migration, a public list route, a way
to remove bad content and new legal text. A list that the site reads from the
API was rejected, because the site never calls the API. Live projects in
frames were rejected, because the site's security policy allows only its own
frames.

## The List

- One checked-in list names the listed projects, in the page's order. Each
  entry holds the workspace slug, the project slug, the project's name, a
  summary of one sentence, the catalogue screen that its pictures show and
  the date of the owner's agreement.
- The list holds no email address, because the repository is public.
- The page, the capture of the pictures, the link check of
  [Site delivery](./site-delivery.md#checks) and the
  [site mockups](./site-mockups.md#mockups) read this one list. No copy of
  the list exists, so no copy can drift.
- A listed project is public, its default branch has a ready publication, and
  the screens of that publication open for a reader with no account. A person
  checks each listed project when the list changes and when Mokly raises a
  [format version](../mokly-format-versions.md), because a stored publication
  keeps its format. Reason: the first page of a listed project then opens at
  once and uses no view sandbox minutes of the owner.
- Decision: each owner publishes again after a format change, and a person
  checks the list by hand. The viewer keeps reading one format. A daily check
  of the listed projects and a viewer that reads earlier formats were not
  chosen.

## Structure

Top to bottom, the page holds the hero, one card for each listed project and
the closing. The page has no floating panel and no script island of its own.

**Hero**: the kicker `Gallery`, the heading `Made with Mokly.` with the second
line `Open any project.`, and the lead `Real projects whose screens live in
Git. Each one opens in Mokly, with no account.` The page's description repeats
the lead.

**Cards**: one card for each entry of the list, in the list's order. The first
card is the selected frame.

- The whole card is one link, because it opens one place. The link opens the
  relative path `/{workspace}/{project}` of the app, where a reader with no
  account reads a public project, as
  [Navigation](./product-navigation.md#signed-out-readers) says. The link
  names no branch, commit or publication, so it opens what a project address
  opens, as [Viewer address state](./viewer-address-state.md#entry-and-resolution)
  defines.
- The card's frame label is `{workspace}/{project}`. Under its picture the
  card shows the project's name as a heading, the summary of the list and
  **Open →**. The link's accessible name is "Open" and the project's name, and
  the summary describes the link.
- The card shows the picture of the page's scheme. Each listed project has a
  light and a dark picture of the same screen. Reason: a light picture glares
  on the dark page. The picture repeats the name beside it, so it is
  decorative.
- A picture shows one of the project's own screens, as its ready publication
  draws it, with invented data and no personal data. The owner approves the
  pictures. The pictures are files of the site, because the site loads images
  only from its own origin.
- The page shows no count of screens, because a saved count goes stale.

**Closing**: the heading `Add your project.` and the line `Is your Mokly
project public? Send its link to hello@mokly.ai.`, where the address is a
`mailto:` link. Reason: an owner agrees by email, so the page gives the
address.
