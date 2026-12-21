# Product Mockups: Checkout Landings

This inventory is part of
[Product mockups: settings](./product-mockups-settings.md). Its paths match the
current source and generated catalogue.

Each plan line that offers an owner a way to Team draws the one **Upgrade**
that [Billing](./billing.md#upgrade) defines. The catalogue cannot draw
Stripe, so **Upgrade** leads to the Checkout landing over its own page: the
Billing pane, with "Confirming your subscription…" in the plan's place and
nothing to press. On desktop the settings dialog lies over the setup form, or
over the blank stage that stands for the viewer page, and Close returns to
that page. On mobile the full-screen Billing route lies in the page's place,
and its way back returns to the page, named by the page's title, as
[Settings dialog](./settings-dialog.md#history-and-entry-points) defines.

| Path                                        | Belongs to                        | Drawn as | What it draws                                                                                      |
| ------------------------------------------- | --------------------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `app/settings/billing/repository-step`      | `app/settings/billing`            | Screen   | The step's Checkout landing, confirming over the step; on mobile, its way back is the step         |
| `app/settings/billing/cli-form`             | `app/settings/billing`            | Screen   | The CLI form's Checkout landing, confirming over the form; on mobile, its way back is the form     |
| `app/settings/billing/viewer`               | `app/settings/billing`            | Screen   | The landing of a branch's Team card, over the branch; on mobile, its way back names the project    |
| `app/settings/billing/viewer/pull-request`  | `app/settings/billing/viewer`     | Variant  | The landing of a pull request's Team card; Close and the way back return to the pull request       |
| `app/settings/billing/viewer/build`         | `app/settings/billing/viewer`     | Variant  | The landing of a plan-refused build's card; Close and the way back return to the build's page      |
| `app/settings/billing/viewer/agent`         | `app/settings/billing/viewer`     | Variant  | The landing of the Agent tab's Team card; Close and the way back return to the Agent tab           |
| `app/settings/billing/confirming/project`   | `app/settings/billing/confirming` | Variant  | The landing of the Project pane's Upgrade, over the viewer; on mobile, its way back is Project     |
| `app/settings/billing/confirming/workspace` | `app/settings/billing/confirming` | Variant  | The landing of the Workspace pane's Upgrade, over the viewer; on mobile, its way back is Workspace |

On the free plan, Private on `app/account/choose-repository` draws the
plan consequence, whose **Upgrade** for an owner starts Checkout and leads to
`app/settings/billing/repository-step`, the Checkout landing over the
step. The CLI form's **Upgrade** leads to `app/settings/billing/cli-form`.
On mobile, each landing's Billing route goes back to its form and names the
form's title.

`app/viewer/branch/plan` draws, as a screen beside
`app/viewer/branch`, the private project on the free plan whose stage
card offers an owner **Upgrade** beside the switcher;
`app/viewer/branch/plan-reader` is the same card read by everyone
else, with one sentence to ask an owner in place of the action, as
`app/viewer/branch/reader` is for the unpublished branch. Values and
copy come from [Billing](./billing.md). The owner's **Upgrade** leads to
`app/settings/billing/viewer`. The same card on
`app/viewer/pull-request/plan`, the plan-refused build's card on
`app/viewer/branch/build/failed/plan` and the Agent tab's Team card
on `app/viewer/branch/agent/plan` lead to its `pull-request`, `build`
and `agent` variants. On mobile, each Billing route goes back to the page of
its card and names the project.

The Project pane's visibility question after a plan refusal,
`app/settings/project/visibility/plan`, gives an owner **Upgrade**, which
leads to `app/settings/billing/confirming/project`. The question closed
when the tab left for Checkout, so on mobile that landing's way back returns
to `app/settings/project/public`, the pane of the project that is still
public. The Workspace pane's plan line, `app/settings/workspace/plan`,
gives an owner **Upgrade**, which leads to
`app/settings/billing/confirming/workspace`, whose way back returns to
that pane. On desktop, both landings lie over the blank stage of the viewer,
and Close returns to it.
