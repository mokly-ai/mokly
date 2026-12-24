/**
 * How old the configuration answer of an open tab gets before the tab reads
 * it again, as `tab-refresh.ts` says. The operator's notice and switches
 * change rarely, so a slow read is enough.
 */
export const configurationRefreshMs = 5 * 60 * 1000;
