import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  description:
    "Cal invites Riley to the workspace, and Riley signs in to accept.",
  steps: [
    { screenPath: "app/settings/members", title: "Choose Invite" },
    { screenPath: "app/settings/members/invite", title: "Invite Riley" },
    {
      description:
        "Riley reads who invited them and to which workspace before opening anything.",
      screenPath: "email/invitation",
      title: "Open the invitation",
    },
    {
      screenPath: "app/account/sign-in",
      title: "Sign in with the invited address",
    },
    {
      screenPath: "app/account/invitation-accept",
      title: "Accept the invitation",
    },
  ],
  tags: ["product", "folio"],
  title: "Invite someone to the workspace",
});
