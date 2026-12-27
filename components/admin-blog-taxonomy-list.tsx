"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { useState } from "react";
import { parseAdminJsonResponse, readAdminJson } from "@/lib/admin-fetch";
import { normalizeBlogSlugInput, slugifyBlogText } from "@/lib/blog";

export type AdminBlogTaxonomyItem = {
  id: string;
  name: string;
  slug: string;
};

type AdminBlogTaxonomyResource = "topics" | "categories" | "tags";

type AdminBlogTaxonomyListProps = {
  items: AdminBlogTaxonomyItem[];
  resource: AdminBlogTaxonomyResource;
  label: string;
  columns?: number;
  disabled?: boolean;
  /** The lists could not be loaded: say so, never "none yet". */
  loadFailed?: boolean;
  onChanged: () => void | Promise<void>;
  /** `action` says which item and which action the words are about, such as "edit:<id>". */
  onError: (message: string, action: string) => void;
  onMessage: (message: string, action: string) => void;
};

function partitionRoundRobin<T>(list: T[], columnCount: number): T[][] {
  const columns = Array.from({ length: columnCount }, () => [] as T[]);

  for (let index = 0; index < list.length; index++) {
    columns[index % columnCount].push(list[index]);
  }

  return columns;
}

function pluralOf(label: string): string {
  return label.endsWith("y") ? `${label.slice(0, -1)}ies` : `${label}s`;
}

function apiPath(resource: AdminBlogTaxonomyResource, id: string) {
  return `/api/admin/blog/${resource}/${id}`;
}

export function AdminBlogTaxonomyList({
  items,
  resource,
  label,
  columns = 1,
  disabled = false,
  loadFailed = false,
  onChanged,
  onError,
  onMessage
}: AdminBlogTaxonomyListProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ name: "", slug: "" });
  const [isBusy, setIsBusy] = useState(false);

  const plural = pluralOf(label);
  // A topic deleted behind the page's back (a lost reply) leaves the list; it is no longer counted or sent.
  const presentSelectedIds = [...selectedIds].filter((id) => items.some((item) => item.id === id));
  const selectedCount = presentSelectedIds.length;
  const columnGroups = columns > 1 ? partitionRoundRobin(items, columns) : [items];

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);

      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  }

  function startEdit(item: AdminBlogTaxonomyItem) {
    if (disabled || isBusy) {
      return;
    }

    setEditingId(item.id);
    setEditDraft({ name: item.name, slug: item.slug });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft({ name: "", slug: "" });
  }

  async function saveEdit() {
    if (!editingId) {
      return;
    }

    setIsBusy(true);
    const editAction = `edit:${editingId}`;
    onError("", editAction);

    try {
      const response = await fetch(apiPath(resource, editingId), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editDraft.name,
          slug: slugifyBlogText(editDraft.slug || editDraft.name)
        })
      });
      await readAdminJson<{ error?: string }>(response, `Failed to update ${label}.`);

      const updatedName = editDraft.name.trim();
      cancelEdit();
      onMessage(`${label.charAt(0).toUpperCase()}${label.slice(1)} "${updatedName}" updated.`, editAction);
      await onChanged();
    } catch (saveError) {
      onError(`Could not update ${label} "${editDraft.name.trim()}": ${saveError instanceof Error ? saveError.message : `Failed to update ${label}.`}`, editAction);
    } finally {
      setIsBusy(false);
    }
  }

  const { confirm, dialog } = useAdminConfirm();

  async function bulkDelete() {
    if (selectedCount === 0) {
      return;
    }

    const noun = selectedCount === 1 ? label : `${plural}`;
    const names = presentSelectedIds
      .map((id) => items.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    const confirmed = await confirm({
      title: `Delete ${selectedCount} selected ${noun}?`,
      message: names.length > 0 ? `${names.join(", ")}. This cannot be undone.` : "This cannot be undone.",
      confirmLabel: `Delete ${(selectedCount === 1 ? label : plural).replace(/^./, (first) => first.toUpperCase())}`,
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    setIsBusy(true);
    const ids = [...presentSelectedIds];
    const doneAction = `deleted:${[...ids].sort().join(",")}`;
    const deletedNames = ids
      .map((id) => items.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    // Each refused item keeps its own error, so trying one of them again clears only its own.
    for (const id of ids) {
      onError("", `delete:${id}`);
    }
    onError("", doneAction);
    let refused = false;

    try {
      const results = await Promise.all(
        ids.map(async (id) => {
          let response: Response;

          try {
            response = await fetch(apiPath(resource, id), { method: "DELETE" });
          } catch (networkError) {
            // A dropped connection fails only this item; the others are still counted.
            return {
              id,
              ok: false,
              error: networkError instanceof Error ? networkError.message : `Failed to delete ${label}.`
            };
          }

          try {
            const payload = await parseAdminJsonResponse<{ error?: string }>(
              response,
              `Failed to delete ${label}.`
            );
            return { id, ok: response.ok, error: payload.error };
          } catch (deleteError) {
            return {
              id,
              ok: false,
              error: deleteError instanceof Error ? deleteError.message : `Failed to delete ${label}.`
            };
          }
        })
      );

      const failures = results.filter((result) => !result.ok);

      if (failures.length > 0) {
        refused = true;
        setSelectedIds(new Set(failures.map((failure) => failure.id)));
        for (const failure of failures) {
          const name = items.find((item) => item.id === failure.id)?.name;
          onError(
            `Could not delete ${name ? `${label} "${name}"` : `a ${label}`}: ${failure.error ?? `Failed to delete ${label}.`}`,
            `delete:${failure.id}`
          );
        }
        // What did get deleted is gone from the list now, so the list is read again.
        await onChanged();
        return;
      }

      setSelectedIds(new Set());

      if (editingId && ids.includes(editingId)) {
        cancelEdit();
      }

      const capitalLabel = `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
      onMessage(
        results.length === 1
          ? deletedNames[0]
            ? `${capitalLabel} "${deletedNames[0]}" deleted.`
            : `${capitalLabel} deleted.`
          : deletedNames.length === results.length
            ? `${results.length} ${plural} deleted: ${deletedNames.map((name) => `"${name}"`).join(", ")}.`
            : `${results.length} ${plural} deleted.`,
        doneAction
      );
      await onChanged();
    } catch (deleteError) {
      if (!refused) {
        for (const id of ids) {
          const name = items.find((item) => item.id === id)?.name;
          onError(
            `Could not delete ${name ? `${label} "${name}"` : `a ${label}`}: ${deleteError instanceof Error ? deleteError.message : `Failed to delete ${plural}.`}`,
            `delete:${id}`
          );
        }
        await onChanged();
      }
    } finally {
      setIsBusy(false);
    }
  }

  function renderRow(item: AdminBlogTaxonomyItem) {
    const isEditing = editingId === item.id;
    const isSelected = selectedIds.has(item.id);

    return (
      <li className={`admin-blog-taxonomy-row${isEditing ? " is-editing" : ""}`} key={item.id}>
        <label className="admin-blog-taxonomy-check">
          <input
            checked={isSelected}
            disabled={disabled || isBusy || isEditing}
            onChange={(event) => toggleSelected(item.id, event.target.checked)}
            type="checkbox"
          />
        </label>

        {isEditing ? (
          <div className="admin-blog-taxonomy-inline">
            <label className="field admin-blog-taxonomy-inline-field">
              <span>Name</span>
              <input
                value={editDraft.name}
                onChange={(event) =>
                  setEditDraft({
                    name: event.target.value,
                    slug: slugifyBlogText(event.target.value)
                  })
                }
              />
            </label>
            <label className="field admin-blog-taxonomy-inline-field">
              <span>Slug</span>
              <input
                value={editDraft.slug}
                onChange={(event) =>
                  setEditDraft({ ...editDraft, slug: normalizeBlogSlugInput(event.target.value) })
                }
              />
            </label>
            <div className="admin-blog-taxonomy-inline-actions">
              <button
                className="btn btn-save"
                disabled={isBusy || !editDraft.name.trim()}
                onClick={() => void saveEdit()}
                type="button"
              >
                Save
              </button>
              <button className="btn" disabled={isBusy} onClick={cancelEdit} type="button">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            className="admin-blog-taxonomy-display"
            disabled={disabled || isBusy}
            onClick={() => startEdit(item)}
            type="button"
          >
            <strong>{item.name}</strong> <span className="gallery-meta">/{item.slug}</span>
          </button>
        )}
      </li>
    );
  }

  if (items.length === 0 && loadFailed) {
    return <p className="admin-blog-taxonomy-empty">The {plural} could not be loaded, so they are not shown: see the note above.</p>;
  }

  if (items.length === 0) {
    return <p className="admin-blog-taxonomy-empty">No {plural} yet: the {plural} you add will be listed here.</p>;
  }

  return (
    <div className="admin-blog-taxonomy-manage">
      {dialog}
      {columns > 1 ? (
        <div className="admin-blog-taxonomy-columns">
          {columnGroups.map((columnItems, columnIndex) => (
            <ul className="admin-blog-taxonomy-list" key={columnIndex}>
              {columnItems.map((item) => renderRow(item))}
            </ul>
          ))}
        </div>
      ) : (
        <ul className="admin-blog-taxonomy-list">{items.map((item) => renderRow(item))}</ul>
      )}

      <div className="admin-blog-taxonomy-toolbar">
        <button
          className="btn btn-danger"
          disabled={disabled || isBusy || selectedCount === 0}
          onClick={() => void bulkDelete()}
          type="button"
        >
          {selectedCount > 0 ? `Delete Selected (${selectedCount})` : "Delete Selected"}
        </button>
      </div>
    </div>
  );
}
