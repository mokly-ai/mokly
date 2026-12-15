import { listedPerson, menuPerson } from "../../../fixtures/presence";
import type { PresencePerson } from "../../../fixtures/presence";

/**
 * Where the presence drawings lead. A person's row in the list of people, and
 * Go to and Follow in their menu, take the person, so each leads to a drawing
 * of that person, as the live menu keeps the person whose row the reader
 * chose. Where no drawing shows a person's outcome, the row or the item leads
 * nowhere, so no link opens another person's menu or place.
 */

/** The drawing of two people, beside which the other presence states stand. */
export const presencePath = "product/viewer/standalone/presence";

/** The drawing of many people, over which the menus open. */
export const manyPath = presencePath + "/many";

/**
 * The drawing of following, which Follow in Alex's menu opens: the reader
 * follows Alex onto the pull request.
 */
export const followingPath = presencePath + "/following";

/** The drawing of Alex's open menu, under Alex's avatar. */
export const personMenuPath = "product/viewer/standalone/person-menu";

/** The drawing of the list of people, a state of the person's menu. */
export const peoplePath = personMenuPath + "/people";

/**
 * The drawing of the menu that a row of the list opens in the list's place:
 * Jordan Lee's, under the control that opened the list.
 */
export const listedMenuPath = personMenuPath + "/from-list";

/** The drawings that show one person's outcomes. */
export interface PersonDestinations {
  /** The drawing of the person's open menu, which their row opens. */
  menu?: string | undefined;
  /** The drawing of the person's place, which Go to opens. */
  goTo?: string | undefined;
  /** The drawing of following the person, which Follow opens. */
  follow?: string | undefined;
}

/**
 * The people whose outcomes a drawing shows. Alex reads the pull request,
 * and the following drawing follows Alex there. Jordan Lee is at Home on the
 * branch, where the drawing of many people shows the reader, and no drawing
 * follows Jordan Lee.
 */
const drawn = new Map<string, PersonDestinations>([
  [
    menuPerson.key,
    {
      menu: personMenuPath,
      goTo: "product/viewer/pull-request",
      follow: followingPath,
    },
  ],
  [listedPerson.key, { menu: listedMenuPath, goTo: manyPath }],
]);

/** The drawings of one person's outcomes, or none where no drawing shows. */
export function personDestinations(person: PresencePerson): PersonDestinations {
  return drawn.get(person.key) ?? {};
}
