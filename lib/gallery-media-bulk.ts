import { parseAdminJsonResponse, readAdminJson } from "@/lib/admin-fetch";
import { ADMIN_SESSION_EXPIRED_CODE } from "@/lib/admin-session-client";
import type { AdminMediaItem } from "@/lib/admin-media-shared";
import { galleryBadgeFlagForMediaType } from "@/lib/gallery-media-badge-type";
import type { GalleryMediaAspect } from "@/lib/gallery-media-aspect";
import { galleryFiltersToQueryParams, type GalleryMediaFilters } from "@/lib/gallery-media-filters";
import {
  buildGalleryMediaSearchParams,
  GALLERY_MEDIA_PAGE_SIZE_MAX
} from "@/lib/gallery-media-query-params";

export type GalleryMediaBulkTargets = {
  mediaCategory: string;
  mediaType: string;
  aspect: "" | GalleryMediaAspect;
};

export const EMPTY_GALLERY_MEDIA_BULK_TARGETS: GalleryMediaBulkTargets = {
  mediaCategory: "",
  mediaType: "",
  aspect: ""
};

export function hasGalleryBulkMetadataTargets(targets: GalleryMediaBulkTargets): boolean {
  return targets.mediaCategory.length > 0 || targets.mediaType.length > 0 || targets.aspect.length > 0;
}

export function buildGalleryBulkMetadataPatch(targets: GalleryMediaBulkTargets): {
  media_category?: string;
  media_type?: string;
  aspect?: GalleryMediaAspect;
  badge?: boolean;
} {
  const patch: {
    media_category?: string;
    media_type?: string;
    aspect?: GalleryMediaAspect;
    badge?: boolean;
  } = {};

  if (targets.mediaCategory) {
    patch.media_category = targets.mediaCategory;
  }

  if (targets.mediaType) {
    patch.media_type = targets.mediaType;
    const badgeFromType = galleryBadgeFlagForMediaType(targets.mediaType);

    if (badgeFromType !== undefined) {
      patch.badge = badgeFromType;
    }
  }

  if (targets.aspect) {
    patch.aspect = targets.aspect;
  }

  return patch;
}

export async function fetchAllGalleryMediaMatching(
  listFilters: GalleryMediaFilters
): Promise<AdminMediaItem[]> {
  const collected: AdminMediaItem[] = [];
  let offset = 0;
  let total = Number.POSITIVE_INFINITY;

  while (offset < total) {
    const query = galleryFiltersToQueryParams(listFilters, {
      offset,
      limit: GALLERY_MEDIA_PAGE_SIZE_MAX
    });
    const search = buildGalleryMediaSearchParams(query);
    const response = await fetch(`/api/admin/media?${search.toString()}`, { cache: "no-store" });
    const data = await readAdminJson<{
      media?: AdminMediaItem[];
      total?: number;
      error?: string;
    }>(response, "Failed to load gallery media for bulk edit.");

    if (!response.ok) {
      throw new Error(data.error ?? "Failed to load gallery media for bulk edit.");
    }

    const page = data.media ?? [];
    total = data.total ?? page.length;
    collected.push(...page);
    offset += page.length;

    if (page.length === 0) {
      break;
    }
  }

  return collected;
}

/** One file the server refused, with the server's words about it. `storageName` is null when the line names no chosen file. */
export type GalleryBulkRefusal = {
  storageName: string | null;
  message: string;
};

/**
 * Reads the server's `failures` lines ("<file>: <why>") back into one refusal
 * per file, so each can be said on its own. A line is matched to the longest
 * chosen file name it starts with.
 */
export function splitGalleryBulkFailures(storageNames: string[], failures: string[]): GalleryBulkRefusal[] {
  const byLength = [...storageNames].sort((a, b) => b.length - a.length);

  return failures.map((line) => {
    const owner = byLength.find((name) => line.startsWith(`${name}: `));

    return owner
      ? { storageName: owner, message: line.slice(owner.length + 2).trim() }
      : { storageName: null, message: line.trim() };
  });
}

/** Names the files an action touched, five at most: `"a.png", "b.png" and 3 more`. */
export function describeGalleryFiles(names: string[]): string {
  const shown = names.slice(0, 5).map((name) => `"${name}"`);
  const hidden = names.length - shown.length;

  return shown.join(", ") + (hidden > 0 ? `${shown.length > 0 ? " and " : ""}${hidden} more` : "");
}

/**
 * Reads a group action's answer. A total failure is a 500 that still lists every
 * refused file in `failures`, so that list is kept; any other error is thrown.
 */
async function readBulkAnswer<T extends { error?: string; code?: string; failures?: string[] }>(
  response: Response,
  fallbackMessage: string
): Promise<T> {
  const data = await parseAdminJsonResponse<T>(response, fallbackMessage);

  if (!response.ok) {
    if (data.code === ADMIN_SESSION_EXPIRED_CODE) {
      throw new Error("Your admin session expired. Sign in again at /admin, then retry.");
    }

    if (!data.failures?.length) {
      throw new Error(data.error ?? fallbackMessage);
    }
  }

  return data;
}

export async function bulkUpdateGalleryMediaMetadata(
  storageNames: string[],
  patch: {
    media_category?: string;
    media_type?: string;
    aspect?: GalleryMediaAspect;
    badge?: boolean;
  }
): Promise<{ updated: number; failures: string[] }> {
  const response = await fetch("/api/admin/media/bulk", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ storageNames, ...patch })
  });
  const data = await readBulkAnswer<{ error?: string; code?: string; updated?: number; failures?: string[] }>(
    response,
    "Failed to bulk update gallery media."
  );

  const failures = data.failures ?? [];

  return { updated: data.updated ?? (response.ok ? storageNames.length - failures.length : 0), failures };
}

/** A partial delete is not an error: the files the server kept come back as `failures`. */
export async function bulkDeleteGalleryMedia(
  storageNames: string[]
): Promise<{ deleted: number; failures: string[] }> {
  const response = await fetch("/api/admin/media/bulk", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ storageNames })
  });
  const data = await readBulkAnswer<{
    error?: string;
    code?: string;
    deleted?: number;
    warning?: string;
    failures?: string[];
  }>(response, "Failed to delete gallery media.");

  const failures = data.failures ?? (data.warning ? [data.warning] : []);

  return { deleted: data.deleted ?? (response.ok ? storageNames.length - failures.length : 0), failures };
}
