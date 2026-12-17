const key = "mokly.last-project";

/**
 * The checkout that the desktop window showed last, while it is the last
 * place the reader was, and the last checkout that the window showed of each
 * repository, by the repository's folder. Only the desktop app writes them.
 */
const checkoutKey = "mokly.last-checkout";
const repositoryCheckoutsKey = "mokly.repository-checkouts";

function readItem(name: string): string | undefined {
  try {
    return globalThis.localStorage?.getItem(name) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeItem(name: string, value: string | undefined): void {
  try {
    if (value === undefined) globalThis.localStorage?.removeItem(name);
    else globalThis.localStorage?.setItem(name, value);
  } catch {
    return;
  }
}

/**
 * The project `/dashboard` reopens. It is the reader's own trail through the product,
 * kept on the device rather than guessed, and always re-checked against the
 * projects the API says they can open before it is followed.
 */
export function readLastProject(): string | undefined {
  return readItem(key);
}

/**
 * Remember the project the reader is in. The project is then the last place
 * the reader was, so the desktop app's start no longer reopens a checkout.
 */
export function writeLastProject(projectId: string): void {
  writeItem(key, projectId);
  writeItem(checkoutKey, undefined);
}

/** The checkout that the window showed last, while it is the last place. */
export function readLastCheckout(): string | undefined {
  return readItem(checkoutKey);
}

/** The last checkout that the window showed of each repository, by folder. */
export function readRepositoryCheckouts(): Readonly<Record<string, string>> {
  const raw = readItem(repositoryCheckoutsKey);
  if (raw === undefined) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

/**
 * Remember the checkout that the window shows, as the last place and as the
 * last checkout of its repository.
 */
export function writeLastCheckout(
  repositoryFolder: string,
  checkoutId: string,
): void {
  writeItem(checkoutKey, checkoutId);
  writeItem(
    repositoryCheckoutsKey,
    JSON.stringify({
      ...readRepositoryCheckouts(),
      [repositoryFolder]: checkoutId,
    }),
  );
}
