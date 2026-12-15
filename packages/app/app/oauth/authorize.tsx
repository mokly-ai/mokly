import { useAddressSearch } from "../../src/navigation/address";
import { OAuthAuthorizeScreen } from "../../src/screens/account/oauth-authorize-screen";

/** The approval page, where a known client asks to act as the reader. */
export default function OAuthAuthorize() {
  return <OAuthAuthorizeScreen search={useAddressSearch()} />;
}
