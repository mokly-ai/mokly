import { ToastProvider } from "@firna/ui/toast";
import { Slot } from "expo-router";
import type { ReactNode } from "react";

import { OperatorNoticeBar } from "../src/components/operator-notice";
import { ConfigurationProvider } from "../src/data/configuration-provider";
import { ResourceInvalidationProvider } from "../src/data/resource-invalidation";
import { useCoveredDragAreas } from "../src/layout/covered-drag-areas";
import { SessionProvider, useSession } from "../src/session/context";
import { SettingsDialogHost } from "../src/settings/dialog-host";
import { DirtyProvider } from "../src/settings/dirty";
import { AppTheme } from "../src/theme/provider";
import { KeptRetriesScope } from "../src/viewer/agent/kept-retries";
import { CatalogueSourceProvider } from "../src/viewer/source-provider";

/** Gives the pages the signed-in reader's retries of failed agent turns. */
function ReaderRetries({ children }: { children: ReactNode }) {
  const { state } = useSession();
  return <KeptRetriesScope session={state}>{children}</KeptRetriesScope>;
}

/**
 * The application's one document frame: the shared theme, the session, the
 * configuration answer and the toast stack a completed action reports itself
 * through. The operator's notice stands above every page of a signed-in
 * person and pushes the page down. Settings stays
 * mounted beside the active route so its desktop dialog can cover any product
 * screen and unsaved state survives presentation changes. The one check of the
 * Mac window's drag areas runs here, so it covers every screen.
 */
export default function RootLayout() {
  useCoveredDragAreas();
  return (
    <AppTheme>
      <ToastProvider placement="bottom-center">
        <ConfigurationProvider>
          <SessionProvider>
            <ResourceInvalidationProvider>
              <DirtyProvider>
                <CatalogueSourceProvider>
                  <ReaderRetries>
                    <OperatorNoticeBar />
                    <Slot />
                    <SettingsDialogHost />
                  </ReaderRetries>
                </CatalogueSourceProvider>
              </DirtyProvider>
            </ResourceInvalidationProvider>
          </SessionProvider>
        </ConfigurationProvider>
      </ToastProvider>
    </AppTheme>
  );
}
