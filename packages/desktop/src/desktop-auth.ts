import { DesktopOAuthError } from "./oauth.js";
import type { OAuthTokens } from "./oauth.js";

interface RefreshStore {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
}

interface DesktopAuthOptions {
  exchangeCode(code: string, verifier: string): Promise<OAuthTokens>;
  refresh(token: string): Promise<OAuthTokens>;
  revoke(token: string): Promise<void>;
  store: RefreshStore;
  now(): number;
  warn(error: unknown): void;
}

export function createDesktopAuth(options: DesktopAuthOptions) {
  let refreshToken: string | null | undefined;
  let access: { token: string; expiresAt: number } | undefined;
  let queue = Promise.resolve();

  // A refresh token can be used once. Exchange, refresh and revoke all
  // finish updating the current credentials before another operation starts.
  function inOrder<T>(run: () => Promise<T>): Promise<T> {
    const result = queue.then(run);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function currentRefreshToken() {
    if (refreshToken === undefined) refreshToken = await options.store.read();
    return refreshToken;
  }

  async function keep(pair: OAuthTokens) {
    refreshToken = pair.refresh_token;
    access = {
      token: pair.access_token,
      expiresAt: options.now() + pair.expires_in * 1_000,
    };
    try {
      await options.store.write(pair.refresh_token);
    } catch (error) {
      options.warn(error);
      await options.store.clear().catch(options.warn);
    }
  }

  async function forget() {
    access = undefined;
    refreshToken = null;
    await options.store.clear().catch(options.warn);
  }

  return {
    exchangeCode: (code: string, verifier: string) =>
      inOrder(async () => keep(await options.exchangeCode(code, verifier))),
    accessToken: (rejected?: string) =>
      inOrder(async () => {
        if (
          access &&
          access.token !== rejected &&
          options.now() < access.expiresAt
        )
          return access.token;
        access = undefined;
        const token = await currentRefreshToken();
        if (token === null) return null;
        try {
          const pair = await options.refresh(token);
          await keep(pair);
          return pair.access_token;
        } catch (error) {
          if (
            !(error instanceof DesktopOAuthError) ||
            error.reason !== "invalid_grant"
          )
            throw error;
          await forget();
          return null;
        }
      }),
    signOut: () =>
      inOrder(async () => {
        const token = await currentRefreshToken();
        if (token !== null) await options.revoke(token);
        await forget();
      }),
  };
}
