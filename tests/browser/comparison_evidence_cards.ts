import { expect, type Locator } from "@playwright/test";

export type EvidenceFile = [
  path: string,
  outcomes: [sentence: string, selectors: string[]][],
];

const changedList = (evidence: Locator) =>
  evidence.locator(":scope > ul.mbk-evidence-files");
const excludedList = (evidence: Locator) =>
  evidence.locator(":scope > ul.mbk-evidence-excluded");
const listCards = (list: Locator) =>
  list.locator(":scope > li > .mbk-evidence-file:only-child");
export const changedFileCards = (evidence: Locator) =>
  listCards(changedList(evidence));

export const evidenceHeaders = (cards: Locator) =>
  cards.locator(":scope > .mbk-evidence-file-head");
export const evidenceSentences = (cards: Locator) =>
  cards.locator(":scope > .mbk-evidence-file-body > p");
export const evidenceSelectors = (cards: Locator) =>
  cards.locator(
    ":scope > .mbk-evidence-file-body > .mbk-evidence-selectors code",
  );

export function readEvidenceCards(cards: Locator): Promise<EvidenceFile[]> {
  return cards.evaluateAll((elements) =>
    elements.map((card): EvidenceFile => {
      const folder = card.querySelector(".mbk-evidence-file-folder");
      const name = card.querySelector(".mbk-evidence-file-name");
      const path = (folder?.textContent ?? "") + (name?.textContent ?? "");
      const outcomes: EvidenceFile[1] = [];
      for (const child of card.querySelectorAll(
        ":scope > .mbk-evidence-file-body > *",
      )) {
        if (child.matches("p")) {
          outcomes.push([child.textContent ?? "", []]);
        } else if (child.matches(".mbk-evidence-selectors")) {
          outcomes
            .at(-1)?.[1]
            .push(
              ...[...child.querySelectorAll("code")].map(
                (code) => code.textContent ?? "",
              ),
            );
        }
      }
      return [path, outcomes];
    }),
  );
}

async function expectCards(list: Locator, count: number): Promise<Locator> {
  await expect(list).toHaveCount(1);
  await expect(list.locator(":scope > *")).toHaveCount(count);
  const cards = listCards(list);
  await expect(cards).toHaveCount(count);
  return cards;
}

async function expectVisibleContents(cards: Locator): Promise<void> {
  await expect(evidenceSentences(cards).filter({ visible: false })).toHaveCount(
    0,
  );
  await expect(evidenceSelectors(cards).filter({ visible: false })).toHaveCount(
    0,
  );
}

export async function openStylesheetCards(
  evidence: Locator,
  count: number,
): Promise<Locator> {
  const cards = await expectCards(changedList(evidence), count);
  await expect(cards.and(evidence.locator("details"))).toHaveCount(count);
  const files = await cards.all();
  if (count > 1) {
    for (const card of files) await expect(card).not.toHaveAttribute("open");
    await expect(
      evidenceSentences(cards).filter({ visible: true }),
    ).toHaveCount(0);
    await expect(
      evidenceSelectors(cards).filter({ visible: true }),
    ).toHaveCount(0);
    for (const card of files) await evidenceHeaders(card).click();
  }
  for (const card of files) await expect(card).toHaveAttribute("open", "");
  await expectVisibleContents(cards);
  return cards;
}

export async function expectEvidenceFiles(
  evidence: Locator,
  files: readonly EvidenceFile[],
): Promise<void> {
  const cards = await expectCards(changedList(evidence), files.length);
  await expect.poll(() => readEvidenceCards(cards)).toEqual(files);
  await expectVisibleContents(cards);
}

export async function expectExcludedFiles(
  evidence: Locator,
  paths: readonly string[],
): Promise<void> {
  const cards = await expectCards(excludedList(evidence), paths.length);
  await expect(cards.and(evidence.locator("div"))).toHaveCount(paths.length);
  await expect(evidenceHeaders(cards).and(evidence.locator("div"))).toHaveCount(
    paths.length,
  );
  await expect(
    cards.locator(".mbk-evidence-file-body, .mbk-evidence-count"),
  ).toHaveCount(0);
  await expect
    .poll(() => readEvidenceCards(cards))
    .toEqual(paths.map((path) => [path, []]));
}

export async function expectNoEvidenceFile(
  evidence: Locator,
  path: string,
): Promise<void> {
  const cards = changedFileCards(evidence).or(
    listCards(excludedList(evidence)),
  );
  await expect
    .poll(async () => (await readEvidenceCards(cards)).map(([path]) => path))
    .not.toContain(path);
}

export function evidenceSpacing(scope: Locator) {
  return scope.evaluate((panel) => {
    const style = (selector: string) => {
      const element = panel.querySelector(selector);
      return element ? getComputedStyle(element) : undefined;
    };
    const files = ":scope > .mbk-evidence-files";
    const body = `${files} .mbk-evidence-file-body`;
    return {
      paragraph: style(":scope > p")?.marginTop ?? "",
      list: style(":scope > ul")?.marginTop ?? "",
      afterList: style(":scope > ul + p")?.marginTop ?? "",
      cards: {
        gap: style(files)?.rowGap ?? "",
        bodyPadding: style(body)?.padding ?? "",
        sentenceMarginTop: style(`${body} > p`)?.marginTop ?? "",
        sentencePaddingTop: style(`${body} > p`)?.paddingTop ?? "",
        sentenceBorderTop: style(`${body} > p`)?.borderTopWidth ?? "",
        stylesMarginTop:
          style(`${body} > .mbk-evidence-selectors`)?.marginTop ?? "",
        laterSentenceMarginTop: style(`${body} > p ~ p`)?.marginTop ?? "",
      },
    };
  });
}
