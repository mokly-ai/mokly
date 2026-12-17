import { Slot } from "expo-router";

import { useAddressPathname } from "../../src/navigation/address";
import { isLocalAddress } from "../../src/navigation/local-path";
import { NotFoundScreen } from "../../src/screens/app/not-found-screen";

/** Keep local addresses out of workspace routes that match a more specific tail. */
export default function WorkspaceLayout() {
  const pathname = useAddressPathname();
  return isLocalAddress(pathname) ? <NotFoundScreen /> : <Slot />;
}
