import { useRouter } from "expo-router";
import { useEffect } from "react";

import {
  replaceAddress,
  useAddressPathname,
  useAddressSearch,
} from "../src/navigation/address";
import { literalMarkers } from "../src/navigation/viewer-path";
import { NotFoundScreen } from "../src/screens/app/not-found-screen";

/**
 * Recover from an address outside the app's declared product routes. The
 * router matches the marker `~` only as it is, so an address that a tool
 * escaped arrives here and opens again in its own form.
 */
export default function NotFoundRoute() {
  const router = useRouter();
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const literal = literalMarkers(pathname);
  const escaped = literal !== pathname;
  useEffect(() => {
    if (escaped) replaceAddress(router, literal + search);
  }, [escaped, literal, router, search]);
  return escaped ? null : <NotFoundScreen />;
}
