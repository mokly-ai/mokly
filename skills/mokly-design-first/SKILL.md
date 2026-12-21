---
name: mokly-design-first
description: "Use when the user asks to design first, to mock up a feature before the code, to draw the screens of a feature in Mokly and then build them, or to make the Mokly mockups the spec of a change."
disable-model-invocation: true
---

# Design first

In this workflow, the mockups are the spec. You draw or change the Mokly
mockups of a feature first. The user reviews them in the catalogue. Then you
write the product code to match them.

A mockup costs minutes to change. A screen in product code costs hours. A
reviewer who sees every state and every step before the code exists finds
the design faults while they are cheap.

This workflow uses four other skills. Load each one at its step:

- `mokly`: every file format, field, and command.
- `mokly-screen-states`: the states of each screen and their sample data.
- `mokly-user-flows`: the flows of the feature.
- `mokly-design-review`: the review before you hand over the mockups.

## 1. Understand the feature

1. Write the goal of the feature in one or two sentences: the user, the task,
   and the outcome.
2. Find the setup with the `mokly` skill.
3. Find the existing entries near the feature. Use `list_entries` when it is
   available. Otherwise, read the source roots of the configuration, or open
   the catalogue with `npx mokly serve`.
4. Find the components of the repository that the feature can use. Read the
   registered components in the catalogue and the shared UI code of the
   repository.
5. Ask the user each question that changes the design, in one message.
   Examples: who the user is, which roles exist, and which data the screen
   shows. Make a reasonable guess for each other open point, and write it
   down.

## 2. Plan the screens

1. List the screens that the feature adds or changes. Prefer a change to an
   existing screen over a new screen.
2. For each screen, choose its states with the `mokly-screen-states` skill.
3. Plan the flows with the `mokly-user-flows` skill: the entry point, the
   success path, and the failure paths.
4. Place each new entry beside the related entries, so that the catalogue
   tree mirrors the product. Follow "Place an entry in the tree" in the
   `mokly` skill. Name no folder for the source, such as Shared components or
   Design.

## 3. Draw the mockups

1. Write or change each screen entry with the components of the repository.
   Use the guide of each file type, as the `mokly` skill says.
2. Save each state with realistic sample data.
3. Write each flow from the saved screens and states.
4. Link each action that opens another screen to that screen.
5. Run the check of the `mokly` skill until the strict build passes.

When a component that the design needs does not exist, draw it as a
component entry of its own. Name it as a new component in the hand-over.

## 4. Review your own work

1. Run the `mokly-design-review` skill on every entry, state, and flow of the
   feature.
2. Fix each fault that it finds. Then look again.
3. Read Changes. Confirm that only the intended entries changed.

## 5. Hand the mockups to the user

Start `npx mokly serve` for the user, or tell the user to start it. Then send
one message with these parts:

- The goal of the feature, in one sentence.
- Each new or changed entry, with its address `/view/{path}/` and its saved
  states.
- Each flow, with its address.
- Each new component that the product code must add.
- Each guess that you made, and each open question.
- Each check that you ran, and each view that you could not look at.

Then stop and wait for the user. Do not write product code while the user
reviews the mockups.

When the user asks for changes, change the mockups, run steps 3 and 4 again,
and hand them over again.

## 6. Build the product to match

Start only after the user approves the mockups.

1. Build each screen and state as the mockups show it: the layout, the
   components, the copy, and the states.
2. Reuse the components that the mockups use. When the mockups render the
   product components of the repository, the product and the catalogue share
   the same code.
3. Connect the screens to real data. Sample data stays in the mockups.
4. Build each state that the mockups save, such as empty, loading, and error.
5. When the product code must differ from a mockup, change the mockup first.
   Tell the user what changed and why.
6. Run the tests and the checks of the repository.
7. Run the check of the `mokly` skill again. A change to a shared component
   can change other entries. Read Changes with the `mokly-design-review`
   skill.

## 7. Report

- The entries, the states, and the flows that you added or changed.
- The product files that you changed.
- Each place where the product differs from the approved mockups, and the
  mockup change that records it.
- Each check that ran, its result, and each check that you skipped.

## Checklist

- [ ] The goal names the user, the task, and the outcome.
- [ ] The existing entries and components were found before drawing.
- [ ] Each screen has its states, and each flow has its failure paths.
- [ ] The strict build passes, and the design review found no open fault.
- [ ] The user approved the mockups before the product code started.
- [ ] The product matches the mockups, or the mockups changed first.
- [ ] The final report names every check and every difference.
