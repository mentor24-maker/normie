"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { AdminInlineNote, AdminResult, useAdminReporter } from "@/components/admin-message-strip";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GalleryMediaCardMetadata } from "@/components/gallery-media-card-metadata";
import { GalleryMediaDetailModal } from "@/components/gallery-media-detail-modal";
import { GalleryPollCreatePanel } from "@/components/gallery-poll-create-panel";
import { GalleryPollAssociateMenu } from "@/components/gallery-poll-associate-menu";
import { GalleryMediaFilterBar } from "@/components/gallery-media-filter-bar";
import { GalleryMediaListTable } from "@/components/gallery-media-list-table";
import { GalleryViewToggle } from "@/components/gallery-view-toggle";
import { readAdminJson } from "@/lib/admin-fetch";
import type { AdminMediaItem } from "@/lib/admin-media-shared";
import { formatGalleryDisplayFileName } from "@/lib/gallery-display-filename";
import { getGalleryMediaThumbnailUrl } from "@/lib/gallery-media-thumbnail";
import type { GalleryMediaAspect } from "@/lib/gallery-media-aspect";
import { buildGalleryMediaCategoryOptions } from "@/lib/gallery-media-category";
import {
  bulkDeleteGalleryMedia,
  bulkUpdateGalleryMediaMetadata,
  buildGalleryBulkMetadataPatch,
  describeGalleryFiles,
  EMPTY_GALLERY_MEDIA_BULK_TARGETS,
  fetchAllGalleryMediaMatching,
  hasGalleryBulkMetadataTargets,
  splitGalleryBulkFailures,
  type GalleryMediaBulkTargets
} from "@/lib/gallery-media-bulk";
import type { GalleryMediaFilters } from "@/lib/gallery-media-filters";
import { nextGalleryMediaListSort, type GalleryMediaListSortKey } from "@/lib/gallery-media-list-sort";
import { useGalleryMarqueeSelection } from "@/lib/use-gallery-marquee-selection";
import { useGalleryMediaLibrary } from "@/lib/use-gallery-media-library";
import { useGalleryViewMode } from "@/lib/gallery-view-mode";

function mapMetadataPatch(patch: {
  media_category?: string;
  media_type?: string;
  aspect?: GalleryMediaAspect;
}): Partial<AdminMediaItem> {
  return {
    ...(patch.media_category !== undefined ? { mediaCategory: patch.media_category } : {}),
    ...(patch.media_type !== undefined ? { mediaType: patch.media_type } : {}),
    ...(patch.aspect !== undefined ? { aspect: patch.aspect } : {})
  };
}

function storageNameForItem(item: AdminMediaItem): string {
  const name = item.name.trim();

  if (name) {
    return name;
  }

  return (item.storageName ?? "").trim();
}

export function AdminGalleryWorkspace() {
  const [viewMode, setViewMode] = useGalleryViewMode();
  const reporter = useAdminReporter("gallery");
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedStorageNames, setSelectedStorageNames] = useState<Set<string>>(() => new Set());
  const [associateStorageName, setAssociateStorageName] = useState<string | null>(null);
  const [bulkAssociateOpen, setBulkAssociateOpen] = useState(false);
  const [generateTarget, setGenerateTarget] = useState<{
    storageName: string;
    fileName: string;
    imagePath: string;
  } | null>(null);
  const [detailItem, setDetailItem] = useState<AdminMediaItem | null>(null);
  const [listFiltersSnapshot, setListFiltersSnapshot] = useState<GalleryMediaFilters | null>(null);
  const [bulkTargets, setBulkTargets] = useState<GalleryMediaBulkTargets>(EMPTY_GALLERY_MEDIA_BULK_TARGETS);
  const [isResolvingBulkSelection, setIsResolvingBulkSelection] = useState(false);
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkAssociating, setIsBulkAssociating] = useState(false);
  const [isSingleAssociating, setIsSingleAssociating] = useState(false);
  const associateWrapRef = useRef<HTMLDivElement | null>(null);
  const bulkAssociateWrapRef = useRef<HTMLDivElement | null>(null);
  const generateWrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!associateStorageName && !bulkAssociateOpen && !generateTarget) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      const insideAssociate = associateWrapRef.current?.contains(target);
      const insideBulkAssociate = bulkAssociateWrapRef.current?.contains(target);
      const insideGenerate = generateWrapRef.current?.contains(target);

      if (!insideAssociate && !insideBulkAssociate && !insideGenerate) {
        setAssociateStorageName(null);
        setBulkAssociateOpen(false);
        setGenerateTarget(null);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [associateStorageName, bulkAssociateOpen, generateTarget]);

  const {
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
  } = useGalleryMediaLibrary({
    syncOnFirstLoad: true,
    keepListOnSameQueryError: true,
    listQueryFilters: listFiltersSnapshot
  });

  const bulkEditActive = selectedStorageNames.size > 0;
  const selectedCount = selectedStorageNames.size;
  const checkAllChecked = total > 0 && selectedCount === total;
  const checkAllIndeterminate = selectedCount > 0 && !checkAllChecked;

  const categoryOptions = useMemo(
    () => buildGalleryMediaCategoryOptions(media.map((item) => item.mediaCategory ?? "")),
    [media]
  );

  // Every ticked file: the loaded ones in page order, then any ticked by Check All that are not loaded yet.
  const selectedStorageNamesInOrder = useMemo(() => {
    const loaded = media.map((item) => storageNameForItem(item)).filter((name) => selectedStorageNames.has(name));
    const loadedSet = new Set(loaded);

    return [...loaded, ...[...selectedStorageNames].filter((name) => !loadedSet.has(name))];
  }, [media, selectedStorageNames]);

  // Polls already given to a file earlier in this selection, so a retry never takes one back.
  const linkedPollIdsRef = useRef<Set<string>>(new Set());

  function buildListFiltersSnapshot(): GalleryMediaFilters {
    return {
      ...filters,
      filename: debouncedFilename
    };
  }

  function clearBulkSelection() {
    linkedPollIdsRef.current = new Set();
    setSelectedStorageNames(new Set());
    setListFiltersSnapshot(null);
    setBulkTargets(EMPTY_GALLERY_MEDIA_BULK_TARGETS);
  }

  function ensureBulkEditSnapshot() {
    if (listFiltersSnapshot) {
      return listFiltersSnapshot;
    }

    const snapshot = buildListFiltersSnapshot();
    setListFiltersSnapshot(snapshot);
    return snapshot;
  }

  function setBulkSelection(next: Set<string>) {
    if (next.size === 0) {
      clearBulkSelection();
      return;
    }

    // A selection that shares no file with the old one starts with every poll free again.
    if (![...next].some((name) => selectedStorageNames.has(name))) {
      linkedPollIdsRef.current = new Set();
    }

    ensureBulkEditSnapshot();
    setSelectedStorageNames(next);
  }

  const selectionBusy = isResolvingBulkSelection || isBulkEditing || isBulkDeleting || isBulkAssociating || isSingleAssociating;

  /** After a group action: the files it could not do stay ticked, and every other tick goes. */
  function keepOnlyTicked(stillTicked: string[]) {
    if (stillTicked.length === 0) {
      clearBulkSelection();
      return;
    }

    setSelectedStorageNames(new Set(stillTicked));
  }

  const {
    gridRef,
    marqueeRect,
    previewStorageNames,
    isDragging: isMarqueeDragging,
    handleGridPointerDownCapture
  } = useGalleryMarqueeSelection({
    enabled: viewMode === "gallery" && !selectionBusy && media.length > 0,
    selectedStorageNames,
    onSelectionBegin: () => {
      ensureBulkEditSnapshot();
    },
    onSelectionChange: setBulkSelection
  });

  function toggleCardSelection(storageName: string, checked: boolean) {
    if (!checked) {
      setSelectedStorageNames((current) => {
        const next = new Set(current);
        next.delete(storageName);

        if (next.size === 0) {
          linkedPollIdsRef.current = new Set();
          setListFiltersSnapshot(null);
          setBulkTargets(EMPTY_GALLERY_MEDIA_BULK_TARGETS);
        }

        return next;
      });
      return;
    }

    ensureBulkEditSnapshot();
    setSelectedStorageNames((current) => new Set(current).add(storageName));
  }

  async function handleCheckAllChange(checked: boolean) {
    if (!checked) {
      clearBulkSelection();
      return;
    }

    const snapshot = ensureBulkEditSnapshot();
    setIsResolvingBulkSelection(true);
    reporter.begin("select");

    try {
      const items = await fetchAllGalleryMediaMatching(snapshot);
      const names = items.map(storageNameForItem).filter((name) => name.length > 0);

      if (names.length === 0) {
        reporter.fail("select", "No files match the current filters.");
        clearBulkSelection();
        return;
      }

      setSelectedStorageNames(new Set(names));
    } catch (selectionError) {
      clearBulkSelection();
      reporter.fail(
        "select",
        selectionError instanceof Error ? selectionError.message : "Failed to select gallery media for bulk edit."
      );
    } finally {
      setIsResolvingBulkSelection(false);
    }
  }

  const { confirm, dialog } = useAdminConfirm();

  async function handleBulkDelete() {
    if (selectedCount === 0) {
      return;
    }

    const shownNames = media
      .filter((item) => selectedStorageNames.has(storageNameForItem(item)))
      .map((item) => formatGalleryDisplayFileName(item.name));
    const listedNames = shownNames.slice(0, 5).map((name) => `"${name}"`);
    const hiddenCount = selectedCount - listedNames.length;
    const nameList = listedNames.join(", ") + (hiddenCount > 0 ? `${listedNames.length > 0 ? " and " : ""}${hiddenCount} more` : "");

    const confirmed = await confirm({
      title: `Delete ${selectedCount} file${selectedCount === 1 ? "" : "s"} from the gallery?`,
      message: `${nameList ? `${nameList}. ` : ""}This cannot be undone.`,
      confirmLabel: selectedCount === 1 ? "Delete File" : "Delete Files",
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    const chosen = [...selectedStorageNames];

    setIsBulkDeleting(true);
    reporter.begin("bulk-delete");
    reporter.begin("bulk-delete:files");
    for (const storageName of chosen) {
      reporter.begin(`bulk-delete:${storageName}`);
    }

    try {
      const { failures } = await bulkDeleteGalleryMedia(chosen);
      const refused = splitGalleryBulkFailures(chosen, failures);
      const refusedNames = new Set(refused.flatMap((entry) => (entry.storageName ? [entry.storageName] : [])));
      const deleted = chosen.filter((storageName) => !refusedNames.has(storageName));

      // The files the server refused stay ticked, each with its own error.
      for (const entry of refused) {
        reporter.fail(
          `bulk-delete:${entry.storageName ?? "files"}`,
          entry.storageName
            ? `Could not delete file "${entry.storageName}": ${entry.message}`
            : `Could not delete a file: ${entry.message}`
        );
      }

      keepOnlyTicked([...refusedNames]);

      if (deleted.length > 0) {
        // Gone files leave the list now, so a failed reload cannot bring them back as cards.
        const goneNames = new Set(deleted);
        dropFromList((item) => goneNames.has(storageNameForItem(item)));
        setAssociateStorageName(null);
        setGenerateTarget(null);
        setDetailItem((current) => (current && deleted.includes(storageNameForItem(current)) ? null : current));
        reporter.success("bulk-delete", `Deleted ${describeGalleryFiles(deleted)} from the gallery.`);
      }
    } catch (deleteError) {
      // Nothing was answered for the files, so each one carries the error and stays ticked.
      const text = deleteError instanceof Error ? deleteError.message : "Failed to delete gallery media.";

      for (const storageName of chosen) {
        reporter.fail(`bulk-delete:${storageName}`, `Could not delete file "${storageName}": ${text}`);
      }
    } finally {
      setIsBulkDeleting(false);
    }

    await loadMedia();
  }

  async function handleBulkEdit() {
    if (!bulkEditActive || selectedCount === 0) {
      return;
    }

    reporter.begin("bulk-edit");

    if (!hasGalleryBulkMetadataTargets(bulkTargets)) {
      reporter.fail("bulk-edit", "Choose at least one of Category, Type, or Aspect to apply.");
      return;
    }

    const patch = buildGalleryBulkMetadataPatch(bulkTargets);
    const chosen = [...selectedStorageNames];

    setIsBulkEditing(true);
    reporter.begin("bulk-edit:files");
    for (const storageName of chosen) {
      reporter.begin(`bulk-edit:${storageName}`);
    }

    try {
      const { failures } = await bulkUpdateGalleryMediaMetadata(chosen, patch);
      const refused = splitGalleryBulkFailures(chosen, failures);
      const refusedNames = new Set(refused.flatMap((entry) => (entry.storageName ? [entry.storageName] : [])));
      const updated = chosen.filter((storageName) => !refusedNames.has(storageName));

      for (const entry of refused) {
        reporter.fail(
          `bulk-edit:${entry.storageName ?? "files"}`,
          entry.storageName
            ? `Could not update file "${entry.storageName}": ${entry.message}`
            : `Could not update a file: ${entry.message}`
        );
      }

      if (refusedNames.size === 0) {
        clearBulkSelection();
      } else {
        // What was chosen to apply stays, so the refused files can be tried again.
        setSelectedStorageNames(new Set(refusedNames));
      }

      if (updated.length > 0) {
        reporter.success("bulk-edit", `Updated metadata for ${describeGalleryFiles(updated)}.`);
      }
    } catch (bulkError) {
      const text = bulkError instanceof Error ? bulkError.message : "Failed to bulk update gallery media.";

      for (const storageName of chosen) {
        reporter.fail(`bulk-edit:${storageName}`, `Could not update file "${storageName}": ${text}`);
      }
    } finally {
      setIsBulkEditing(false);
    }

    await loadMedia();
  }

  function handleClearFilters() {
    if (selectionBusy) {
      return;
    }

    clearBulkSelection();
    clearFilters();
  }

  function sortByColumn(key: GalleryMediaListSortKey) {
    setFilters((current) => ({ ...current, sort: nextGalleryMediaListSort(current.sort, key) }));
  }

  async function patchGalleryMetadata(
    item: AdminMediaItem,
    patch: {
      media_category?: string;
      media_type?: string;
      aspect?: GalleryMediaAspect;
    },
    successMessage?: string
  ) {
    const storageName = storageNameForItem(item);
    const action = `edit:${storageName}`;

    reporter.begin(action);

    try {
      const response = await fetch("/api/admin/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storageName, ...patch })
      });
      const data = await readAdminJson<{ error?: string }>(response, "Failed to update gallery media.");

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to update gallery media.");
      }

      if (successMessage) {
        reporter.success(action, successMessage);
      }

      await loadMedia();

      if (detailItem && storageNameForItem(detailItem) === storageName) {
        setDetailItem((current) => (current ? { ...current, ...mapMetadataPatch(patch) } : current));
      }
    } catch (updateError) {
      reporter.fail(
        action,
        `Could not update file "${storageName}": ${
          updateError instanceof Error ? updateError.message : "Failed to update gallery media."
        }`
      );
    }
  }

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) {
      return;
    }

    const fileList = Array.from(files);

    setIsUploading(true);
    reporter.begin("upload");
    for (const file of fileList) {
      reporter.begin(`upload:${file.name}`);
    }

    const uploadedNames: string[] = [];
    const failures: { fileName: string; text: string }[] = [];

    try {
      for (const file of fileList) {
        try {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch("/api/admin/media", {
            method: "POST",
            body: formData
          });

          const data = await readAdminJson<{ error?: string; media?: AdminMediaItem }>(
            response,
            "Failed to upload media."
          );

          if (!response.ok) {
            failures.push({ fileName: file.name, text: `${file.name}: ${data.error ?? "Failed to upload media."}` });
            continue;
          }

          uploadedNames.push(data.media?.name ?? file.name);
        } catch (uploadError) {
          failures.push({
            fileName: file.name,
            text: `${file.name}: ${uploadError instanceof Error ? uploadError.message : "Failed to upload media."}`
          });
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // One error for each refused file; the summary of what worked goes last so it shows in the strip.
      for (const failure of failures) {
        reporter.fail(`upload:${failure.fileName}`, failure.text);
      }

      if (uploadedNames.length > 0) {
        reporter.success(
          "upload",
          uploadedNames.length === 1
            ? `Uploaded ${uploadedNames[0]} to the gallery.`
            : `Uploaded ${uploadedNames.length} files to the gallery.`
        );
        await loadMedia();
      }
    } finally {
      setIsUploading(false);
    }
  }

  const failGenerate = useCallback(
    (text: string) => reporter.fail(`generate:${generateTarget?.storageName ?? ""}`, text),
    [reporter, generateTarget?.storageName]
  );

  const workingText = isUploading
    ? "Uploading to the gallery…"
    : isBulkDeleting
      ? "Deleting files from the gallery…"
      : isBulkEditing
        ? "Updating files in the gallery…"
        : isBulkAssociating
          ? "Associating files with polls…"
          : null;

  /** Associate / Generate popups — shared by the gallery cards and the list rows. */
  function renderMediaActions(item: AdminMediaItem) {
    if (item.kind !== "image") {
      return null;
    }

    const storageName = storageNameForItem(item);

    return (
      <div className="admin-gallery-card-action-buttons">
        <div
          className="admin-gallery-popup-wrap"
          ref={associateStorageName === storageName ? associateWrapRef : undefined}
        >
          <button
            className="btn"
            disabled={selectionBusy}
            onClick={() => {
              setGenerateTarget(null);
              setBulkAssociateOpen(false);
              setAssociateStorageName((current) => (current === storageName ? null : storageName));
            }}
            type="button"
          >
            Associate
          </button>
          {associateStorageName === storageName ? (
            <GalleryPollAssociateMenu
              onAssociated={() => {
                setAssociateStorageName(null);
                // The card linked this file, so it is no longer ticked for the next group try.
                toggleCardSelection(storageName, false);
                void loadMedia();
              }}
              onBusyChange={setIsSingleAssociating}
              onClose={() => setAssociateStorageName(null)}
              linkedPollIds={linkedPollIdsRef.current}
              onPollsLinked={(ids) => ids.forEach((id) => linkedPollIdsRef.current.add(id))}
              storageNames={[storageName]}
            />
          ) : null}
        </div>
        <div
          className="admin-gallery-popup-wrap"
          ref={generateTarget?.storageName === storageName ? generateWrapRef : undefined}
        >
          <button
            className="btn"
            onClick={() => {
              setAssociateStorageName(null);
              setGenerateTarget((current) =>
                current?.storageName === storageName
                  ? null
                  : {
                      storageName,
                      fileName: item.name,
                      imagePath: item.path
                    }
              );
            }}
            type="button"
          >
            Generate
          </button>
          {generateTarget?.storageName === storageName ? (
            <GalleryPollCreatePanel
              fileName={generateTarget.fileName}
              imagePath={generateTarget.imagePath}
              onClose={() => setGenerateTarget(null)}
              onCreated={(text) => {
                reporter.success(`generate:${generateTarget.storageName}`, text);
                setGenerateTarget(null);
              }}
              onError={failGenerate}
              onStart={() => reporter.begin(`generate:${generateTarget.storageName}`)}
              storageName={generateTarget.storageName}
            />
          ) : null}
        </div>
      </div>
    );
  }

  function openDetailItem(item: AdminMediaItem) {
    setAssociateStorageName(null);
    setGenerateTarget(null);
    setDetailItem(item);
  }

  return (
    <section className="admin-stack">
      {dialog}
      <section className="admin-section">
        <div className="admin-gallery-page-header alphire-admin-title-row">
          <div className="admin-gallery-page-heading">
            <h1 className="alphire-admin-title">Gallery</h1>
            <p className="alphire-admin-title-line">The media library for pages and polls.</p>
          </div>
          <div className="admin-actions">
            <button
              className={`btn${isUploadOpen ? " is-active" : " btn-primary"}`}
              onClick={() => setIsUploadOpen((current) => !current)}
              type="button"
              aria-expanded={isUploadOpen}
            >
              {isUploadOpen ? "Close" : "Upload Media"}
            </button>
          </div>
        </div>
        <p className="page-copy admin-copy">
          Files live in the Supabase Storage <code>gallery</code> bucket. Set Type to Badge on an image to include it in
          reward badge symbol pickers.
        </p>
        {isUploadOpen ? (
          <div className="gallery-controls">
            <div className="gallery-upload-card">
              <div className="gallery-upload-copy">
                <strong>Upload to Gallery</strong>
                <span>Supports images and videos. You can select multiple files at once.</span>
              </div>
              <input
                ref={fileInputRef}
                aria-label="Upload Media Files"
                className="gallery-file-input"
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={(event) => void handleUpload(event.target.files)}
              />
              <button
                className="btn"
                onClick={() => fileInputRef.current?.click()}
                type="button"
                disabled={isUploading}
              >
                {isUploading ? "Uploading..." : "Choose Files"}
              </button>
            </div>
          </div>
        ) : null}

        <AdminResult reporter={reporter} working={workingText} />
        {loadError ? <AdminInlineNote>{loadError}</AdminInlineNote> : null}
      </section>

      <section className="admin-section">
        <div className="admin-toolbar">
          <div>
            <div className="panel-label">Library</div>
            <h2>Available Media</h2>
            <p className="page-copy admin-copy">
              {bulkEditActive
                ? isResolvingBulkSelection
                  ? "Selecting all files that match the current filters..."
                  : viewMode === "list"
                    ? `Bulk edit: ${selectedCount} file${selectedCount === 1 ? "" : "s"} selected. Check more rows to add. Then Edit or Delete.`
                    : `Bulk edit: ${selectedCount} file${selectedCount === 1 ? "" : "s"} selected. Drag across tiles to select more. Hold Shift to add. Then Edit or Delete.`
                : isLoading && media.length === 0
                  ? "Loading media..."
                  : total === 0
                    ? "No files match the current filters."
                    : `Showing ${rangeStart}–${rangeEnd} of ${total} file${total === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="admin-actions">
            <GalleryViewToggle onChange={setViewMode} value={viewMode} />
            <button
              className="btn"
              onClick={() => void loadMedia({ sync: true })}
              type="button"
              disabled={isLoading}
            >
              Refresh
            </button>
          </div>
        </div>

        <GalleryMediaFilterBar
          onePanelRow
          bulkDeleteDisabled={
            selectionBusy || selectedCount === 0
          }
          bulkEditActive={bulkEditActive}
          bulkEditDisabled={
            !bulkEditActive ||
            selectionBusy ||
            selectedCount === 0 ||
            !hasGalleryBulkMetadataTargets(bulkTargets)
          }
          bulkTargets={bulkTargets}
          categoryOptions={categoryOptions}
          checkAllChecked={checkAllChecked}
          checkAllIndeterminate={checkAllIndeterminate}
          checkAllDisabled={selectionBusy}
          filters={filters}
          isBulkDeleting={isBulkDeleting}
          isBulkEditing={isBulkEditing}
          bulkAssociateDisabled={selectionBusy || selectedCount === 0}
          bulkAssociateOpen={bulkAssociateOpen}
          bulkAssociateWrapRef={bulkAssociateWrapRef}
          onBulkAssociateToggle={() => {
            setAssociateStorageName(null);
            setGenerateTarget(null);
            setBulkAssociateOpen((current) => !current);
          }}
          onBulkDelete={() => void handleBulkDelete()}
          onBulkEdit={() => void handleBulkEdit()}
          onBulkTargetsChange={setBulkTargets}
          onChange={setFilters}
          onCheckAllChange={(checked) => void handleCheckAllChange(checked)}
          onClear={handleClearFilters}
          clearDisabled={selectionBusy}
          selectedCount={selectedCount}
          selectedStorageNamesInOrder={selectedStorageNamesInOrder}
          showFiltersHeading
          onBulkAssociated={(stillTicked) => {
            setBulkAssociateOpen(false);
            keepOnlyTicked(stillTicked);
            void loadMedia();
          }}
          onBulkAssociateBusyChange={setIsBulkAssociating}
          linkedPollIds={linkedPollIdsRef.current}
          onPollsLinked={(ids) => ids.forEach((id) => linkedPollIdsRef.current.add(id))}
        />

        {viewMode === "list" ? (
          <GalleryMediaListTable
            emptyMessage="No media found yet."
            getRowClassName={(item) =>
              selectedStorageNames.has(storageNameForItem(item)) ? "is-bulk-selected" : ""
            }
            isLoading={isLoading}
            items={media}
            leadingColumns={[
              {
                id: "select",
                header: <span className="sr-only">Select</span>,
                className: "gallery-media-list-select-col",
                render: (item) => {
                  const storageName = storageNameForItem(item);

                  return (
                    <input
                      aria-label={`Select ${item.name}`}
                      checked={selectedStorageNames.has(storageName)}
                      disabled={selectionBusy}
                      onChange={(event) => toggleCardSelection(storageName, event.target.checked)}
                      type="checkbox"
                    />
                  );
                }
              }
            ]}
            onOpenItem={openDetailItem}
            onSortColumn={sortByColumn}
            sort={filters.sort}
            trailingColumns={[
              {
                id: "actions",
                header: "Actions",
                className: "gallery-media-list-action-col",
                render: renderMediaActions
              }
            ]}
          />
        ) : (
          <div
            className={`builder-gallery-grid admin-gallery-media-grid${isMarqueeDragging ? " is-marquee-dragging" : ""}`}
            onPointerDownCapture={handleGridPointerDownCapture}
            ref={gridRef}
          >
            {marqueeRect ? (
              <div
                className="admin-gallery-marquee"
                style={{
                  left: `${marqueeRect.left}px`,
                  top: `${marqueeRect.top}px`,
                  width: `${marqueeRect.width}px`,
                  height: `${marqueeRect.height}px`
                }}
              />
            ) : null}
            {media.map((item) => {
              const storageName = storageNameForItem(item);
              const isSelected = selectedStorageNames.has(storageName);
              const isPreviewSelected = previewStorageNames.has(storageName);
              const displayName = formatGalleryDisplayFileName(item.name);

              return (
                <article
                  className={`builder-gallery-card builder-gallery-card-static admin-gallery-library-card${isSelected || isPreviewSelected ? " is-bulk-selected" : ""}${isPreviewSelected && !isSelected ? " is-marquee-preview" : ""}`}
                  data-gallery-storage-name={storageName}
                  key={item.path}
                >
                  <label className="admin-gallery-card-select">
                    <input
                      aria-label={`Select ${item.name}`}
                      checked={isSelected}
                      disabled={selectionBusy}
                      onChange={(event) => toggleCardSelection(storageName, event.target.checked)}
                      type="checkbox"
                    />
                  </label>
                  <div className="builder-gallery-thumb">
                    {item.kind === "image" ? (
                      <Image
                        alt={item.name}
                        draggable={false}
                        fill
                        sizes="(min-width: 1200px) 25vw, 50vw"
                        src={getGalleryMediaThumbnailUrl(item.path)}
                      />
                    ) : (
                      <video className="builder-gallery-video" controls preload="metadata" src={item.path} />
                    )}
                  </div>
                  <div className="admin-gallery-file-name-slot">
                    <button
                      className="admin-gallery-file-name-button"
                      onClick={() => openDetailItem(item)}
                      title={item.name}
                      type="button"
                    >
                      <span className="admin-gallery-file-name">{displayName}</span>
                    </button>
                  </div>
                  <span className="gallery-meta admin-gallery-card-meta">
                    {item.directory} · {item.kind}
                  </span>
                  <GalleryMediaCardMetadata item={item} />
                  {item.kind === "image" ? (
                    <div className="admin-gallery-card-actions">{renderMediaActions(item)}</div>
                  ) : null}
                </article>
              );
            })}
            {!isLoading && media.length === 0 ? (
              <div className="builder-gallery-empty">No media found yet.</div>
            ) : null}
          </div>
        )}

        {canLoadMore ? (
          <div className="admin-gallery-load-more">
            <button
              className="btn"
              disabled={isLoading}
              onClick={() => void loadMedia({ append: true })}
              type="button"
            >
              {isLoading ? "Loading..." : "Load More"}
            </button>
          </div>
        ) : null}
      </section>

      {detailItem ? (
        <GalleryMediaDetailModal
          categoryOptions={categoryOptions}
          item={detailItem}
          onClose={() => setDetailItem(null)}
          onError={(text) => reporter.fail(`edit:${storageNameForItem(detailItem)}`, text)}
          onPatch={(patch, successMessage) => patchGalleryMetadata(detailItem, patch, successMessage)}
        />
      ) : null}
    </section>
  );
}
