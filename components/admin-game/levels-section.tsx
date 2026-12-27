"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { AdminFilterBar } from "@/components/admin-filter-bar";
import type { AdminReporter } from "@/components/admin-message-strip";
import { useNewDraftId } from "@/components/use-new-draft-id";
import { useMemo, useState, type DragEvent, type Dispatch, type SetStateAction } from "react";
import { readAdminJson } from "@/lib/admin-fetch";
import { GAME_LEVEL_NAMES } from "@/lib/game-admin";
import type { GameLevel, GameLevelName } from "@/lib/game-admin";
import {
  GAME_LEVEL_TABLE_COLUMNS,
  compareGameLevels,
  createGameLevelDraft,
  formatGameLevelName,
  formatSublevels,
  gameLevelToDraft,
  reorderItems,
  type GameLevelDraft,
  type GameLevelSortKey,
  type SortDirection,
  couldNotMessage
} from "./helpers";
import { AdminSortableHeading } from "./table-sort-button";
import { GameLevelEditor } from "./level-editors";
import { AddIcon, DeleteIcon, EditIcon, MoveDownIcon, MoveUpIcon } from "@/components/admin-icons";

type LevelsSectionProps = {
  gameLevels: GameLevel[];
  setGameLevels: Dispatch<SetStateAction<GameLevel[]>>;
  isLoading: boolean;
  isSaving: boolean;
  setIsSaving: (value: boolean) => void;
  reporter: AdminReporter;
};

export function LevelsSection({
  gameLevels,
  setGameLevels,
  isLoading,
  isSaving,
  setIsSaving,
  reporter
}: LevelsSectionProps) {
  const [editingGameLevelId, setEditingGameLevelId] = useState("");
  const [gameLevelDraft, setGameLevelDraft] = useState<GameLevelDraft>(createGameLevelDraft());
  const newGameLevelId = useNewDraftId(gameLevelDraft.id ?? "");
  const [gameLevelSortKey, setGameLevelSortKey] = useState<GameLevelSortKey>("levelOrder");
  const [gameLevelSortDirection, setGameLevelSortDirection] = useState<SortDirection>("asc");
  const [gameLevelNameFilter, setGameLevelNameFilter] = useState<"" | GameLevelName>("");
  const [gameLevelOrderFilter, setGameLevelOrderFilter] = useState("");
  const [gameLevelQuery, setGameLevelQuery] = useState("");
  const [draggedGameLevelId, setDraggedGameLevelId] = useState<string | null>(null);

  const filteredGameLevels = useMemo(() => {
    const orderValue = Number.parseInt(gameLevelOrderFilter, 10);
    const hasOrderFilter = Number.isFinite(orderValue);
    const query = gameLevelQuery.trim().toLowerCase();

    return gameLevels.filter((gameLevel) => {
      if (gameLevelNameFilter && gameLevel.levelName !== gameLevelNameFilter) {
        return false;
      }

      if (hasOrderFilter && gameLevel.levelOrder !== orderValue) {
        return false;
      }

      if (query) {
        const haystack = [gameLevel.levelName, formatSublevels(gameLevel.sublevels)]
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [gameLevelNameFilter, gameLevelOrderFilter, gameLevelQuery, gameLevels]);

  const sortedGameLevels = useMemo(
    () => [...filteredGameLevels].sort((left, right) => compareGameLevels(left, right, gameLevelSortKey, gameLevelSortDirection)),
    [filteredGameLevels, gameLevelSortDirection, gameLevelSortKey]
  );

  const hasGameLevelFilters = Boolean(gameLevelNameFilter || gameLevelOrderFilter.trim() || gameLevelQuery.trim());

  function handleGameLevelSort(nextKey: GameLevelSortKey) {
    if (gameLevelSortKey === nextKey) {
      setGameLevelSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setGameLevelSortKey(nextKey);
    setGameLevelSortDirection("asc");
  }

  function startNewGameLevel() {
    const action = "startNewGameLevel";
    reporter.begin(action);
    setEditingGameLevelId("new");
    setGameLevelDraft(createGameLevelDraft());
    newGameLevelId.renew();
  }

  async function saveGameLevel() {
    setIsSaving(true);
    const action = `saveGameLevel:${gameLevelDraft.id ?? newGameLevelId.current()}`;
    reporter.begin(action);

    try {
      const response = await fetch(
        gameLevelDraft.id ? `/api/admin/game/levels/${gameLevelDraft.id}` : "/api/admin/game/levels",
        {
          method: gameLevelDraft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            levelName: gameLevelDraft.levelName,
            levelOrder: gameLevelDraft.levelOrder,
            sublevels: gameLevelDraft.sublevels ?? []
          })
        }
      );
      const data = await readAdminJson<{ gameLevel?: GameLevel; error?: string }>(
        response,
        "Failed to save progression track."
      );

      if (!data.gameLevel) {
        throw new Error(data.error ?? "Failed to save progression track.");
      }

      setGameLevels((current) =>
        gameLevelDraft.id
          ? current.map((item) => (item.id === data.gameLevel!.id ? data.gameLevel! : item))
          : [...current, data.gameLevel!]
      );
      reporter.success(action, `Saved ${formatGameLevelName(data.gameLevel.levelName)}.`);
      setEditingGameLevelId("");
      setGameLevelDraft(createGameLevelDraft());
      newGameLevelId.renew();
    } catch (saveError) {
      reporter.fail(action, couldNotMessage("save", `${formatGameLevelName(gameLevelDraft.levelName ?? "")}`, saveError, "Failed to save progression track."));
    } finally {
      setIsSaving(false);
    }
  }

  const { confirm, dialog } = useAdminConfirm();

  async function deleteGameLevel(gameLevel: GameLevel) {
    const confirmed = await confirm({
      title: `Delete ${formatGameLevelName(gameLevel.levelName)} order ${gameLevel.levelOrder}?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete Level",
      tone: "danger"
    });
    if (!confirmed) return;
    setIsSaving(true);
    const action = `deleteGameLevel:${gameLevel.id}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/game/levels/${gameLevel.id}`, { method: "DELETE" });
      await readAdminJson<{ error?: string }>(response, "Failed to delete progression track.");
      setGameLevels((current) => current.filter((item) => item.id !== gameLevel.id));
      reporter.success(action, `Deleted ${formatGameLevelName(gameLevel.levelName)}.`);
    } catch (deleteError) {
      reporter.fail(action, couldNotMessage("delete", `${formatGameLevelName(gameLevel.levelName)}`, deleteError, "Failed to delete progression track."));
    } finally {
      setIsSaving(false);
    }
  }

  async function persistGameLevelOrder(nextLevels: GameLevel[]) {
    setIsSaving(true);
    const action = "persistGameLevelOrder";
    reporter.begin(action);

    try {
      const orderedLevels = nextLevels
        .slice()
        .sort((left, right) => left.levelOrder - right.levelOrder)
        .map((gameLevel, index) => ({ ...gameLevel, levelOrder: index + 1 }));
      const response = await fetch("/api/admin/game/levels/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          levels: orderedLevels.map((gameLevel) => ({
            id: gameLevel.id,
            levelOrder: gameLevel.levelOrder
          }))
        })
      });
      const data = await readAdminJson<{ gameLevels?: GameLevel[]; error?: string }>(
        response,
        "Failed to reorder progression tracks."
      );

      setGameLevels(data.gameLevels ?? orderedLevels);
      setGameLevelSortKey("levelOrder");
      setGameLevelSortDirection("asc");
      reporter.success(action, "Updated progression track order.");
    } catch (reorderError) {
      reporter.fail(action, reorderError instanceof Error ? reorderError.message : "Failed to reorder progression tracks.");
    } finally {
      setIsSaving(false);
    }
  }

  function moveGameLevel(gameLevelId: string, direction: -1 | 1) {
    const orderedLevels = gameLevels.slice().sort((left, right) => left.levelOrder - right.levelOrder);
    const sourceIndex = orderedLevels.findIndex((gameLevel) => gameLevel.id === gameLevelId);
    const targetIndex = sourceIndex + direction;

    if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= orderedLevels.length) {
      return;
    }

    void persistGameLevelOrder(reorderItems(orderedLevels, sourceIndex, targetIndex));
  }

  function handleGameLevelDragStart(event: DragEvent<HTMLTableRowElement>, gameLevelId: string) {
    event.dataTransfer.setData("application/normie-game-level-id", gameLevelId);
    event.dataTransfer.effectAllowed = "move";
    setDraggedGameLevelId(gameLevelId);
  }

  function handleGameLevelDragOver(event: DragEvent<HTMLTableRowElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleGameLevelDrop(event: DragEvent<HTMLTableRowElement>, targetGameLevelId: string) {
    event.preventDefault();
    const sourceGameLevelId = event.dataTransfer.getData("application/normie-game-level-id") || draggedGameLevelId;
    setDraggedGameLevelId(null);

    if (!sourceGameLevelId || sourceGameLevelId === targetGameLevelId) {
      return;
    }

    const orderedLevels = gameLevels.slice().sort((left, right) => left.levelOrder - right.levelOrder);
    const sourceIndex = orderedLevels.findIndex((gameLevel) => gameLevel.id === sourceGameLevelId);
    const targetIndex = orderedLevels.findIndex((gameLevel) => gameLevel.id === targetGameLevelId);

    if (sourceIndex < 0 || targetIndex < 0) {
      return;
    }

    void persistGameLevelOrder(reorderItems(orderedLevels, sourceIndex, targetIndex));
  }

  return (
    <section className="admin-section">
      {dialog}
      <div className="admin-toolbar">
        <div>
          <div className="panel-label">Progression</div>
          <h2>Progression Tracks</h2>
        </div>
        <button className="btn btn-primary" disabled={isSaving} onClick={startNewGameLevel} type="button">
          New Progression Track
        </button>
      </div>
      {editingGameLevelId === "new" ? (
        <GameLevelEditor
          draft={gameLevelDraft}
          isSaving={isSaving}
          onCancel={() => setEditingGameLevelId("")}
          onChange={setGameLevelDraft}
          onSave={() => void saveGameLevel()}
        />
      ) : null}
      <AdminFilterBar
        activeCount={[gameLevelNameFilter, gameLevelOrderFilter.trim(), gameLevelQuery.trim()].filter(Boolean).length}
        onClear={() => {
          setGameLevelNameFilter("");
          setGameLevelOrderFilter("");
          setGameLevelQuery("");
        }}
        search={
<label className="field alphire-filter-search">
          <span>Sublevels</span>
          <input
            type="search"
            value={gameLevelQuery}
            onChange={(event) => setGameLevelQuery(event.target.value)}
            placeholder="Filter sublevels"
          />
        </label>
        }
      >
<label className="field">
          <span>Progression Track</span>
          <select
            value={gameLevelNameFilter}
            onChange={(event) => setGameLevelNameFilter(event.target.value as "" | GameLevelName)}
          >
            <option value="">All names</option>
            {GAME_LEVEL_NAMES.map((levelName) => (
              <option key={levelName} value={levelName}>{formatGameLevelName(levelName)}</option>
            ))}
          </select>
        </label>
<label className="field">
          <span>Track Order</span>
          <select
            value={gameLevelOrderFilter}
            onChange={(event) => setGameLevelOrderFilter(event.target.value)}
          >
            <option value="">All orders</option>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((levelOrder) => (
              <option key={levelOrder} value={levelOrder}>{levelOrder}</option>
            ))}
          </select>
        </label>
      </AdminFilterBar>
      {hasGameLevelFilters ? (
        <p className="admin-products-filter-summary">
          Showing {sortedGameLevels.length} of {gameLevels.length} progression tracks
        </p>
      ) : null}
      <div className="table-shell builder-templates-shell">
        <table className="polls-table builder-templates-table">
          <thead>
            <tr>
              {GAME_LEVEL_TABLE_COLUMNS.map((column) => (
                <AdminSortableHeading key={column.key}
                    activeSortKey={gameLevelSortKey}
                    label={column.label}
                    onSort={handleGameLevelSort}
                    sortDirection={gameLevelSortDirection}
                    sortKey={column.key}
/>
              ))}
              <th className="crud-actions-cell">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedGameLevels.map((gameLevel) => {
              const orderedIndex = gameLevels
                .slice()
                .sort((left, right) => left.levelOrder - right.levelOrder)
                .findIndex((item) => item.id === gameLevel.id);

              return (
              <tr
                className={draggedGameLevelId === gameLevel.id ? "admin-game-draggable-row is-dragging" : "admin-game-draggable-row"}
                draggable
                key={gameLevel.id}
                onDragEnd={() => setDraggedGameLevelId(null)}
                onDragOver={handleGameLevelDragOver}
                onDragStart={(event) => handleGameLevelDragStart(event, gameLevel.id)}
                onDrop={(event) => handleGameLevelDrop(event, gameLevel.id)}
              >
                <td>
                  <div className="admin-game-level-name-cell">
                    <span className="admin-game-drag-handle" title="Drag to reorder">⋮⋮</span>
                    <strong>{formatGameLevelName(gameLevel.levelName)}</strong>
                  </div>
                </td>
                <td>
                  <div className="admin-game-order-cell">
                    <span>{gameLevel.levelOrder}</span>
                    <button
                      aria-label="Move progression track up"
                      className="btn btn-icon btn-sm"
                      disabled={isSaving || orderedIndex <= 0}
                      onClick={() => moveGameLevel(gameLevel.id, -1)}
                      title="Move up"
                      type="button"
                    >
                      <MoveUpIcon />
                    </button>
                    <button
                      aria-label="Move progression track down"
                      className="btn btn-icon btn-sm"
                      disabled={isSaving || orderedIndex === gameLevels.length - 1}
                      onClick={() => moveGameLevel(gameLevel.id, 1)}
                      title="Move down"
                      type="button"
                    >
                      <MoveDownIcon />
                    </button>
                  </div>
                </td>
                <td>
                  {gameLevel.sublevels.length
                    ? formatSublevels(gameLevel.sublevels)
                    : <span className="admin-table-empty">None</span>}
                </td>
                <td className="crud-actions-cell">
                  <div className="table-actions">
                    <button
                      aria-label="Edit progression track"
                      className="btn btn-icon btn-sm"
                      disabled={isSaving}
                      onClick={() => {
                        setEditingGameLevelId(gameLevel.id);
                        setGameLevelDraft(gameLevelToDraft(gameLevel));
                      }}
                      title="Edit"
                      type="button"
                    >
                      <EditIcon />
                    </button>
                    <button
                      aria-label="Delete progression track"
                      className="btn btn-icon btn-sm btn-danger"
                      disabled={isSaving}
                      onClick={() => void deleteGameLevel(gameLevel)}
                      title="Delete"
                      type="button"
                    >
                      <DeleteIcon />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
            {sortedGameLevels.length === 0 ? (
              <tr>
                <td className="empty-cell" colSpan={4}>
                  {isLoading
                    ? "Loading progression tracks..."
                    : gameLevels.length === 0
                      ? "No progression tracks yet: the ones you add will be listed here."
                      : "No progression tracks match the current filters: clear a filter to see more."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {editingGameLevelId && editingGameLevelId !== "new" ? (
        <GameLevelEditor
          draft={gameLevelDraft}
          isSaving={isSaving}
          onCancel={() => setEditingGameLevelId("")}
          onChange={setGameLevelDraft}
          onSave={() => void saveGameLevel()}
        />
      ) : null}
      <button
        aria-label="Add progression track"
        className="btn btn-icon admin-game-add-after-list"
        disabled={isSaving}
        onClick={startNewGameLevel}
        title="Add progression track"
        type="button"
      >
        <AddIcon />
      </button>
    </section>
  );
}
