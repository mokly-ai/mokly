export interface BuildConfig {
  apiOrigin: string;
  appOrigin: string;
  catalogueBaseDomain: string;
  revision: string;
  /** True only in the packages that a release publishes. */
  updates?: boolean;
}

export interface ConfigurationFiles {
  read(path: string): string;
  resolve(...paths: string[]): string;
}

/** Packaged applications use only the build inputs carried in their package. */
export function readConfiguration(
  files: ConfigurationFiles,
  options: {
    packaged: boolean;
    root: string;
    environment: Record<string, string | undefined>;
  },
): { config: BuildConfig; directory: string; catalogueSource: string } {
  const environment = options.packaged ? {} : options.environment;
  const config: BuildConfig = JSON.parse(
    files.read(
      environment.MKC_DESKTOP_BUILD_CONFIG ??
        files.resolve(options.root, "bundle/build-config.json"),
    ),
  );
  if (
    ![
      config.apiOrigin,
      config.appOrigin,
      config.catalogueBaseDomain,
      config.revision,
    ].every((value) => typeof value === "string" && value.length > 0)
  ) {
    throw new Error("Desktop build configuration is incomplete");
  }
  let catalogueSource = `https://*.${config.catalogueBaseDomain}`;
  const local = environment.MKC_DESKTOP_CATALOGUE_SOURCE;
  if (local) {
    // This narrow source admits the local server's per-publication subdomains.
    if (
      !/^http:\/\/\*\.localhost:[1-9][0-9]{0,4}$/.test(local) ||
      Number(local.split(":").at(-1)) > 65535
    ) {
      throw new Error(
        "Use http://*.localhost:<port> for the development catalogue source",
      );
    }
    catalogueSource = local;
  }
  return {
    config,
    directory:
      environment.MKC_DESKTOP_DIST ?? files.resolve(options.root, "bundle/web"),
    catalogueSource,
  };
}

/** Use the app server's policy with loopback sources for local serve. */
export function contentSecurityPolicy(
  config: BuildConfig,
  catalogueSource: string,
): string {
  // The live channel opens its WebSocket on the API origin: https maps to wss.
  const apiWebSocketOrigin = config.apiOrigin.replace(/^http/, "ws");
  const loopback = "http://127.0.0.1:*";
  return [
    "default-src 'self'",
    `frame-src 'self' ${config.appOrigin} ${config.apiOrigin} ${catalogueSource} ${loopback}`,
    `connect-src 'self' ${config.appOrigin} ${config.apiOrigin} ${apiWebSocketOrigin} ${catalogueSource} ${loopback}`,
    `img-src 'self' data: ${catalogueSource} ${loopback}`,
    `font-src 'self' ${catalogueSource} ${loopback}`,
    `style-src 'self' 'unsafe-inline' ${catalogueSource} ${loopback}`,
    "frame-ancestors 'none'",
  ].join("; ");
}
