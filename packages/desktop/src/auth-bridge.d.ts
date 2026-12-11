export type DesktopAuthFailure = {
  ok: false;
  reason: "invalid_grant" | "unavailable" | "internal-error";
  requestId?: string;
};

export type DesktopAuthResult<T> = { ok: true; value: T } | DesktopAuthFailure;

export interface DesktopAuthBridge {
  deviceLabel(): Promise<string>;
  exchangeCode(
    code: string,
    verifier: string,
  ): Promise<DesktopAuthResult<void>>;
  accessToken(rejected?: string): Promise<DesktopAuthResult<string | null>>;
  signOut(): Promise<DesktopAuthResult<void>>;
}
