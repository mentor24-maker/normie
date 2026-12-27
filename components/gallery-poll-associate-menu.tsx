"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAdminReporter } from "@/components/admin-message-strip";
import { readAdminJson } from "@/lib/admin-fetch";
import {
  bulkUpdateGalleryMediaMetadata,
  describeGalleryFiles,
  splitGalleryBulkFailures
} from "@/lib/gallery-media-bulk";
import { sortPollCategoryNames } from "@/lib/load-poll-category-catalog";
import { usePollCategoryCatalog } from "@/lib/use-poll-category-catalog";

type PollPickerRow = {
  id: string;
  category: string | null;
  question: string;
  image_url: string;
  order_index: number;
};

type GalleryPollAssociateMenuProps = {
  storageNames: string[];
  /** Done (in full or in part). Gets the files that were not associated, so they stay ticked. */
  onAssociated: (stillTicked: string[]) => void;
  onClose: () => void;
  /** True while a group of files is being associated, so the screen can lock its ticks. */
  onBusyChange?: (busy: boolean) => void;
  /** Polls already given to a file earlier in this selection. A retry never gives them out again. */
  linkedPollIds?: ReadonlySet<string>;
  onPollsLinked?: (pollIds: string[]) => void;
};

async function associateStorageWithPoll(storageName: string, pollId: string): Promise<PollPickerRow> {
  const response = await fetch("/api/admin/gallery/associate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pollId,
      storageName
    })
  });
  const data = await readAdminJson<{ poll?: PollPickerRow; error?: string }>(
    response,
    "Failed to associate gallery media with poll."
  );

  if (!response.ok) {
    throw new Error(data.error ?? "Failed to associate gallery media with poll.");
  }

  if (!data.poll) {
    throw new Error("Failed to associate gallery media with poll.");
  }

  return data.poll;
}

export function GalleryPollAssociateMenu({
  storageNames,
  onAssociated,
  onClose,
  onBusyChange,
  linkedPollIds,
  onPollsLinked
}: GalleryPollAssociateMenuProps) {
  const reporter = useAdminReporter("gallery");
  const listId = useId();
  const isBulk = storageNames.length > 1;
  const [questionFilter, setQuestionFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [polls, setPolls] = useState<PollPickerRow[]>([]);
  const [selectedPollId, setSelectedPollId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAssociatingAll, setIsAssociatingAll] = useState(false);
  const latestPollLoadRef = useRef(0);
  const lastQuestionRef = useRef("");
  const { catalog: pollCategoryCatalog } = usePollCategoryCatalog();
  const pickerCategories = useMemo(
    () => sortPollCategoryNames(pollCategoryCatalog.map((category) => category.name)),
    [pollCategoryCatalog]
  );

  const questionSuggestions = useMemo(() => {
    const seen = new Set<string>();

    return polls
      .map((poll) => poll.question.trim())
      .filter((question) => {
        if (!question || seen.has(question)) {
          return false;
        }

        seen.add(question);
        return true;
      })
      .slice(0, 40);
  }, [polls]);

  async function loadPolls(nextQuestion: string, nextCategory: string) {
    // An older answer arriving after a newer one must not replace it.
    const loadId = latestPollLoadRef.current + 1;
    latestPollLoadRef.current = loadId;
    setIsLoading(true);
    reporter.begin("associate:polls");

    try {
      const params = new URLSearchParams();

      if (nextQuestion.trim()) {
        params.set("question", nextQuestion.trim());
      }

      if (nextCategory.trim()) {
        params.set("category", nextCategory.trim());
      }

      const query = params.toString();
      const response = await fetch(`/api/admin/polls/picker${query ? `?${query}` : ""}`, {
        cache: "no-store"
      });
      const data = await readAdminJson<{ polls?: PollPickerRow[]; error?: string }>(
        response,
        "Failed to load polls."
      );

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load polls.");
      }

      if (loadId !== latestPollLoadRef.current) {
        return;
      }

      setPolls(data.polls ?? []);
    } catch (loadError) {
      if (loadId !== latestPollLoadRef.current) {
        return;
      }

      reporter.fail("associate:polls", loadError instanceof Error ? loadError.message : "Failed to load polls.");
      setPolls([]);
    } finally {
      if (loadId === latestPollLoadRef.current) {
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  // One effect for both filters, so a waiting question timer never runs with an out-of-date category.
  // A new category loads at once; typing in Question waits for a pause.
  useEffect(() => {
    const questionChanged = questionFilter !== lastQuestionRef.current;
    lastQuestionRef.current = questionFilter;
    if (!questionChanged) {
      void loadPolls(questionFilter, categoryFilter);
      return;
    }

    const handle = window.setTimeout(() => {
      void loadPolls(questionFilter, categoryFilter);
    }, 320);

    return () => window.clearTimeout(handle);
  }, [questionFilter, categoryFilter]);

  // Drop a selection that fell out of the filtered poll list
  // (adjust-during-render).
  if (selectedPollId && !polls.some((poll) => poll.id === selectedPollId)) {
    setSelectedPollId(null);
  }

  const selectedPoll = useMemo(
    () => polls.find((poll) => poll.id === selectedPollId) ?? null,
    [polls, selectedPollId]
  );

  async function saveAssociation() {
    const storageName = storageNames[0];

    if (!storageName || !selectedPoll || isBulk) {
      return;
    }

    const action = `associate:${storageName}`;

    setIsSaving(true);
    onBusyChange?.(true);
    reporter.begin(action);

    try {
      await associateStorageWithPoll(storageName, selectedPoll.id);
      onPollsLinked?.([selectedPoll.id]);
      reporter.success(action, `Associated ${storageName} with “${selectedPoll.question}”.`);
      // The screen that opened this popup closes it; closing here too would toggle a bar's popup open again.
      onAssociated([]);
    } catch (associateError) {
      reporter.fail(
        action,
        `Could not associate ${storageName}: ${
          associateError instanceof Error ? associateError.message : "Failed to associate gallery media with poll."
        }`
      );
    } finally {
      setIsSaving(false);
      onBusyChange?.(false);
    }
  }

  async function associateAllWithCategory() {
    const category = categoryFilter.trim();

    reporter.begin("associate");

    if (!category) {
      reporter.fail("associate", "Choose a category before associating all selected files.");
      return;
    }

    // Polls a file got in an earlier try are not given to another file now.
    const freePolls = polls.filter((poll) => !linkedPollIds?.has(poll.id));

    if (freePolls.length === 0) {
      reporter.fail(
        "associate",
        polls.length === 0 ? `No polls found in ${category}.` : `No polls left in ${category}: each already went to a file.`
      );
      return;
    }

    // Trying again clears what each chosen file said the last time.
    for (const storageName of storageNames) {
      reporter.begin(`associate:${storageName}`);
    }

    setIsAssociatingAll(true);
    onBusyChange?.(true);

    try {
      const pairCount = Math.min(storageNames.length, freePolls.length);
      const associated: string[] = [];
      const stillTicked: string[] = [];

      for (let index = 0; index < pairCount; index += 1) {
        const storageName = storageNames[index];

        try {
          await associateStorageWithPoll(storageName, freePolls[index].id);
          associated.push(storageName);
          onPollsLinked?.([freePolls[index].id]);
        } catch (error) {
          stillTicked.push(storageName);
          reporter.fail(
            `associate:${storageName}`,
            `Could not associate ${storageName}: ${error instanceof Error ? error.message : "Association failed."}`
          );
        }
      }

      // Files with no poll left to take them are named, and stay ticked.
      for (const storageName of storageNames.slice(pairCount)) {
        stillTicked.push(storageName);
        reporter.fail(
          `associate:${storageName}`,
          `Could not associate ${storageName}: there is no poll left in ${category} for it.`
        );
      }

      if (associated.length > 0) {
        // A category that could not be set is filed under the file it is about, like every other error here.
        try {
          const { failures } = await bulkUpdateGalleryMediaMetadata(associated, { media_category: category });

          for (const refusal of splitGalleryBulkFailures(associated, failures)) {
            const targets = refusal.storageName ? [refusal.storageName] : associated;

            for (const target of targets) {
              reporter.fail(
                `associate:${target}`,
                `Associated ${target}, but could not set its category to ${category}: ${refusal.message}`
              );
            }
          }
        } catch (categoryError) {
          const text = categoryError instanceof Error ? categoryError.message : "Failed to update gallery media.";

          for (const target of associated) {
            reporter.fail(
              `associate:${target}`,
              `Associated ${target}, but could not set its category to ${category}: ${text}`
            );
          }
        }

        const extraPolls = freePolls.length - pairCount;
        reporter.success(
          "associate",
          `Associated ${describeGalleryFiles(associated)} with ${category} polls${
            extraPolls > 0 ? `; ${extraPolls} poll${extraPolls === 1 ? "" : "s"} had no file assigned` : ""
          }.`
        );
        onAssociated(stillTicked);
      }
    } finally {
      setIsAssociatingAll(false);
      onBusyChange?.(false);
    }
  }

  const saveDisabled = !selectedPoll || isLoading || isSaving || isAssociatingAll;
  const bulkAssociateDisabled =
    !categoryFilter.trim() || polls.length === 0 || isLoading || isSaving || isAssociatingAll;

  return (
    <div className="admin-gallery-associate-menu admin-gallery-popup-panel" role="dialog" aria-label="Associate with poll">
      <div className="admin-gallery-associate-filters">
        <label className="admin-gallery-associate-field">
          <span className="admin-gallery-associate-label">Question</span>
          <input
            aria-label="Search poll question"
            list={listId}
            onChange={(event) => setQuestionFilter(event.target.value)}
            placeholder="Search questions"
            type="search"
            value={questionFilter}
          />
          <datalist id={listId}>
            {questionSuggestions.map((question) => (
              <option key={question} value={question} />
            ))}
          </datalist>
        </label>
        <label className="admin-gallery-associate-field">
          <span className="admin-gallery-associate-label">Category</span>
          <select
            aria-label="Filter polls by category"
            onChange={(event) => setCategoryFilter(event.target.value)}
            value={categoryFilter}
          >
            <option value="">All categories</option>
            {pickerCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isBulk ? (
        <p className="admin-gallery-associate-bulk-hint">
          Choose a category, then associate {storageNames.length} selected file
          {storageNames.length === 1 ? "" : "s"} with polls in that category (in list order).
        </p>
      ) : (
        <p className="admin-gallery-associate-hint">Select a poll, then click Save Association.</p>
      )}

      <div
        className="admin-gallery-associate-list"
        role="listbox"
        aria-label="Polls"
        aria-activedescendant={selectedPollId ? `associate-poll-${selectedPollId}` : undefined}
      >
        {isLoading && polls.length === 0 ? (
          <p className="admin-gallery-associate-empty">Loading polls...</p>
        ) : null}
        {!isLoading && polls.length === 0 ? (
          <p className="admin-gallery-associate-empty">No polls match these filters.</p>
        ) : null}
        {polls.map((poll) => {
          const isSelected = selectedPollId === poll.id;

          return (
            <button
              aria-selected={isSelected}
              className={
                isSelected
                  ? "admin-gallery-associate-option is-selected"
                  : "admin-gallery-associate-option"
              }
              disabled={isSaving || isAssociatingAll || isBulk}
              id={`associate-poll-${poll.id}`}
              key={poll.id}
              onClick={() => setSelectedPollId(poll.id)}
              role="option"
              title={isBulk ? "Use Associate All for multiple files" : undefined}
              type="button"
            >
              <span className="admin-gallery-associate-option-question">{poll.question}</span>
              <span className="admin-gallery-associate-option-meta">
                {poll.category ?? "Uncategorized"} · #{poll.order_index}
              </span>
            </button>
          );
        })}
      </div>

      <div className="admin-gallery-associate-footer">
        {isBulk ? (
          <button
            className="submit-button admin-blog-add-button btn btn-save"
            disabled={bulkAssociateDisabled}
            onClick={() => void associateAllWithCategory()}
            type="button"
          >
            {isAssociatingAll ? "Associating..." : `Associate All (${storageNames.length})`}
          </button>
        ) : (
          <div className="admin-gallery-associate-footer-actions">
            <button className="secondary-button btn" disabled={isSaving} onClick={onClose} type="button">
              Cancel
            </button>
            <button
              aria-label="Save gallery association to selected poll"
              className="submit-button admin-blog-add-button btn btn-save"
              disabled={saveDisabled}
              onClick={() => void saveAssociation()}
              type="button"
            >
              {isSaving ? "Saving..." : "Save Association"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
