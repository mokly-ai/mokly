import { useEffect, useRef, useState } from "react";

import { AgentPictureView } from "@mokly/ui/agent-log";

import type { AgentAttachment } from "../../data/agent-attachments";
import { ViewerPanel } from "../panel";
import { sizeWords } from "../panels/feedback-files";

import type { AttachmentRead } from "./attachments";
import { scaledPicture, viewEdge } from "./picture";
import type { Picture } from "./picture";

/**
 * The larger view of a sent picture, a dialog named by the file, with its
 * size and Close, and a sheet on a phone. It reads the file again, because
 * the log keeps only the chip's small copy, and shows that copy until the
 * larger one is ready.
 */
export function AttachmentView({
  attachment,
  thumbnail,
  read,
  onClose,
}: {
  attachment: AgentAttachment;
  thumbnail: Picture;
  read: AttachmentRead;
  onClose: () => void;
}) {
  const { attachmentId, name, sizeBytes } = attachment;
  const [picture, setPicture] = useState(thumbnail);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    const stop = new AbortController();
    latest
      .current(attachmentId, stop.signal)
      .then((file) => scaledPicture(file, viewEdge))
      .then(
        (larger) => {
          if (!stop.signal.aborted) setPicture(larger);
        },
        () => undefined,
      );
    return () => stop.abort();
  }, [attachmentId]);
  return (
    <ViewerPanel
      id="agent-picture"
      title={name}
      subtitle={sizeWords(sizeBytes)}
      onClose={onClose}
    >
      <div className="fo-agent-picture-body">
        <AgentPictureView
          picture={
            <img
              className="fo-agent-picture-image"
              src={picture.address}
              width={picture.width}
              height={picture.height}
              alt={name}
            />
          }
        />
      </div>
    </ViewerPanel>
  );
}
