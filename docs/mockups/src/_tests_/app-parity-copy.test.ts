import assert from "node:assert/strict";
import { test } from "node:test";

import { signUpsClosedNotice } from "../fixtures/operator-switches";
import {
  causes,
  fieldRefusals,
  placeholders,
  providerMessages,
} from "../fixtures/product-states";

import { appSource } from "./app-parity-reads";

/**
 * Where each sentence the fixtures borrow is written in the product. One home
 * per sentence, because a fallback across three files lets a sentence move out
 * of one of them without anything noticing. `quoted` says whether the product
 * writes it as a string literal or as the text of an element.
 */
const causeHomes: Record<
  keyof typeof causes,
  { file: string; quoted: boolean }
> = {
  busy: { file: "api/form-error.ts", quoted: true },
  permission: { file: "api/form-error.ts", quoted: true },
  duplicate: { file: "api/form-error.ts", quoted: true },
  planRequired: { file: "api/form-error.ts", quoted: true },
  closedPullRequest: { file: "api/form-error.ts", quoted: true },
  buildsUnavailable: { file: "api/labels.ts", quoted: true },
};

/**
 * Where the entry screens write what their toast says about a provider's way
 * in: the one table of their providers. A refused start's description is the
 * refusal's own cause, which `causeHomes` places.
 */
const providerMessagesHome = "screens/account/entry-providers.tsx";

/**
 * Where each sentence a field draws is written. A form declares its own beside
 * the ownership it declares, so the sentence belongs to the one form drawing
 * it rather than to the shared copy every other form keeps.
 */
const fieldHomes: Record<
  keyof typeof fieldRefusals,
  { file: string; quoted: boolean }
> = {
  email: { file: "screens/account/entry-screen.tsx", quoted: true },
  keyName: { file: "api/form-error.ts", quoted: true },
  password: { file: "api/form-error.ts", quoted: true },
};

test("fixture copy is the application's own copy", () => {
  for (const [name, sentence] of Object.entries(causes)) {
    const home = causeHomes[name as keyof typeof causes];
    const text = appSource(home.file);
    assert.ok(
      text.includes(home.quoted ? '"' + sentence + '"' : sentence),
      name + " belongs to " + home.file,
    );
  }
  assert.ok(
    appSource("settings/panes/account-pane.tsx").includes(
      '"' + placeholders.name + '"',
    ),
  );
  for (const sentence of [
    providerMessages.github.refused,
    providerMessages.github.opensSoon,
    providerMessages.google.refused,
    providerMessages.google.opensSoon,
    providerMessages.emailInstead,
  ])
    assert.ok(
      appSource(providerMessagesHome).includes('"' + sentence + '"'),
      sentence + " belongs to " + providerMessagesHome,
    );
  assert.ok(
    appSource("screens/account/entry-copy.ts").includes(
      '"' + signUpsClosedNotice + '"',
    ),
    "signUpsClosed belongs to screens/account/entry-copy.ts",
  );
  for (const [name, sentence] of Object.entries(fieldRefusals)) {
    const home = fieldHomes[name as keyof typeof fieldRefusals];
    assert.ok(
      appSource(home.file).includes(
        home.quoted ? '"' + sentence + '"' : sentence,
      ),
      name + " belongs to " + home.file,
    );
  }
});
