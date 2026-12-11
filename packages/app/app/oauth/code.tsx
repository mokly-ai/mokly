import { arrivedOAuthCode } from "../../src/navigation/oauth-code";
import { OAuthCodeScreen } from "../../src/screens/account/oauth-code-screen";

/** The code page, which shows a CLI on another computer its one-use code. */
export default function OAuthCode() {
  return <OAuthCodeScreen code={arrivedOAuthCode()} />;
}
