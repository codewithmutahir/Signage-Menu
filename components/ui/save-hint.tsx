import type { AutosaveStatus } from "@/hooks/use-autosave";

/** Tiny in-place save hint; reuses existing `.mut` / `.err` / `.btn` styles. */
export function SaveHint({ status, onRetry }: { status: AutosaveStatus; onRetry: () => void }) {
  if (status === "saving") return <span className="mut" role="status">Saving…</span>;
  if (status === "error") {
    return (
      <span className="err" role="alert">
        Could not save.{" "}
        <button className="btn alt" type="button" onClick={onRetry}>Retry</button>
      </span>
    );
  }
  return null;
}
