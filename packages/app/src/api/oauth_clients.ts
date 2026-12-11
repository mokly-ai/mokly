import clients from "./generated/oauth_clients.json";
import type { components } from "./generated/schema";

type AuthorizationReturn = Pick<
  components["schemas"]["AuthorizationInput"],
  "client_id" | "redirect_uri" | "state"
>;

type AuthorizationResult =
  | components["schemas"]["AuthorizationCodeView"]
  | {
      error:
        | "access_denied"
        | "invalid_request"
        | "invalid_scope"
        | "unsupported_response_type";
    };

export function knownOAuthClient(id: string) {
  return clients.find((client) => client.id === id);
}

export function oauthAuthorizationReturn(
  request: AuthorizationReturn,
  appOrigin: string,
  result: AuthorizationResult,
): URL | undefined {
  const client = knownOAuthClient(request.client_id);
  if (!client) return undefined;
  const redirect = client.redirects.find((rule) => {
    if ("uri" in rule)
      return (
        request.redirect_uri === rule.uri ||
        (request.redirect_uri === undefined && client.redirects.length === 1)
      );
    if (rule.kind === "app")
      return request.redirect_uri === appOrigin + rule.path;
    if (!request.redirect_uri || !rule.prefix) return false;
    const uri = request.redirect_uri;
    if (!uri.startsWith(rule.prefix) || !uri.endsWith(rule.path)) return false;
    const port = uri.slice(rule.prefix.length, -rule.path.length);
    return /^[0-9]+$/.test(port) && Number(port) <= 65535;
  });
  if (!redirect) return undefined;
  const uri = "uri" in redirect ? redirect.uri : request.redirect_uri;
  if (!uri) return undefined;
  const target = new URL(uri);
  if ("error" in result) target.searchParams.set("error", result.error);
  else target.searchParams.set("code", result.code);
  if (request.state !== undefined)
    target.searchParams.set("state", request.state);
  return target;
}
