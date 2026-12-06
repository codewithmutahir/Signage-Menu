import type { ScreenRecord } from "@/lib/menu/types";

/** Label for a screen design in playlist slide pickers. */
export function playlistScreenOptionLabel(screen: ScreenRecord): string {
  const name = screen.name.trim() || "Untitled screen";
  const place = screen.place.trim();
  return place ? `${name} · ${place}` : name;
}

/**
 * Options for a slide's design select. Includes an orphan entry when the saved
 * screen id is missing from the current screen list (deleted / out of scope).
 */
export function playlistScreenSelectOptions(
  screens: ScreenRecord[],
  selectedScreenId: string,
): Array<{ id: string; label: string }> {
  const options = screens.map((screen) => ({
    id: screen.id,
    label: playlistScreenOptionLabel(screen),
  }));
  if (selectedScreenId && !options.some((option) => option.id === selectedScreenId)) {
    options.unshift({ id: selectedScreenId, label: "Screen no longer available" });
  }
  return options;
}
