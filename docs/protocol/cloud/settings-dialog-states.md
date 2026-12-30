# Settings Dialog States

This is the pane state sub-contract of [Settings dialog](./settings-dialog.md):
what a pane draws while it loads and while it writes, how it reports a failure,
and how it edits a name or an address.

## Loading, Writes And Failures

Each pane has default, empty, loading and error states as defined by the
mockup inventory. Loading keeps the rail and pane landmarks, and each pane
draws its own [wait](./folio-chrome.md#compositions). While the settings scope
loads, the rail draws the sections that the address's scope gives an owner,
and the pane draws the requested pane's wait.
A pane that fails to load says so where the pane would be, with one retry.
A write that fails says why beside the control that made it, and that control
becomes the way to try again, so the operation is named by the control and the
cause by the message; a failure never appears beside a control that would do
something else. A refusal the unchanged request cannot overcome — a plan gate,
an active subscription, unavailable builds, an ineligible pull request, a
permission, a duplicate, a last owner, an existing member or an expired
invitation — keeps the control's resting label rather than relabelling it Try
again. Its cause and reference still draw in the same place. Both kinds draw
the [write failure](./folio-chrome.md#compositions) composition: one shared
fragment, the cause above the control and the reference Mokly answered with in
a collapsed `Details` disclosure beneath it. A failure raised in the browser —
a clipboard that refused the revealed key — carries no reference, so it draws
none. Pending forms name the operation on the control that sent it while it
runs — "Saving…", "Revoking…", "Making public…" — and refuse a second press
until it is done, as [write in progress](./folio-chrome.md#compositions)
defines; two writes in one pane each keep their own control, so the visibility
confirmation stays on screen and pressable while a name is being saved. A
pane that fails to load never closes the dialog.

When the free plan refuses **Make private** with `plan-required`, the
write-failure composition stays inside the visibility modal. An owner gets
**Upgrade**, which starts Checkout from the pane in one press, as
[Billing](./billing.md#upgrade) defines; every other project administrator
gets “Ask an owner to upgrade to Team.” The modal keeps the separate name
draft beneath it unchanged.

## Names And Addresses

Name and slug use separate controls, but each sends the full required update
body with the resource's current version. Owners and admins may change a
workspace slug; effective project admins may change a project slug. Each
pane shows the current address and the API's suggested recovery for a taken or
reserved value. A successful rename replaces the route with the current slug,
while old links keep resolving. `settingsProject` remains a project UUID so an
onboarding or settings draft keeps stable scope across a rename.

Address editing is a nested view of its owning pane. Its title replaces the
surface heading and dialog accessible name with “Workspace address” or
“Project address”; it adds no second pane heading. A successful address save
replaces the route with the current slug, refreshes the settings scope and
settles the saved draft, preserving the working page's viewer query and
settings state. Only a working route that names the edited resource changes
its slug segments. Settings over a static onboarding route retain that route
and its UUID scope parameters after a rename.

## Billing Returns

The success landing shows confirmation for up to thirty seconds, with a
final read at the end and no competing load. A Team read updates all panes
and the page below without a reload. A Free result after the wait shows **Still
confirming your subscription** with only **Check again**, which reads once
and shows the same state while Free. The success path never offers **Upgrade
to Team** again. A failed confirmation shows **Billing couldn’t load**, its
reference and **Try again**. A failed check stays beside **Check again** in the
write failure fragment. The pane clears `checkout=cancelled` at once and
`checkout=success` on Team or when the dialog closes, without adding history.

Each Billing opening over a product page replaces the signed-in account's
opening record before a compact route replaces the page. The record holds the
pane's workspace and the page path and query without the dialog keys or
`checkout`. It keeps dialog keys such as `settingsProject` apart, because that
project can give the pane its workspace. The record lasts one hour, the life of
a Checkout request, and serves only its [owner](./web-api-client.md#session-and-requests).

On a compact surface the bar goes back to the recorded opening page, or the
Checkout record's page while confirmation waits. Its label is the page's title:
the setup form's title, the viewer project's name, or the title of the settings
pane whose **Upgrade** started the Checkout. With no recorded page it goes to
the index. It says **Settings** for an index return and for a page with no known
title.

A recorded page and its title can name a private project. So they serve only a
reader whom the session read and the settings scope read give
[Billing access](./platform-model.md#roles) in the record's workspace. Until
then, and after a failed read, the bar says **Settings**. The bar, a Checkout
started from the route, and each return to the page follow this one rule.
A step back in the browser's history reads no record, so it needs no such
answer. While the wide route still reads, **Close** and the rail of its wait
take that step to the page when the same document opened settings over it.

Decision: the bar goes back to the page, so one press returns the reader
there. The browser's own Back alone was rejected, because the bar then offers
no way to the page. A compact layer over the page, with no change of address,
was rejected, because it changes how settings work on every compact screen.

A Checkout landing returns to the page where its Checkout started, as
[Return to the page](./billing-subscriptions.md#return-to-the-page) defines.
