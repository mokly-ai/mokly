import { SkeletonBar, SkeletonCircle } from "@firna/ui/skeleton";

/** The size of a record page's large mark, in px. */
export const largeMark = 56;

/**
 * A record page's large mark while its read runs: the avatar's circle for a
 * person and the mark's rounded square for a workspace, at the mark's size,
 * hidden from assistive technology like every placeholder.
 */
export function MarkPlaceholder({ kind }: { kind: "person" | "workspace" }) {
  return (
    <span className="fo-detail-mark-wait" aria-hidden="true">
      {kind === "person" ? (
        <SkeletonCircle diameter={largeMark} />
      ) : (
        <SkeletonBar width={largeMark} height={largeMark} radius="md" />
      )}
    </span>
  );
}
