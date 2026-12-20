---
name: mokly-user-flows
description: "Use when a feature spans more than one screen in a Mokly catalogue, when you plan or write a use-case flow, *.use-case.yaml, or defineUseCase, or when the user asks for a user flow, a user journey, an onboarding, sign-up, or checkout path, or the failure paths of a feature."
---

# User flows

A reviewer judges a feature as a journey, not as single screens. The journey
shows where the user starts, what each step asks, what the user sees after
each action, and how the user recovers when a step fails.

In Mokly, a use-case flow puts existing screen entries in order. The
catalogue shows the flow as one row of step frames. The reviewer chooses
Mobile or Desktop and Light or Dark for every step at once. The title of each
step opens its screen.

For every file format, field, and command, use the `mokly` skill and the
use-case-flows guide. This skill gives no format rules.

## Decide whether the feature needs a flow

- Write a flow when the feature crosses two or more screens.
- Write a flow when a screen state depends on an earlier step, such as a
  confirmation after a payment.
- Do not write a flow for one screen and its states. Its saved states show
  those. See the `mokly-screen-states` skill.

## Design the flow

1. Write the goal in one sentence, with the user and the outcome. Example:
   "A team admin invites a colleague, and the colleague joins the team."
2. Choose the entry point. It is the screen where the user starts, such as a
   navigation item, a notification, a link in an email, or the action of an
   empty state. Start the flow on that screen, so the reviewer sees how the
   user finds the feature.
3. Draw the success path. Use the fewest steps that reach the goal. Each step
   is one screen, or one saved state of a screen.
4. End on the result. The last step shows the outcome on the screen where the
   user lands, such as the new member in the team list.
5. List the failure paths. Ask what can go wrong at each step: invalid input,
   no permission, a conflict, a declined payment, a lost connection, an
   expired link.
6. Keep the failure paths that change what the user sees or does. Each one
   ends on a recovery or on a clear stop.
7. Name the exits. Back and Cancel at each step go to a known screen. No step
   is a dead end.

## Build the flow in Mokly

- A flow names screens that already exist. It never defines a screen. Create
  each missing screen entry, or its saved state, first.
- A step can name a saved state of a screen. Save the failed, empty, or
  confirmed view of a screen as a state, then name that state in the step.
- One flow is one path. A flow has no branches. Save the success path as one
  flow, and each important failure path as its own flow.
- Let a failure flow repeat the first steps of the success flow, then leave
  it at the step that fails.
- Title each flow with its goal, such as "Invite a colleague" and "Invite a
  colleague who is already a member".
- Title each step with the moment of the user, such as "Enter the email" or
  "See the invitation sent". Do not repeat the screen title.
- The screen and the flow name each other. The use-case-flows guide says how,
  also for a saved state.
- Link the action that moves to the next step to the next screen. The links
  guide gives the forms. A reviewer can then click through the flow in the
  Browse tab.
- Keep one set of sample data across the steps. The email that the user types
  in one step appears in the next step.
- Reuse the screens and components of the repository. A flow is never the
  first home of a screen.

## What a reviewer judges in a flow

Use these questions when you draw a flow, and when you review one.

Entry:

- Can the user find the entry point from a place where the user already is?
- Does the entry point say what happens next?

Each step:

- Does the user know where they are?
- Does the step show the result of the previous action?
- Is there one clear next action?
- Does the button label match the title of the screen that it opens?
- Does the step ask for data that the product already has? Remove that
  question.

The whole path:

- Can one step go away, or can two steps become one?
- Do the nouns, the sample data, and the tone stay the same from step to
  step?
- Does the path work on mobile, with one hand and a small screen, as well as
  on desktop?
- Does the path work in each color scheme?

Failure and exit:

- Does each failure keep the input of the user?
- Does each failure say what failed and give one recovery action?
- Can the user go back or cancel at each step without losing work by
  surprise?
- Does each path end on a result, a recovery, or a clear stop?

## Check the flow

1. Run the check of the `mokly` skill until the strict build passes. A step
   that names a missing path fails the build.
2. Open the flow in the catalogue. Look at it on Mobile and on Desktop, and
   in each color scheme.
3. Click through the links of each step in the Browse tab.
4. A flow has no compare mode. To review a change, compare each changed step
   on its own screen in Changes. Use the `mokly-design-review` skill.

## Checklist

- [ ] The goal names the user and the outcome.
- [ ] The flow starts on the real entry point and ends on the result.
- [ ] Each step names an existing screen or saved state.
- [ ] Each important failure path is its own flow and ends on a recovery or a
      clear stop.
- [ ] Each step title names the moment of the user.
- [ ] The sample data and the nouns stay the same across the steps.
- [ ] Each step links to the next step.
- [ ] The strict build passes, and the flow was looked at in each viewport and
      color scheme.
