import { useLocalSearchParams } from "expo-router";

import { OperatorUserScreen } from "../../../src/operator/user";

/** One account in the operator section, by its UUID. */
export default function OperatorUser() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <OperatorUserScreen userId={userId} />;
}
