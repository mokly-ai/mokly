/** Make a URL path relative to the current document's URL. */
export function documentRelativeUrl(pathname: string): string {
  const target = pathname.split("/");
  const source = location.pathname.split("/").slice(0, -1);
  const different = source.findIndex((part, index) => part !== target[index]);
  const common = different === -1 ? source.length : different;
  return "../".repeat(source.length - common) + target.slice(common).join("/");
}
