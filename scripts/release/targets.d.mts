export interface NativeTarget {
  target: string;
  triple: string;
  os: string;
  cpu: string;
  libc?: string;
  hasThirdPartyNotices: boolean;
  name: string;
  directory: string;
  executable: string;
}
export const THIRD_PARTY_NOTICES: "THIRD-PARTY-NOTICES";
export const NATIVE_TARGETS: readonly NativeTarget[];
export function nativeTarget(target: string): NativeTarget;
export function releasePackages(): {
  name: string;
  directory: string;
  artifact: string;
}[];
