export type ZoneRect = [number, number, number, number];

export type MenuZone = {
  id: string;
  t: "menu";
  r: ZoneRect;
  theme: number;
  /** Custom background as #RRGGBB. When set, it replaces the preset colour in `theme`. */
  color?: string;
  font?: string;
  title: string;
  /** "all", one category name, or several names (multi-select). Old saved zones hold a string. */
  cat: string | string[];
  cols: number;
  prices: boolean;
  hide: boolean;
};

export type PromoZone = {
  id: string;
  t: "promo";
  r: ZoneRect;
  theme: number;
  color?: string;
  font?: string;
  h: string;
  s: string;
};

export type ClockZone = {
  id: string;
  t: "clock";
  r: ZoneRect;
  theme: number;
  color?: string;
  font?: string;
};

export type SlideFit = "cover" | "contain";

export type SignageSlide = {
  id: string;
  src: string;
};

export type SlidesZone = {
  id: string;
  t: "slides";
  r: ZoneRect;
  theme: number;
  color?: string;
  font?: string;
  duration: number;
  fit: SlideFit;
  slides: SignageSlide[];
};

export type Zone = MenuZone | PromoZone | ClockZone | SlidesZone;

export type Orientation = "landscape" | "portrait";

export type ItemImageFit = "cover" | "contain";

export type ItemImageStyle = {
  radius: number;
  fit: ItemImageFit;
  borderWidth: number;
  borderColor: string;
};

export type ItemImage = ItemImageStyle & {
  src: string;
  updatedAt: number;
};

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  category: string;
  available: boolean;
  image?: ItemImage | null;
};

export type ScreenRecord = {
  id: string;
  name: string;
  orientation: Orientation;
  lastSeen: string | null;
  place: string;
  defaultPlaylistId: string | null;
  zones: Zone[];
};

export type PlaylistTransition = "fade" | "slide" | "none";

export type PlaylistItemRecord = {
  id: string;
  screenId: string;
  durationSec: number;
  transition: PlaylistTransition;
};

export type PlaylistRecord = {
  id: string;
  name: string;
  items: PlaylistItemRecord[];
};

export type ScheduleRuleRecord = {
  id: string;
  days: number[];
  from: string;
  to: string;
  playlistId: string;
};

export type LocationRecord = {
  id: string;
  name: string;
};

export type MediaAssetRecord = {
  id: string;
  name: string;
  src: string;
  byteSize: number;
  createdAt: string;
};

export type MediaStorageUsage = {
  usedBytes: number;
  limitBytes: number;
  remainingBytes: number;
};

/** POST /api/media: only the newly added asset(s), plus fresh storage usage. */
export type MediaUploadPayload = {
  assets: MediaAssetRecord[];
  storage: MediaStorageUsage;
};

/** DELETE /api/media: ids that were actually removed, plus fresh storage usage. */
export type MediaDeletePayload = {
  ids: string[];
  storage: MediaStorageUsage;
};

/** One page of the media library (GET /api/media). */
export type MediaPagePayload = {
  items: MediaAssetRecord[];
  nextCursor: string | null;
  /** Count for the current search, not just the loaded page. */
  total: number;
  storage: MediaStorageUsage;
};

export type TeamMemberRecord = {
  userId: string;
  email: string;
  name: string;
  role: string;
  locationScope: string;
};

export type TeamInviteRecord = {
  id: string;
  email: string;
  role: string;
  locationScope: string;
  expiresAt: string;
};

export type OrgAlertSettings = {
  offline: boolean;
  empty: boolean;
  sold: boolean;
};

export type ActivityLogEntry = {
  id: string;
  what: string;
  who: string;
  at: string;
};

export type ActivityAlert = {
  kind: "bad" | "warn" | "info";
  message: string;
};

export type ActivityDashboard = {
  stats: { screens: number; online: number; offline: number; notPaired: number };
  alerts: ActivityAlert[];
  screens: Array<{
    id: string;
    name: string;
    place: string;
    status: "on" | "off" | "np";
    label: string;
    detail: string;
    playing: string;
  }>;
  recent: ActivityLogEntry[];
  settings: OrgAlertSettings;
};

export type PlayerPlaylistFrame = {
  screenId: string;
  name: string;
  orientation: Orientation;
  zones: Zone[];
  durationSec: number;
  transition: PlaylistTransition;
};

export type TemplateRecord = {
  id: string;
  name: string;
  zones: Zone[];
};

export type SessionResponse =
  | { status: "signed-out" }
  | { status: "confirm-email" }
  | { status: "needs-organization"; email: string }
  | {
      status: "ready";
      email: string;
      organizationName: string;
      canEdit: boolean;
      canManageTeam: boolean;
      role: string;
      locationScope: string;
    };

export type PlayerItem = {
  id: string;
  name: string;
  price: number;
  category: string;
  available: boolean;
  image?: ItemImage | null;
};

export type PlayerContent = {
  version: string | number | null;
  mode: "design" | "playlist";
  screen: {
    id?: string;
    name: string;
    orientation: Orientation;
    zones: Zone[];
  };
  items: PlayerItem[];
  playlist?: {
    id: string;
    frames: PlayerPlaylistFrame[];
  };
};

export type PairingPoll =
  | { status: "pending" }
  | { status: "expired" }
  | { status: "paired"; token: string };
