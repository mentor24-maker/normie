"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_GALLERY_MEDIA_FILTERS,
  galleryFiltersToQueryParams,
  type GalleryMediaFilters
} from "@/lib/gallery-media-filters";
import { readAdminJson } from "@/lib/admin-fetch";
import type { AdminMediaItem } from "@/lib/admin-media-shared";
import { buildGalleryMediaSearchParams } from "@/lib/gallery-media-query-params";

type GalleryMediaListResponse = {
  media?: AdminMediaItem[];
  total?: number;
  limit?: number;
  offset?: number;
  error?: string;
};

export function useGalleryMediaLibrary(options?: {
  enabled?: boolean;
  syncOnFirstLoad?: boolean;
  /** When set (e.g. bulk edit), list queries use these filters instead of live category/type/aspect. */
  listQueryFilters?: GalleryMediaFilters | null;
  /** A failed reload of the same query keeps the files already shown (a lost connection must not look like a deletion). */
  keepListOnSameQueryError?: boolean;
}) {
  const keepListOnSameQueryError = options?.keepListOnSameQueryError ?? false;
  const enabled = options?.enabled ?? true;
  const [media, setMedia] = useState<AdminMediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<GalleryMediaFilters>(DEFAULT_GALLERY_MEDIA_FILTERS);
  const [debouncedFilename, setDebouncedFilename] = useState("");
  const mediaRef = useRef<AdminMediaItem[]>([]);
  const hasSyncedIndexRef = useRef(false);
  const latestLoadRef = useRef(0);
  const loadedQueryKeyRef = useRef<string | null>(null);

  useEffect(() => {
    mediaRef.current = media;
  }, [media]);

  const loadMedia = useCallback(
    async (loadOptions?: { sync?: boolean; append?: boolean }) => {
      if (!enabled) {
        return;
      }

      const querySource = options?.listQueryFilters ?? filters;
      const activeFilters: GalleryMediaFilters = {
        filename: options?.listQueryFilters ? querySource.filename : debouncedFilename,
        extension: querySource.extension,
        kind: querySource.kind,
        mediaCategory: querySource.mediaCategory,
        mediaType: querySource.mediaType,
        aspect: querySource.aspect,
        requirePoll: filters.requirePoll,
        sort: querySource.sort,
        not: querySource.not
      };
      const offset = loadOptions?.append ? mediaRef.current.length : 0;
      const query = galleryFiltersToQueryParams(activeFilters, { offset });
      const search = buildGalleryMediaSearchParams(query, { sync: loadOptions?.sync });
      const queryKey = buildGalleryMediaSearchParams(galleryFiltersToQueryParams(activeFilters, { offset: 0 })).toString();

      const loadId = latestLoadRef.current + 1;
      latestLoadRef.current = loadId;
      setIsLoading(true);
      setLoadError(null);

      try {
        const response = await fetch(`/api/admin/media?${search.toString()}`, {
          cache: "no-store"
        });

        const data = await readAdminJson<GalleryMediaListResponse>(response, "Failed to load media library.");

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load media library.");
        }

        // An older answer arriving after a newer load must not replace it.
        if (loadId !== latestLoadRef.current) {
          return;
        }

        const nextMedia = data.media ?? [];
        if (!loadOptions?.append) {
          loadedQueryKeyRef.current = queryKey;
        }
        setMedia(loadOptions?.append ? (current) => [...current, ...nextMedia] : nextMedia);
        setTotal(data.total ?? nextMedia.length);
      } catch (loadError) {
        if (loadId !== latestLoadRef.current) {
          return;
        }

        setLoadError(loadError instanceof Error ? loadError.message : "Failed to load media library.");
        if (!loadOptions?.append && !(keepListOnSameQueryError && queryKey === loadedQueryKeyRef.current)) {
          setMedia([]);
          setTotal(0);
        }
      } finally {
        if (loadId === latestLoadRef.current) {
          setIsLoading(false);
        }
      }
    },
    [
      debouncedFilename,
      enabled,
      keepListOnSameQueryError,
      filters.aspect,
      filters.extension,
      filters.kind,
      filters.mediaCategory,
      filters.mediaType,
      filters.requirePoll,
      filters.sort,
      filters.not,
      options?.listQueryFilters
    ]
  );

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedFilename(filters.filename);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [filters.filename]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const shouldSync = options?.syncOnFirstLoad && !hasSyncedIndexRef.current;
    hasSyncedIndexRef.current = true;
    void loadMedia({ sync: shouldSync });
  }, [
    debouncedFilename,
    enabled,
    filters.aspect,
    filters.extension,
    filters.kind,
    filters.mediaCategory,
    filters.mediaType,
    filters.requirePoll,
    filters.sort,
    filters.not,
    loadMedia,
    options?.listQueryFilters,
    options?.syncOnFirstLoad
  ]);

  /** Takes files the server confirmed gone out of the list and the total, so a failed reload cannot show them again. */
  const dropFromList = useCallback((isGone: (item: AdminMediaItem) => boolean) => {
    const removed = mediaRef.current.filter(isGone).length;

    if (removed === 0) {
      return;
    }

    setMedia((current) => current.filter((item) => !isGone(item)));
    setTotal((current) => Math.max(0, current - removed));
  }, []);

  function clearFilters() {
    setFilters(DEFAULT_GALLERY_MEDIA_FILTERS);
    setDebouncedFilename("");
  }

  const rangeStart = total === 0 ? 0 : 1;
  const rangeEnd = media.length;
  const canLoadMore = media.length < total;

  return {
    media,
    total,
    isLoading,
    filters,
    debouncedFilename,
    setFilters,
    loadMedia,
    dropFromList,
    clearFilters,
    rangeStart,
    rangeEnd,
    canLoadMore,
    loadError
  };
}
