import { useCallback, useState } from "react";

/**
 * Copy one text that the page shows, such as a secret that it shows once, and
 * say whether the browser took it: `true` once it did, `false` once it
 * refused, and nothing before the first press. A browser without a clipboard,
 * a page served over plain http and a reader who refused the permission all
 * refuse, and none of them is reported as a copy: the text stays on screen,
 * and for a secret, saying it was copied when it was not is the one answer
 * the reader cannot recover from.
 */
export function useClipboardCopy(text: string): {
  copied: boolean | undefined;
  copy: () => void;
} {
  const [copied, setCopied] = useState<boolean | undefined>(undefined);
  const copy = useCallback(() => {
    const clipboard = window.navigator.clipboard;
    if (!clipboard) {
      setCopied(false);
      return;
    }
    void clipboard
      .writeText(text)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  }, [text]);
  return { copied, copy };
}
