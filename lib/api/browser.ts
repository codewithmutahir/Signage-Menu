import type { PageResult } from "@/lib/api/http";
import type { ItemPagePayload } from "@/lib/menu/item-page";
import type {
  ActivityDashboard,
  ItemImageStyle,
  LocationRecord,
  MediaDeletePayload,
  MediaPagePayload,
  MediaUploadPayload,
  MenuItem,
  OrgAlertSettings,
  PlayerContent,
  PlaylistRecord,
  PlaylistTransition,
  ScheduleRuleRecord,
  ScreenRecord,
  SessionResponse,
  SignageSlide,
  TeamInviteRecord,
  TeamMemberRecord,
  TemplateRecord,
  Zone,
} from "@/lib/menu/types";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Paths below are relative to the versioned API. Bump this when a breaking v2 ships.
const API_BASE = "/api/v1";

async function apiRequest<T>(path: string, method: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body === undefined || isForm ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    cache: "no-store",
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && payload.error && typeof payload.error === "object" && "message" in payload.error && typeof payload.error.message === "string"
        ? payload.error.message
        : "Request failed.";
    throw new ApiError(response.status, message);
  }
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new ApiError(500, "The server returned an unexpected response.");
  }
  return payload.data as T;
}

export function fetchSession(): Promise<SessionResponse> {
  return apiRequest("/session", "GET");
}

export function signOut(): Promise<{ status: "signed-out" }> {
  return apiRequest("/auth/sign-out", "POST");
}

export function fetchScreens(): Promise<PageResult<ScreenRecord>> {
  return apiRequest("/screens", "GET");
}

export function createScreen(): Promise<PageResult<ScreenRecord>> {
  return apiRequest("/screens", "POST");
}

export function updateScreen(
  id: string,
  patch:
    | { name: string }
    | { orientation: ScreenRecord["orientation"] }
    | { zones: Zone[] }
    | { place: string }
    | { defaultPlaylistId: string | null },
): Promise<PageResult<ScreenRecord>> {
  return apiRequest(`/screens/${id}`, "PATCH", patch);
}

export function deleteScreen(id: string): Promise<PageResult<ScreenRecord>> {
  return apiRequest(`/screens/${id}`, "DELETE");
}

export function pairScreen(id: string, code: string): Promise<PageResult<ScreenRecord>> {
  return apiRequest(`/screens/${id}/pairing`, "POST", { code });
}

export function unpairScreen(id: string): Promise<PageResult<ScreenRecord>> {
  return apiRequest(`/screens/${id}/pairing`, "DELETE");
}

export function fetchItems(options: { cursor?: string | null; query?: string } = {}): Promise<ItemPagePayload> {
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.query) params.set("q", options.query);
  const qs = params.toString();
  return apiRequest(qs ? `/items?${qs}` : "/items", "GET");
}

export function createItem(): Promise<MenuItem> {
  return apiRequest("/items", "POST");
}

export function createSampleMenu(): Promise<MenuItem[]> {
  return apiRequest("/items/sample", "POST");
}

export function updateItem(
  id: string,
  patch: { name: string } | { price: number } | { category: string } | { available: boolean } | { imageStyle: ItemImageStyle },
): Promise<MenuItem> {
  return apiRequest(`/items/${id}`, "PATCH", patch);
}

export function uploadItemImage(id: string, file: File): Promise<MenuItem> {
  const body = new FormData();
  body.set("file", file);
  return apiRequest(`/items/${id}/image`, "POST", body);
}

export function uploadSignageSlide(screenId: string, file: File): Promise<SignageSlide> {
  const body = new FormData();
  body.set("file", file);
  return apiRequest(`/screens/${screenId}/slides`, "POST", body);
}

export function deleteSignageSlide(screenId: string, slideId: string): Promise<{ deleted: true }> {
  return apiRequest(`/screens/${screenId}/slides/${slideId}`, "DELETE");
}

export function deleteItemImage(id: string): Promise<MenuItem> {
  return apiRequest(`/items/${id}/image`, "DELETE");
}

export function deleteItem(id: string): Promise<{ id: string }> {
  return apiRequest(`/items/${id}`, "DELETE");
}

export function fetchTemplates(): Promise<PageResult<TemplateRecord>> {
  return apiRequest("/templates", "GET");
}

export function createTemplate(name: string, zones: Zone[]): Promise<PageResult<TemplateRecord>> {
  return apiRequest("/templates", "POST", { name, zones });
}

export function deleteTemplate(id: string): Promise<PageResult<TemplateRecord>> {
  return apiRequest(`/templates/${id}`, "DELETE");
}

export function requestPairingCode(): Promise<{ code: string; secret: string }> {
  return apiRequest("/player/pairing-code", "POST");
}

export function pollPairing(code: string, secret: string): Promise<{ status: "pending" | "expired" | "paired"; token?: string }> {
  return apiRequest("/player/poll", "POST", { code, secret });
}

export function fetchPlayerContent(token: string): Promise<PlayerContent | null> {
  return apiRequest("/player/content", "POST", { token });
}

export function fetchActivity(): Promise<ActivityDashboard> {
  return apiRequest("/activity", "GET");
}

export function updateActivitySettings(settings: OrgAlertSettings): Promise<OrgAlertSettings> {
  return apiRequest("/activity/settings", "PATCH", settings);
}

export function fetchPlaylists(): Promise<PlaylistRecord[]> {
  return apiRequest("/playlists", "GET");
}

export function createPlaylist(): Promise<PlaylistRecord[]> {
  return apiRequest("/playlists", "POST");
}

export function updatePlaylist(
  id: string,
  patch: { name?: string; items?: Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }> },
): Promise<PlaylistRecord[]> {
  return apiRequest(`/playlists/${id}`, "PATCH", patch);
}

export function deletePlaylist(id: string): Promise<PlaylistRecord[]> {
  return apiRequest(`/playlists/${id}`, "DELETE");
}

/** One request for many screens; the server ignores ids outside the organization. */
export function fetchSchedules(screenIds: string[]): Promise<{ rules: Record<string, ScheduleRuleRecord[]> }> {
  return apiRequest(`/schedules?screenIds=${screenIds.map(encodeURIComponent).join(",")}`, "GET");
}

export function fetchScreenSchedule(screenId: string): Promise<{ rules: ScheduleRuleRecord[] }> {
  return apiRequest(`/screens/${screenId}/schedule`, "GET");
}

export function updateScreenSchedule(
  screenId: string,
  patch: { defaultPlaylistId?: string | null; rules?: Array<{ days: number[]; from: string; to: string; playlistId: string }> },
): Promise<{ rules: ScheduleRuleRecord[]; defaultPlaylistId?: string | null }> {
  return apiRequest(`/screens/${screenId}/schedule`, "PATCH", patch);
}

export function fetchLocations(): Promise<LocationRecord[]> {
  return apiRequest("/locations", "GET");
}

export function createLocation(name: string): Promise<LocationRecord[]> {
  return apiRequest("/locations", "POST", { name });
}

export function renameLocation(id: string, name: string): Promise<LocationRecord[]> {
  return apiRequest(`/locations/${id}`, "PATCH", { name });
}

export function deleteLocation(id: string): Promise<LocationRecord[]> {
  return apiRequest(`/locations/${id}`, "DELETE");
}

export function fetchMedia(options: { cursor?: string | null; query?: string } = {}): Promise<MediaPagePayload> {
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.query) params.set("q", options.query);
  const qs = params.toString();
  return apiRequest(qs ? `/media?${qs}` : "/media", "GET");
}

export function uploadMedia(file: File): Promise<MediaUploadPayload> {
  const body = new FormData();
  body.set("file", file);
  return apiRequest("/media", "POST", body);
}

export function deleteMedia(id: string): Promise<MediaDeletePayload> {
  return apiRequest(`/media?id=${encodeURIComponent(id)}`, "DELETE");
}

export function deleteMediaMany(ids: string[]): Promise<MediaDeletePayload> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 1) return deleteMedia(uniqueIds[0]!);
  return apiRequest(`/media?ids=${uniqueIds.map(encodeURIComponent).join(",")}`, "DELETE");
}

export function fetchTeam(): Promise<{ members: TeamMemberRecord[]; invites: TeamInviteRecord[] }> {
  return apiRequest("/team", "GET");
}

export function inviteTeamMember(input: {
  email: string;
  role: string;
  locationScope: string;
}): Promise<{ members: TeamMemberRecord[]; invites: TeamInviteRecord[]; inviteToken: string }> {
  return apiRequest("/team", "POST", input);
}

export function updateTeamMember(input: {
  userId: string;
  role?: string;
  locationScope?: string;
}): Promise<TeamMemberRecord[]> {
  return apiRequest("/team", "PATCH", input);
}

export function removeTeamMember(userId: string): Promise<TeamMemberRecord[]> {
  return apiRequest(`/team?userId=${encodeURIComponent(userId)}`, "DELETE");
}
