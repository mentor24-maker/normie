"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { AdminFilterBar } from "@/components/admin-filter-bar";
import type { AdminReporter } from "@/components/admin-message-strip";
import { useNewDraftId } from "@/components/use-new-draft-id";
import { editorRowAttributes, useKeepEditedRowInView } from "./use-keep-row-in-view";
import { Fragment, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { nextTableSort, sortTableRows, type TableSort } from "@/lib/admin-table-sort";

type LevelUpRuleSortKey = "level" | "sublevel" | "criteria" | "status" | "updated";
type FeatureSortKey = "feature" | "key" | "unlocksAt" | "status" | "updated";

const LEVEL_UP_RULE_TABLE_COLUMNS: { key: LevelUpRuleSortKey; label: string }[] = [
  { key: "level", label: "Level" },
  { key: "sublevel", label: "Sublevel" },
  { key: "criteria", label: "Criteria" },
  { key: "status", label: "Status" },
  { key: "updated", label: "Updated" }
];

const FEATURE_TABLE_COLUMNS: { key: FeatureSortKey; label: string }[] = [
  { key: "feature", label: "Feature" },
  { key: "key", label: "Key" },
  { key: "unlocksAt", label: "Unlocks At" },
  { key: "status", label: "Status" },
  { key: "updated", label: "Updated" }
];
import { readAdminJson } from "@/lib/admin-fetch";
import type {
  GameEventModule,
  GameLevel,
  GameLevelEvent,
  GameLevelUpRule,
  GameProgressiveFeature,
  GameScoringRule
} from "@/lib/game-admin";
import { formatTemplateTimestamp } from "@/components/builder/builder-utils";
import { eventTargetProgressPolls } from "@/lib/player-progression-tiers";
import {
  LEVEL_EVENT_TABLE_COLUMNS,
  applyProgressionToLevelEventDraft,
  compareLevelEvents,
  createLevelEventDraft,
  createLevelUpRuleDraft,
  createProgressiveFeatureDraft,
  formatGameLevelName,
  formatLevelEventMilestoneCompact,
  formatLevelUpCriteria,
  getEventModuleCategory,
  getLevelEventProgression,
  levelEventProgressPolls,
  levelEventToDraft,
  levelUpRuleToDraft,
  progressiveFeatureToDraft,
  type LevelEventDraft,
  type LevelEventModuleCategory,
  type LevelEventSortKey,
  type LevelUpRuleDraft,
  type ProgressiveFeatureDraft,
  type SortDirection,
  couldNotMessage
} from "./helpers";
import { AdminSortableHeading } from "./table-sort-button";
import { LevelUpRuleEditor, ProgressiveFeatureEditor } from "./level-editors";
import { LevelEventEditor } from "./level-event-editor";
import { AddIcon, CloneIcon, DeleteIcon, EditIcon, HideIcon, ViewIcon } from "@/components/admin-icons";

type LevelUpSectionProps = {
  levelUpRules: GameLevelUpRule[];
  setLevelUpRules: Dispatch<SetStateAction<GameLevelUpRule[]>>;
  levelEvents: GameLevelEvent[];
  setLevelEvents: Dispatch<SetStateAction<GameLevelEvent[]>>;
  progressiveFeatures: GameProgressiveFeature[];
  setProgressiveFeatures: Dispatch<SetStateAction<GameProgressiveFeature[]>>;
  gameLevels: GameLevel[];
  scoringRules: GameScoringRule[];
  eventModules: GameEventModule[];
  isLoading: boolean;
  isSaving: boolean;
  setIsSaving: (value: boolean) => void;
  reporter: AdminReporter;
};

export function LevelUpSection({
  levelUpRules,
  setLevelUpRules,
  levelEvents,
  setLevelEvents,
  progressiveFeatures,
  setProgressiveFeatures,
  gameLevels,
  scoringRules,
  eventModules,
  isLoading,
  isSaving,
  setIsSaving,
  reporter
}: LevelUpSectionProps) {
  const [editingLevelUpRuleId, setEditingLevelUpRuleId] = useState("");
  const [editingLevelEventId, setEditingLevelEventId] = useState("");
  useKeepEditedRowInView(editingLevelEventId);
  const [editingProgressiveFeatureId, setEditingProgressiveFeatureId] = useState("");
  const [levelUpRuleDraft, setLevelUpRuleDraft] = useState<LevelUpRuleDraft>(createLevelUpRuleDraft());
  const newLevelUpRuleId = useNewDraftId(levelUpRuleDraft.id ?? "");
  const [levelEventDraft, setLevelEventDraft] = useState<LevelEventDraft>(createLevelEventDraft());
  const newLevelEventId = useNewDraftId(levelEventDraft.id ?? "");
  const [progressiveFeatureDraft, setProgressiveFeatureDraft] = useState<ProgressiveFeatureDraft>(createProgressiveFeatureDraft());
  const newProgressiveFeatureId = useNewDraftId(progressiveFeatureDraft.id ?? "");
  const [levelEventQuery, setLevelEventQuery] = useState("");
  const [levelEventGradeFilter, setLevelEventGradeFilter] = useState("");
  const [levelEventLevelFilter, setLevelEventLevelFilter] = useState("");
  const [levelEventStatusFilter, setLevelEventStatusFilter] = useState<"" | "active" | "draft">("");
  const [levelEventModuleCategoryFilter, setLevelEventModuleCategoryFilter] = useState<LevelEventModuleCategory>("");
  const [levelUpRuleSort, setLevelUpRuleSort] = useState<TableSort<LevelUpRuleSortKey>>(null);
  const [featureSort, setFeatureSort] = useState<TableSort<FeatureSortKey>>(null);
  const [levelEventSortKey, setLevelEventSortKey] = useState<LevelEventSortKey>("updatedAt");
  const [levelEventSortDirection, setLevelEventSortDirection] = useState<SortDirection>("desc");

  function handleLevelEventSort(nextKey: LevelEventSortKey) {
    if (levelEventSortKey === nextKey) {
      setLevelEventSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setLevelEventSortKey(nextKey);
    setLevelEventSortDirection(nextKey === "updatedAt" ? "desc" : "asc");
  }

  function startNewLevelUpRule() {
    const action = "startNewLevelUpRule";
    reporter.begin(action);
    setEditingLevelUpRuleId("new");
    setLevelUpRuleDraft(createLevelUpRuleDraft(gameLevels, scoringRules));
    newLevelUpRuleId.renew();
  }

  function startNewLevelEvent() {
    const action = "startNewLevelEvent";
    reporter.begin(action);
    if (eventModules.length === 0) {
      reporter.fail(action, "No game-triggered Special Effects or Speech Bubble modules found. Save a module with Trigger set to Game first.");
      setEditingLevelEventId("");
      return;
    }

    setEditingLevelEventId("new");
    setLevelEventDraft(createLevelEventDraft(gameLevels, eventModules));
    newLevelEventId.renew();
  }

  function startNewProgressiveFeature() {
    const action = "startNewProgressiveFeature";
    reporter.begin(action);
    setEditingProgressiveFeatureId("new");
    setProgressiveFeatureDraft(createProgressiveFeatureDraft(gameLevels));
    newProgressiveFeatureId.renew();
  }

  async function saveLevelUpRule() {
    setIsSaving(true);
    const action = `saveLevelUpRule:${levelUpRuleDraft.id ?? newLevelUpRuleId.current()}`;
    reporter.begin(action);

    try {
      const response = await fetch(
        levelUpRuleDraft.id ? `/api/admin/game/level-up/${levelUpRuleDraft.id}` : "/api/admin/game/level-up",
        {
          method: levelUpRuleDraft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            levelName: levelUpRuleDraft.levelName,
            sublevelName: levelUpRuleDraft.sublevelName,
            criteria: levelUpRuleDraft.criteria ?? [],
            isActive: levelUpRuleDraft.isActive !== false
          })
        }
      );
      const data = await readAdminJson<{ levelUpRule?: GameLevelUpRule; error?: string }>(
        response,
        "Failed to save level up rule."
      );

      if (!data.levelUpRule) {
        throw new Error(data.error ?? "Failed to save level up rule.");
      }

      setLevelUpRules((current) =>
        levelUpRuleDraft.id
          ? current.map((item) => (item.id === data.levelUpRule!.id ? data.levelUpRule! : item))
          : [data.levelUpRule!, ...current]
      );
      reporter.success(action, `Saved level up rule for ${formatGameLevelName(data.levelUpRule.levelName)}: ${data.levelUpRule.sublevelName}.`);
      setEditingLevelUpRuleId("");
      setLevelUpRuleDraft(createLevelUpRuleDraft(gameLevels, scoringRules));
      newLevelUpRuleId.renew();
    } catch (saveError) {
      reporter.fail(action, couldNotMessage("save", `level up rule for ${formatGameLevelName(levelUpRuleDraft.levelName ?? "")}: ${levelUpRuleDraft.sublevelName ?? ""}`, saveError, "Failed to save level up rule."));
    } finally {
      setIsSaving(false);
    }
  }

  async function saveProgressiveFeature() {
    setIsSaving(true);
    const action = `saveProgressiveFeature:${progressiveFeatureDraft.id ?? newProgressiveFeatureId.current()}`;
    reporter.begin(action);

    try {
      const response = await fetch(
        progressiveFeatureDraft.id
          ? `/api/admin/game/progressive-features/${progressiveFeatureDraft.id}`
          : "/api/admin/game/progressive-features",
        {
          method: progressiveFeatureDraft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            featureKey: progressiveFeatureDraft.featureKey,
            name: progressiveFeatureDraft.name,
            description: progressiveFeatureDraft.description,
            unlockLevelName: progressiveFeatureDraft.unlockLevelName,
            unlockSublevelName: progressiveFeatureDraft.unlockSublevelName,
            isActive: progressiveFeatureDraft.isActive !== false,
            metadata: progressiveFeatureDraft.metadata ?? {}
          })
        }
      );
      const data = await readAdminJson<{ progressiveFeature?: GameProgressiveFeature; error?: string }>(
        response,
        "Failed to save progressive feature."
      );

      if (!data.progressiveFeature) {
        throw new Error(data.error ?? "Failed to save progressive feature.");
      }

      setProgressiveFeatures((current) =>
        progressiveFeatureDraft.id
          ? current.map((item) => (item.id === data.progressiveFeature!.id ? data.progressiveFeature! : item))
          : [data.progressiveFeature!, ...current]
      );
      reporter.success(action, `Saved progressive feature "${data.progressiveFeature.name}".`);
      setEditingProgressiveFeatureId("");
      setProgressiveFeatureDraft(createProgressiveFeatureDraft(gameLevels));
      newProgressiveFeatureId.renew();
    } catch (saveError) {
      reporter.fail(action, couldNotMessage("save", `progressive feature "${progressiveFeatureDraft.name ?? ""}"`, saveError, "Failed to save progressive feature."));
    } finally {
      setIsSaving(false);
    }
  }

  async function saveLevelEvent() {
    setIsSaving(true);
    const action = `saveLevelEvent:${levelEventDraft.id ?? newLevelEventId.current()}`;
    reporter.begin(action);

    const payload = applyProgressionToLevelEventDraft(levelEventDraft);

    try {
      const response = await fetch(
        payload.id ? `/api/admin/game/events/${payload.id}` : "/api/admin/game/events",
        {
          method: payload.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventName: payload.eventName,
            levelName: payload.levelName,
            sublevelName: payload.sublevelName,
            moduleId: payload.moduleId,
            trigger: "game",
            audience: payload.audience ?? "both",
            isActive: payload.isActive !== false,
            metadata: payload.metadata ?? { eventType: "confetti" }
          })
        }
      );
      const data = await readAdminJson<{ levelEvent?: GameLevelEvent; error?: string }>(
        response,
        "Failed to save event."
      );

      if (!data.levelEvent) {
        throw new Error(data.error ?? "Failed to save event.");
      }

      setLevelEvents((current) =>
        payload.id
          ? current.map((item) => (item.id === data.levelEvent!.id ? data.levelEvent! : item))
          : [data.levelEvent!, ...current]
      );
      reporter.success(action, `Saved event "${data.levelEvent.eventName}".`);
      setEditingLevelEventId("");
      setLevelEventDraft(createLevelEventDraft(gameLevels, eventModules));
      newLevelEventId.renew();
    } catch (saveError) {
      reporter.fail(action, couldNotMessage("save", `event "${payload.eventName ?? ""}"`, saveError, "Failed to save event."));
    } finally {
      setIsSaving(false);
    }
  }

  const { confirm, dialog } = useAdminConfirm();

  async function deleteLevelUpRule(rule: GameLevelUpRule) {
    const confirmed = await confirm({
      title: `Delete level up rule for ${formatGameLevelName(rule.levelName)}: ${rule.sublevelName}?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete Rule",
      tone: "danger"
    });
    if (!confirmed) return;
    setIsSaving(true);
    const action = `deleteLevelUpRule:${rule.id}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/game/level-up/${rule.id}`, { method: "DELETE" });
      await readAdminJson<{ error?: string }>(response, "Failed to delete level up rule.");
      setLevelUpRules((current) => current.filter((item) => item.id !== rule.id));
      reporter.success(action, `Deleted level up rule for ${formatGameLevelName(rule.levelName)}: ${rule.sublevelName}.`);
    } catch (deleteError) {
      reporter.fail(action, couldNotMessage("delete", `level up rule for ${formatGameLevelName(rule.levelName)}: ${rule.sublevelName}`, deleteError, "Failed to delete level up rule."));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteProgressiveFeature(feature: GameProgressiveFeature) {
    const confirmed = await confirm({
      title: `Delete progressive feature "${feature.name}"?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete Feature",
      tone: "danger"
    });
    if (!confirmed) return;
    setIsSaving(true);
    const action = `deleteProgressiveFeature:${feature.id}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/game/progressive-features/${feature.id}`, { method: "DELETE" });
      await readAdminJson<{ error?: string }>(response, "Failed to delete progressive feature.");
      setProgressiveFeatures((current) => current.filter((item) => item.id !== feature.id));
      reporter.success(action, `Deleted progressive feature "${feature.name}".`);
    } catch (deleteError) {
      reporter.fail(action, couldNotMessage("delete", `progressive feature "${feature.name}"`, deleteError, "Failed to delete progressive feature."));
    } finally {
      setIsSaving(false);
    }
  }

  async function cloneLevelEvent(event: GameLevelEvent) {
    setIsSaving(true);
    const action = `cloneLevelEvent:${event.id}`;
    reporter.begin(action);

    try {
      const payload = applyProgressionToLevelEventDraft({
        ...levelEventToDraft(event),
        eventName: `${event.eventName} (copy)`
      });
      const response = await fetch("/api/admin/game/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: payload.eventName,
          levelName: payload.levelName,
          sublevelName: payload.sublevelName,
          moduleId: payload.moduleId,
          trigger: "game",
          isActive: payload.isActive !== false,
          metadata: payload.metadata ?? { eventType: "confetti" }
        })
      });
      const data = await readAdminJson<{ levelEvent?: GameLevelEvent; error?: string }>(
        response,
        "Failed to clone event."
      );

      if (!data.levelEvent) {
        throw new Error(data.error ?? "Failed to clone event.");
      }

      setLevelEvents((current) => [data.levelEvent!, ...current]);
      reporter.success(action, `Cloned event "${event.eventName}".`);
      setEditingLevelEventId("");
      setLevelEventDraft(createLevelEventDraft(gameLevels, eventModules));
      newLevelEventId.renew();
    } catch (cloneError) {
      reporter.fail(action, couldNotMessage("clone", `event "${event.eventName}"`, cloneError, "Failed to clone event."));
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleLevelEventPlayerVisibility(event: GameLevelEvent) {
    const nextActive = !event.isActive;

    setIsSaving(true);
    const action = `toggleLevelEventPlayerVisibility:${event.id}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/game/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: event.eventName,
          levelName: event.levelName,
          sublevelName: event.sublevelName,
          moduleId: event.moduleId,
          trigger: event.trigger,
          isActive: nextActive,
          metadata: event.metadata ?? { eventType: "confetti" }
        })
      });
      const data = await readAdminJson<{ levelEvent?: GameLevelEvent; error?: string }>(
        response,
        "Failed to update event visibility."
      );

      if (!data.levelEvent) {
        throw new Error(data.error ?? "Failed to update event visibility.");
      }

      setLevelEvents((current) =>
        current.map((item) => (item.id === data.levelEvent!.id ? data.levelEvent! : item))
      );

      if (editingLevelEventId === event.id) {
        setLevelEventDraft(levelEventToDraft(data.levelEvent));
      }

      reporter.success(action, 
        nextActive
          ? `"${event.eventName}" is visible to players on the site and portal.`
          : `"${event.eventName}" is hidden from players (still editable here as Draft).`
      );
    } catch (toggleError) {
      reporter.fail(action, couldNotMessage("update", `the visibility of event "${event.eventName}"`, toggleError, "Failed to update event visibility."));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteLevelEvent(event: GameLevelEvent) {
    const confirmed = await confirm({
      title: `Delete event "${event.eventName}"?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete Event",
      tone: "danger"
    });
    if (!confirmed) return;
    setIsSaving(true);
    const action = `deleteLevelEvent:${event.id}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/game/events/${event.id}`, { method: "DELETE" });
      await readAdminJson<{ error?: string }>(response, "Failed to delete event.");
      setLevelEvents((current) => current.filter((item) => item.id !== event.id));
      reporter.success(action, `Deleted event "${event.eventName}".`);
    } catch (deleteError) {
      reporter.fail(action, couldNotMessage("delete", `event "${event.eventName}"`, deleteError, "Failed to delete event."));
    } finally {
      setIsSaving(false);
    }
  }

  const levelEventGradeOptions = useMemo(
    () =>
      Array.from(new Set(levelEvents.map((event) => getLevelEventProgression(event).gradeTier)))
        .filter((grade) => grade > 0)
        .sort((left, right) => left - right),
    [levelEvents]
  );

  const levelEventLevelOptions = useMemo(
    () =>
      Array.from(new Set(levelEvents.map((event) => getLevelEventProgression(event).levelTier)))
        .filter((level) => level > 0)
        .sort((left, right) => left - right),
    [levelEvents]
  );

  const sortedLevelUpRules = useMemo(
    () =>
      sortTableRows(levelUpRules, levelUpRuleSort, (rule, key) => {
        switch (key) {
          case "level":
            return formatGameLevelName(rule.levelName);
          case "sublevel":
            return rule.sublevelName;
          case "criteria":
            return formatLevelUpCriteria(rule, scoringRules);
          case "status":
            return rule.isActive ? "Active" : "Draft";
          case "updated":
            return rule.updatedAt;
        }
      }),
    [levelUpRuleSort, levelUpRules, scoringRules]
  );

  const sortedProgressiveFeatures = useMemo(
    () =>
      sortTableRows(progressiveFeatures, featureSort, (feature, key) => {
        switch (key) {
          case "feature":
            return feature.name;
          case "key":
            return feature.featureKey;
          case "unlocksAt":
            return `${formatGameLevelName(feature.unlockLevelName)}: ${feature.unlockSublevelName || "Any"}`;
          case "status":
            return feature.isActive ? "Active" : "Draft";
          case "updated":
            return feature.updatedAt;
        }
      }),
    [featureSort, progressiveFeatures]
  );

  const eventModulesById = useMemo(
    () => new Map(eventModules.map((module) => [module.id, module])),
    [eventModules]
  );

  const levelEventModuleCategoryOptions = useMemo(() => {
    const optionsByValue = new Map<LevelEventModuleCategory, string>();

    for (const eventModule of eventModules) {
      const option = getEventModuleCategory(eventModule);
      optionsByValue.set(option.value, option.label);
    }

    return Array.from(optionsByValue, ([value, label]) => ({ value, label })).sort((left, right) =>
      left.label.localeCompare(right.label)
    );
  }, [eventModules]);

  const filteredLevelEvents = useMemo(() => {
    const query = levelEventQuery.trim().toLowerCase();
    const gradeFilterValue = Number.parseInt(levelEventGradeFilter, 10);
    const levelFilterValue = Number.parseInt(levelEventLevelFilter, 10);
    const hasGradeFilter = Number.isFinite(gradeFilterValue) && gradeFilterValue > 0;
    const hasLevelFilter = Number.isFinite(levelFilterValue) && levelFilterValue > 0;

    return levelEvents.filter((event) => {
      const progression = getLevelEventProgression(event);

      if (hasGradeFilter && progression.gradeTier !== gradeFilterValue) {
        return false;
      }

      if (hasLevelFilter && progression.levelTier !== levelFilterValue) {
        return false;
      }

      if (levelEventStatusFilter === "active" && !event.isActive) {
        return false;
      }

      if (levelEventStatusFilter === "draft" && event.isActive) {
        return false;
      }

      if (levelEventModuleCategoryFilter) {
        const eventModule = eventModulesById.get(event.moduleId);

        if (getEventModuleCategory(eventModule).value !== levelEventModuleCategoryFilter) {
          return false;
        }
      }

      if (query) {
        const targetPolls = eventTargetProgressPolls(event.metadata, event.sublevelName);
        const haystack = [
          event.eventName,
          formatLevelEventMilestoneCompact(event),
          event.moduleName,
          event.isActive ? "active" : "draft",
          String(targetPolls),
          String(progression.gradeTier),
          String(progression.levelTier),
          String(progression.pollTier)
        ]
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [
    levelEventGradeFilter,
    levelEventLevelFilter,
    eventModulesById,
    levelEventModuleCategoryFilter,
    levelEventQuery,
    levelEventStatusFilter,
    levelEvents
  ]);

  const sortedLevelEvents = useMemo(
    () =>
      [...filteredLevelEvents].sort((left, right) =>
        compareLevelEvents(left, right, levelEventSortKey, levelEventSortDirection)
      ),
    [filteredLevelEvents, levelEventSortDirection, levelEventSortKey]
  );

  const hasLevelEventFilters = Boolean(
    levelEventQuery.trim() ||
    levelEventGradeFilter ||
    levelEventLevelFilter ||
    levelEventStatusFilter ||
    levelEventModuleCategoryFilter
  );


  return (
      <>
      {dialog}
      <section className="admin-section">
        <div className="admin-toolbar">
          <div>
            <div className="panel-label">Progression Logic</div>
            <h2>Level Up</h2>
          </div>
          <button className="btn" disabled={isSaving || gameLevels.length === 0 || scoringRules.length === 0} onClick={startNewLevelUpRule} type="button">
            New Level Up Rule
          </button>
        </div>
        {editingLevelUpRuleId === "new" ? (
          <LevelUpRuleEditor
            draft={levelUpRuleDraft}
            gameLevels={gameLevels}
            isSaving={isSaving}
            onCancel={() => setEditingLevelUpRuleId("")}
            onChange={setLevelUpRuleDraft}
            onSave={() => void saveLevelUpRule()}
            scoringRules={scoringRules}
          />
        ) : null}
        <div className="table-shell builder-templates-shell">
          <table className="polls-table builder-templates-table">
            <thead>
              <tr>
                {LEVEL_UP_RULE_TABLE_COLUMNS.map((column) => (
                  <AdminSortableHeading
                    activeSortKey={levelUpRuleSort?.key ?? null}
                    key={column.key}
                    label={column.label}
                    onSort={(key) => setLevelUpRuleSort((current) => nextTableSort(current, key))}
                    sortDirection={levelUpRuleSort?.direction ?? "asc"}
                    sortKey={column.key}
                  />
                ))}
                <th className="crud-actions-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedLevelUpRules.map((rule) => (
                <tr key={rule.id}>
                  <td><strong>{formatGameLevelName(rule.levelName)}</strong></td>
                  <td>{rule.sublevelName}</td>
                  <td>{formatLevelUpCriteria(rule, scoringRules)}</td>
                  <td>{rule.isActive ? "Active" : "Draft"}</td>
                  <td>{formatTemplateTimestamp(rule.updatedAt)}</td>
                  <td className="crud-actions-cell">
                    <div className="table-actions">
                      <button
                        aria-label="Edit Level Up Rule"
                        className="btn btn-icon btn-sm"
                        disabled={isSaving}
                        onClick={() => {
                          setEditingLevelUpRuleId(rule.id);
                          setLevelUpRuleDraft(levelUpRuleToDraft(rule));
                        }}
                        title="Edit"
                        type="button"
                      >
                        <EditIcon />
                      </button>
                      <button
                        aria-label="Delete Level Up Rule"
                        className="btn btn-icon btn-sm btn-danger"
                        disabled={isSaving}
                        onClick={() => void deleteLevelUpRule(rule)}
                        title="Delete"
                        type="button"
                      >
                        <DeleteIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {levelUpRules.length === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={6}>
                    {isLoading
                      ? "Loading level up rules..."
                      : "No level up rules yet: create one to define when a player graduates."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {editingLevelUpRuleId && editingLevelUpRuleId !== "new" ? (
          <LevelUpRuleEditor
            draft={levelUpRuleDraft}
            gameLevels={gameLevels}
            isSaving={isSaving}
            onCancel={() => setEditingLevelUpRuleId("")}
            onChange={setLevelUpRuleDraft}
            onSave={() => void saveLevelUpRule()}
            scoringRules={scoringRules}
          />
        ) : null}
        <button
          aria-label="Add Level Up Rule"
          className="btn btn-icon admin-game-add-after-list"
          disabled={isSaving || gameLevels.length === 0 || scoringRules.length === 0}
          onClick={startNewLevelUpRule}
          title="Add Level Up Rule"
          type="button"
        >
          <AddIcon />
        </button>
      </section>
      <section className="admin-section">
        <div className="admin-toolbar">
          <div>
            <div className="panel-label">Feature Unlocks</div>
            <h2>Progressive Features</h2>
            <p className="admin-section-intro">
              Define player features that become available after a progression milestone.
            </p>
          </div>
          <button className="btn" disabled={isSaving || gameLevels.length === 0} onClick={startNewProgressiveFeature} type="button">
            New Feature
          </button>
        </div>
        {editingProgressiveFeatureId === "new" ? (
          <ProgressiveFeatureEditor
            draft={progressiveFeatureDraft}
            gameLevels={gameLevels}
            isSaving={isSaving}
            onCancel={() => setEditingProgressiveFeatureId("")}
            onChange={setProgressiveFeatureDraft}
            onSave={() => void saveProgressiveFeature()}
          />
        ) : null}
        <div className="table-shell builder-templates-shell">
          <table className="polls-table builder-templates-table">
            <thead>
              <tr>
                {FEATURE_TABLE_COLUMNS.map((column) => (
                  <AdminSortableHeading
                    activeSortKey={featureSort?.key ?? null}
                    key={column.key}
                    label={column.label}
                    onSort={(key) => setFeatureSort((current) => nextTableSort(current, key))}
                    sortDirection={featureSort?.direction ?? "asc"}
                    sortKey={column.key}
                  />
                ))}
                <th className="crud-actions-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedProgressiveFeatures.map((feature) => (
                <tr key={feature.id}>
                  <td>
                    <strong>{feature.name}</strong>
                    {feature.description ? <div className="admin-table-subcopy">{feature.description}</div> : null}
                  </td>
                  <td><code>{feature.featureKey}</code></td>
                  <td>{formatGameLevelName(feature.unlockLevelName)}: {feature.unlockSublevelName || "Any"}</td>
                  <td>{feature.isActive ? "Active" : "Draft"}</td>
                  <td>{formatTemplateTimestamp(feature.updatedAt)}</td>
                  <td className="crud-actions-cell">
                    <div className="table-actions">
                      <button
                        aria-label="Edit Progressive Feature"
                        className="btn btn-icon btn-sm"
                        disabled={isSaving}
                        onClick={() => {
                          setEditingProgressiveFeatureId(feature.id);
                          setProgressiveFeatureDraft(progressiveFeatureToDraft(feature));
                        }}
                        title="Edit"
                        type="button"
                      >
                        <EditIcon />
                      </button>
                      <button
                        aria-label="Delete Progressive Feature"
                        className="btn btn-icon btn-sm btn-danger"
                        disabled={isSaving}
                        onClick={() => void deleteProgressiveFeature(feature)}
                        title="Delete"
                        type="button"
                      >
                        <DeleteIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {progressiveFeatures.length === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={6}>
                    {isLoading ? "Loading progressive features..." : "No progressive features yet: the ones you add will be listed here."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {editingProgressiveFeatureId && editingProgressiveFeatureId !== "new" ? (
          <ProgressiveFeatureEditor
            draft={progressiveFeatureDraft}
            gameLevels={gameLevels}
            isSaving={isSaving}
            onCancel={() => setEditingProgressiveFeatureId("")}
            onChange={setProgressiveFeatureDraft}
            onSave={() => void saveProgressiveFeature()}
          />
        ) : null}
        <button
          aria-label="Add Progressive Feature"
          className="btn btn-icon admin-game-add-after-list"
          disabled={isSaving || gameLevels.length === 0}
          onClick={startNewProgressiveFeature}
          title="Add Progressive Feature"
          type="button"
        >
          <AddIcon />
        </button>
      </section>
      <section className="admin-section">
        <div className="admin-toolbar">
          <div>
            <div className="panel-label">Completion Effects</div>
            <h2>Events</h2>
            <p className="admin-section-intro">
              Define one-time effects that fire after a specific progress poll. Use Grade, Level, and Poll to target milestones; Polls Per Level defaults to 10.
            </p>
          </div>
          <button className="btn" disabled={isSaving || eventModules.length === 0} onClick={startNewLevelEvent} type="button">
            New Event
          </button>
        </div>
        {editingLevelEventId === "new" ? (
          <LevelEventEditor
            draft={levelEventDraft}
            eventModules={eventModules}
            isSaving={isSaving}
            onCancel={() => setEditingLevelEventId("")}
            onChange={setLevelEventDraft}
            onSave={() => void saveLevelEvent()}
          />
        ) : null}
        <AdminFilterBar
          many
          activeCount={[levelEventQuery.trim(), levelEventGradeFilter, levelEventLevelFilter, levelEventStatusFilter, levelEventModuleCategoryFilter].filter(Boolean).length}
          onClear={() => {
            setLevelEventQuery("");
            setLevelEventGradeFilter("");
            setLevelEventLevelFilter("");
            setLevelEventStatusFilter("");
            setLevelEventModuleCategoryFilter("");
          }}
          search={
<label className="field alphire-filter-search">
            <span>Event</span>
            <input
              type="search"
              value={levelEventQuery}
              onChange={(event) => setLevelEventQuery(event.target.value)}
              placeholder="Filter events"
            />
          </label>
          }
        >
<label className="field">
            <span>Grade</span>
            <select
              value={levelEventGradeFilter}
              onChange={(event) => setLevelEventGradeFilter(event.target.value)}
            >
              <option value="">All Grades</option>
              {levelEventGradeOptions.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </label>
<label className="field">
            <span>Level</span>
            <select
              value={levelEventLevelFilter}
              onChange={(event) => setLevelEventLevelFilter(event.target.value)}
            >
              <option value="">All Levels</option>
              {levelEventLevelOptions.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
<label className="field">
            <span>Status</span>
            <select
              value={levelEventStatusFilter}
              onChange={(event) => setLevelEventStatusFilter(event.target.value as "" | "active" | "draft")}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
          </label>
<label className="field">
            <span>Module Category</span>
            <select
              value={levelEventModuleCategoryFilter}
              onChange={(event) => setLevelEventModuleCategoryFilter(event.target.value)}
            >
              <option value="">All Categories</option>
              {levelEventModuleCategoryOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </AdminFilterBar>
        {hasLevelEventFilters ? (
          <p className="admin-products-filter-summary">
            Showing {sortedLevelEvents.length} of {levelEvents.length} events
          </p>
        ) : null}
        <div className="table-shell builder-templates-shell">
          <table className="polls-table builder-templates-table">
            <thead>
              <tr>
                {LEVEL_EVENT_TABLE_COLUMNS.map((column) => (
                  <AdminSortableHeading key={column.key}
                      activeSortKey={levelEventSortKey}
                      label={column.label}
                      onSort={handleLevelEventSort}
                      sortDirection={levelEventSortDirection}
                      sortKey={column.key}
/>
                ))}
                <th className="crud-actions-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedLevelEvents.map((event) => (
                <Fragment key={event.id}>
                  <tr
                    className={editingLevelEventId === event.id ? "admin-game-inline-editor-source-row" : undefined}
                    {...editorRowAttributes(event.id)}
                  >
                    <td><strong>{event.eventName}</strong></td>
                    <td>
                      <strong>{formatLevelEventMilestoneCompact(event)}</strong>
                    </td>
                    <td className="admin-game-level-event-poll-cell">{levelEventProgressPolls(event)}</td>
                    <td>{event.moduleName || "No module selected"}</td>
                    <td>{event.isActive ? "Active" : "Draft"}</td>
                    <td>{formatTemplateTimestamp(event.updatedAt)}</td>
                    <td className="crud-actions-cell">
                      <div className="table-actions">
                        <button
                          aria-label={
                            event.isActive
                              ? "Hide Event from Players"
                              : "Show Event to Players"
                          }
                          className="btn btn-icon btn-sm"
                          disabled={isSaving}
                          onClick={() => void toggleLevelEventPlayerVisibility(event)}
                          title={event.isActive ? "Hide on Site" : "Show on Site"}
                          type="button"
                        >
                          {event.isActive ? <HideIcon /> : <ViewIcon />}
                        </button>
                        <button
                          aria-label="Edit Level Event"
                          className="btn btn-icon btn-sm"
                          disabled={isSaving}
                          onClick={() => {
                            setEditingLevelEventId(event.id);
                            setLevelEventDraft(levelEventToDraft(event));
                          }}
                          title="Edit"
                          type="button"
                        >
                          <EditIcon />
                        </button>
                        <button
                          aria-label="Clone Event"
                          className="btn btn-icon btn-sm"
                          disabled={isSaving}
                          onClick={() => void cloneLevelEvent(event)}
                          title="Clone"
                          type="button"
                        >
                          <CloneIcon />
                        </button>
                        <button
                          aria-label="Delete Level Event"
                          className="btn btn-icon btn-sm btn-danger"
                          disabled={isSaving}
                          onClick={() => void deleteLevelEvent(event)}
                          title="Delete"
                          type="button"
                        >
                          <DeleteIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {editingLevelEventId === event.id ? (
                    <tr className="admin-game-inline-editor-row">
                      <td colSpan={LEVEL_EVENT_TABLE_COLUMNS.length + 1}>
                        <LevelEventEditor
                          draft={levelEventDraft}
                          eventModules={eventModules}
                          isSaving={isSaving}
                          onCancel={() => setEditingLevelEventId("")}
                          onChange={setLevelEventDraft}
                          onSave={() => void saveLevelEvent()}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
              {sortedLevelEvents.length === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={LEVEL_EVENT_TABLE_COLUMNS.length + 1}>
                    {isLoading
                      ? "Loading events..."
                      : levelEvents.length === 0
                        ? eventModules.length === 0
                          ? "No game-triggered Special Effects or Speech Bubble modules found. Save a module with Trigger set to Game first."
                          : "No events yet: the ones you add will be listed here."
                        : "No events match the current filters: clear a filter to see more."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <button
          aria-label="Add Event"
          className="btn btn-icon admin-game-add-after-list"
          disabled={isSaving || gameLevels.length === 0 || eventModules.length === 0}
          onClick={startNewLevelEvent}
          title="Add Event"
          type="button"
        >
          <AddIcon />
        </button>
      </section>
      </>

  );
}
