export const STORAGE_BUCKET = "menuloop";

export function mediaObjectPath(organizationId: string, fileName: string): string {
  return `${organizationId}/media/${fileName}`;
}

export function itemObjectPath(organizationId: string, itemId: string, revision: number): string {
  return `${organizationId}/items/${itemId}-${revision}.webp`;
}

export function signageObjectPath(organizationId: string, screenId: string, slideId: string): string {
  return `${organizationId}/signage/${screenId}/${slideId}.jpg`;
}

export function isStorageObjectPathForOrg(organizationId: string, objectPath: string): boolean {
  return objectPath.startsWith(`${organizationId}/`);
}
