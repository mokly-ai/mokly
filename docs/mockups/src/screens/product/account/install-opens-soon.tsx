import { StateMessage } from "../page-parts";

/**
 * What the install step and the connect situation say above their control
 * where the deployment has no GitHub App yet. Nothing was refused, so it is
 * no alert and has no reference.
 */
export function InstallOpensSoon() {
  return <StateMessage title="App installation opens soon" />;
}
