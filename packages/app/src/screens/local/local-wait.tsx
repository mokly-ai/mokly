import { useMemo } from "react";

import { readQuery } from "../../navigation/query";
import { usePreviewScheme, useReaderScheme } from "../../theme/scheme";
import { PlaceholderViewer } from "../../viewer/placeholder";
import { localPanels, readViewerState } from "../../viewer/selection";
import { ViewerMain } from "../viewer/body";

/** The class of local mode's viewer screen. */
export const viewerScreen = "folio-root fo-viewer-screen";

/**
 * The viewer's waiting form, while local mode reads the repositories or the
 * start waits for the session read.
 */
export function LocalWait() {
  const theme = useReaderScheme();
  const scheme = usePreviewScheme();
  const selection = useMemo(
    () =>
      readViewerState(
        readQuery(""),
        { scheme, publication: false },
        localPanels,
      ).state.selection,
    [scheme],
  );
  return (
    <div className={viewerScreen}>
      <ViewerMain beneath={false}>
        <PlaceholderViewer
          theme={theme}
          selection={selection}
          onSelectionChange={() => undefined}
          status="loading"
        />
      </ViewerMain>
    </div>
  );
}
