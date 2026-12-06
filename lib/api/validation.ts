import { DataError } from "@/lib/data/errors";
import type { PageQuery } from "@/lib/api/http";
import { isItemImageStyle, normalizeItemImageStyle } from "@/lib/menu/item-image";
import type { ItemImageStyle } from "@/lib/menu/types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isUuid(value: string | undefined): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export async function requireRouteId(params: RouteParams): Promise<string> {
  const resolved = await params;
  const id = typeof resolved.id === "string" ? resolved.id : "";
  if (!isUuid(id)) throw new DataError(400, "That record id is not valid.");
  return id;
}

type RouteParams = Promise<Record<string, string | string[] | undefined>>;

export function parsePage(request: Request, options: { maxLimit?: number; defaultLimit?: number } = {}): PageQuery {
  const url = new URL(request.url);
  const maxLimit = options.maxLimit ?? 1000;
  return {
    limit: clampInteger(url.searchParams.get("limit"), 1, maxLimit, options.defaultLimit ?? maxLimit),
    offset: clampInteger(url.searchParams.get("offset"), 0, 100_000, 0),
  };
}

export function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : Number.NaN;
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function requireEmail(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "Enter a valid email address.");
  const email = value.trim();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new DataError(400, "Enter a valid email address.");
  }
  return email;
}

export function requirePassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 72) {
    throw new DataError(400, "Password must be 8 to 72 characters.");
  }
  return value;
}

export function requireBusinessName(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "Enter a business name.");
  const name = value.trim();
  if (!name || name.length > 80) throw new DataError(400, "Enter a business name up to 80 characters.");
  return name;
}

export function requireScreenName(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "A screen needs a name.");
  const name = value.trim();
  if (!name || name.length > 120) throw new DataError(400, "A screen needs a name.");
  return name;
}

export function requireOrientation(value: unknown): "landscape" | "portrait" {
  if (value !== "landscape" && value !== "portrait") {
    throw new DataError(400, "Choose landscape or portrait.");
  }
  return value;
}

export function requirePairingCode(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "Enter the 6-character code shown on the TV.");
  const code = value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new DataError(400, "Enter the 6-character code shown on the TV.");
  }
  return code;
}

export function requireItemName(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "An item needs a name.");
  const name = value.trim();
  if (!name || name.length > 120) throw new DataError(400, "An item needs a name.");
  return name;
}

export function requirePrice(value: unknown): number {
  const price = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value) : Number.NaN;
  if (!Number.isFinite(price) || price < 0) throw new DataError(400, "Enter a valid price.");
  return price;
}

export function requireCategory(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "Enter a category.");
  const category = value.trim() || "Other";
  if (category.length > 80) throw new DataError(400, "Enter a category up to 80 characters.");
  return category;
}

export function requireTemplateName(value: unknown): string {
  if (typeof value !== "string") throw new DataError(400, "Give your template a name first.");
  const name = value.trim();
  if (!name || name.length > 60) throw new DataError(400, "Give your template a name first.");
  return name;
}

export function requireSecret(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > 500) {
    throw new DataError(400, "The pairing session is not valid.");
  }
  return value;
}

export function requireItemImageStyle(value: unknown): ItemImageStyle {
  if (!isItemImageStyle(value)) throw new DataError(400, "Choose a corner radius, fit, border width, and hex color.");
  return normalizeItemImageStyle(value);
}

export function requireDeviceToken(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > 500) {
    throw new DataError(400, "This screen is not paired.");
  }
  return value;
}
