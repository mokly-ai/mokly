import { defineScreen } from "@mokly/mokly";

import { EMAIL_TAGS } from "../../screens/design/email/parts/metadata";
import { EmailSignInScreen } from "../../screens/design/email/sign_in_screen";

export default defineScreen({
  description:
    "The link that signs the reader in, with the one sentence about how long it lasts.",
  render: () => <EmailSignInScreen />,
  tags: EMAIL_TAGS,
  title: "Sign-in email",
  useCasePaths: ["app/flows/onboarding"],
});
