import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { heroThread } from "../../../fixtures/threads";

import { agentTab } from "./agent-page";
import { agentPath } from "./agent-tabs";
import { ViewerChrome } from "./chrome";
import { HeroPanel, heroStage, threadSubject } from "./threads-page";
import { ThreadsPanel } from "./threads-panel";
import type { ThreadEdit } from "./threads-panel";

/**
 * A panel over the viewer of Cal's thread, such as the New thread box, or a
 * thread's menu on a phone: the panel takes the document's main landmark,
 * and the viewer beneath it, with its Threads panel, is inert. On a phone
 * the sheet of the threads stays open beneath a menu that opens from it.
 */
// status: "ahead" (threads)
export function ThreadsLayer({
  viewport,
  screen,
  sheet = false,
  edit,
  className = "",
  children,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether a phone's sheet of the threads is open beneath. */
  sheet?: boolean;
  edit?: ThreadEdit;
  /** The class of the panel's own layout. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome
          viewport={viewport}
          published
          layered
          publishedSubject={threadSubject(heroStage, heroThread.title)}
          agent={agentTab(
            heroStage,
            <HeroPanel viewport={viewport} screen={agentPath} />,
          )}
          threads={{
            panel: (
              <ThreadsPanel
                current={heroThread.id}
                {...(edit === undefined ? {} : { edit })}
              />
            ),
            sheet: sheet && viewport === "mobile",
          }}
        />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className={
          "fo-viewer-surface fo-canvas-panel" +
          (className === "" ? "" : " " + className)
        }
      >
        {children}
      </div>
    </div>
  );
}
