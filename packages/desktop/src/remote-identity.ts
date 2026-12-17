import type { RepositoryIdentity } from "./local-bridge.js";

function validHost(host: string): boolean {
  return (
    host.length <= 253 &&
    host
      .split(".")
      .every(
        (label) =>
          /^[a-z0-9-]{1,63}$/.test(label) &&
          !label.startsWith("-") &&
          !label.endsWith("-"),
      )
  );
}

function validSegment(segment: string): boolean {
  return (
    /^[A-Za-z0-9._-]+$/.test(segment) && segment !== "." && segment !== ".."
  );
}

/** Validate a remote's host and path with the grammar of Repository::parse. */
function parseRepositoryIdentity(
  hostname: string,
  path: string,
): RepositoryIdentity | null {
  const last = path.lastIndexOf("/");
  if (last === -1) return null;
  const host = hostname.toLowerCase();
  const owner = path.slice(0, last);
  const tail = path.slice(last + 1);
  const name = tail.endsWith(".git") ? tail.slice(0, -4) : tail;
  // Valid segments are ASCII, so their string length is also their byte length.
  return validHost(host) &&
    owner.length <= 255 &&
    name.length <= 255 &&
    owner.split("/").every(validSegment) &&
    validSegment(name)
    ? { host, owner, name }
    : null;
}

/**
 * Follow Repository::remote and discard authentication and transport data.
 * Return null for an address that Git reads as a local path.
 */
export function remoteIdentity(value: string): RepositoryIdentity | null {
  const scheme = value.indexOf("://");
  if (scheme !== -1) {
    const url = URL.parse(value);
    if (
      !url ||
      !["https:", "http:", "ssh:"].includes(url.protocol) ||
      /[?#]/.test(url.href) ||
      url.hostname === ""
    )
      return null;
    // Use the raw path so URL normalization cannot hide invalid segments.
    const start = value.indexOf("/", scheme + 3);
    if (start === -1) return null;
    return parseRepositoryIdentity(url.hostname, value.slice(start + 1));
  }

  const colon = value.indexOf(":");
  if (colon === -1) return null;
  const authority = value.slice(0, colon);
  // Git checks for a slash before stripping the user part of an scp address.
  if (authority.includes("/")) return null;
  const host = authority.slice(authority.lastIndexOf("@") + 1);
  return parseRepositoryIdentity(host, value.slice(colon + 1));
}
