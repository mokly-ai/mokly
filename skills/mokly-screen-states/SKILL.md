---
name: mokly-screen-states
description: "Use when you design, draw, or change a screen or component in a Mokly catalogue, when you add variants or stories, when a screen needs a first-use, empty, loading, partial, error, long-content, or no-access state, or when you choose sample data for a mockup."
---

# Screen states

A screen is more than its filled, happy view. Users meet the other states
first: the empty list on day one, the slow network, the failed save, the
name that is too long. A mockup that shows only the filled view leaves each
of these states to chance in the product code.

Mokly shows each saved state of a screen as its own entry, at mobile and
desktop sizes and in each color scheme. Reviewers see every state beside the
others, and Changes compares each state on its own. Use this skill to choose
the states, draw them, and save them.

For every file format, field, and command, use the `mokly` skill and the
guide of the file type. This skill gives no format rules.

## Find the states of a screen

Ask these questions for each screen or component that you draw:

1. Where does its data come from? Each source can be slow, can fail, and can
   be empty.
2. How much data can it hold? Find the smallest and the largest real case.
3. Who sees it? Each role or plan can see other data and other actions.
4. What can the user do on it? Each action can be in progress, can fail, and
   can succeed.
5. What came before it? A first visit differs from a return visit.

Each answer gives a candidate state. Then keep a state only when it changes
the layout, the copy, or the actions. Skip a state that looks the same as
another one.

Always draw these states:

- The default state with typical, filled data.
- The empty state, when the screen shows a collection.
- The error state, when the screen loads or saves data.
- The longest-content state.

Add the others from the table below when the questions above find them.

## What each state shows

| State          | It happens when                                      | It must show                                                                 | It must not show                                                       |
| -------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| First use      | The user has created nothing yet.                    | What the screen is for, in one line, and the one action that starts it.      | A product tour, fake records, or three equal calls to action.          |
| Empty          | A collection has no items, or a filter matches none. | What is absent, and the action that changes it, such as Clear filters.       | The first-use message for a filter that matches nothing.               |
| Loading        | The user waits for data.                             | The layout of the loaded screen, with placeholders in the shape of the data. | A full-screen spinner when the frame of the screen is already known.   |
| Partial        | One part loaded and another part failed or is slow.  | The loaded parts, and a local message with a retry on the failed part.       | A full-screen error that hides the data that did load.                 |
| Error          | The whole screen could not load.                     | What failed, and one recovery action. The navigation stays.                  | Error codes, stack traces, blame, or a cause that nobody knows.        |
| Long content   | Names, titles, and lists reach their real maximum.   | Wrapping or truncation that keeps each full value reachable.                 | Text that overlaps, pushes actions off the screen, or breaks the grid. |
| Minimal        | One item, one short word, a zero.                    | A layout that still looks complete.                                          | Large empty gaps, or a column that collapses.                          |
| No access      | The user lacks a permission or a plan.               | Who can give access, or what the user can do instead.                        | The protected data, or controls that look usable but are not.          |
| In progress    | An action runs, such as a save or an upload.         | Which action runs. The other controls keep their state and the input stays.  | A frozen screen, or a second submit button that still works.           |
| Invalid input  | A form value fails a rule.                           | The message at the field, and the value that the user typed.                 | A cleared form, or one message at the top for many fields.             |
| Success        | An action completed.                                 | A short confirmation, and the next step when the user needs one.             | A paragraph of celebration, or a dead end.                             |
| Destructive    | The user is about to delete or replace something.    | The name of the object and the consequence that matters for the decision.    | A generic "Are you sure?" with OK and Cancel.                          |
| Offline, stale | The app works without a connection or with old data. | What the user sees is old, and when it was current.                          | An error for data that is still useful.                                |

## Save each state in the catalogue

- Save each state as a saved state of its entry: a variant of a screen or a
  component, or a story in a stories file. The guide of the file type gives
  the fields.
- Drive the state with props. One render body draws every state, so a change
  to the layout reaches each state at once.
- When a state needs a very different tree, give it its own entry. The
  props-and-variants guide says when.
- Put a state where it belongs. A busy button is a state of the button
  component. A failed page load is a state of the screen.
- Give each saved state a title that names the situation of the user, such as
  "No invoices yet" or "Card declined". Do not name it after the code, such
  as "error-2" or "state B".
- Do not save a state for mobile, desktop, light, or dark. Mokly renders those
  views of every state itself.
- Use the components of the repository in every state. An empty state or an
  error banner is often a component that already exists.
- When a flow passes through a state, a flow step can name that saved state.
  See the `mokly-user-flows` skill.

## Write realistic sample data

Sample data decides whether a reviewer can trust the picture. Write data that
a real user of this product could have.

- Use invented people and companies. Never copy real customer data, real
  emails, or secrets into a mockup.
- Mix short and long names, and names from different languages.
- Use the real formats of the product for dates, money, units, and
  identifiers.
- Make numbers agree. A total equals the sum of its lines. A count equals the
  rows that the screen shows or says it hides.
- Use fixed dates and times. A render must not read the clock or random
  values. The `mokly` skill says why.
- Keep one set of sample data across the screens of a flow. The customer who
  signs up in step one has the same name in step three.
- When the file type can import modules, keep shared sample data in one
  module beside the mockups. Follow the existing entries of the repository.
- Put the longest real value into the long-content state: the longest name,
  the largest amount, the most rows, the longest translation.
- Do not write placeholder text such as lorem ipsum, "Test User", "Item 1",
  or "foo".
- Keep sample data in the mockups. Product code reads real data.

## Write the copy of each state

- Lead with the outcome or the action that the user cares about.
- Say each thing once. A heading, its body, and its button form one message.
- In an empty state, name what is absent and give the action.
- In an error, say what failed and give one recovery action when one exists.
- Do not invent a cause, a retry time, or a status to sound helpful.
- Keep internal names, codes, and file formats out of the copy.
- Use the nouns and the tone of the existing screens of the repository.

## Check the states

1. Run the check of the `mokly` skill until the strict build passes.
2. Look at each saved state in each viewport and color scheme. Use the
   `mokly-design-review` skill.
3. Compare the states side by side in the Variants list of the Browse tab.
   The layout must stay stable from one state to the next. Only the content
   and the actions change.

## Checklist

- [ ] Each screen has its default, empty, error, and longest-content states,
      when they apply.
- [ ] Each other state that the five questions found is saved, or skipped
      because it looks the same as another state.
- [ ] Each state is a variant or a story, driven by props, with a title that
      names the situation.
- [ ] No saved state exists only for a viewport or a color scheme.
- [ ] The sample data is invented, realistic, fixed, and consistent.
- [ ] The copy of each state names the outcome and the action.
- [ ] The strict build passes, and each state was looked at.
