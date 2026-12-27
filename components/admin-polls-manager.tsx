"use client";

import { AdminFilterBar } from "@/components/admin-filter-bar";
import { AdminSortableHeading } from "@/components/admin-game/table-sort-button";
import { nextTableSort, sortableText, sortTableRows, type TableSort } from "@/lib/admin-table-sort";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  summarizeDeepDiveBlogPost,
  summarizeYoutube,
  type AdminBlogPostOption
} from "@/components/admin-poll-deep-dive-editor";
import { buildPublicPollViewPath, pollCategoriesEqual } from "@/lib/poll-categories";
import { sortPollCategoryNames } from "@/lib/load-poll-category-catalog";
import { usePollCategoryCatalog } from "@/lib/use-poll-category-catalog";
import { AdminPollResponsePurgePanel } from "@/components/admin-poll-response-purge-panel";
import { AdminPollUploadPod } from "@/components/admin-poll-upload-pod";
import { CsvImportForm } from "@/components/csv-import-form";
import { PersonalityCsvImportForm } from "@/components/personality-csv-import-form";
import {
  PERSONALITY_TYPE_A_COLUMNS,
  PERSONALITY_TYPE_B_COLUMNS,
  PERSONALITY_TYPE_C_COLUMNS
} from "@/lib/personality-poll-import";
import { POLL_COLLECTIONS, type PollCollection } from "@/lib/poll-collections";
import { POLL_TABLE_THUMB_WIDTH, resolvePollTableThumbnailSrc } from "@/lib/poll-table-thumbnail";
import { pollStatusLabel } from "@/lib/poll-visibility";
import { DeleteIcon, EditIcon, OpenIcon } from "@/components/admin-icons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminInlineNote, AdminResult, useAdminReporter } from "@/components/admin-message-strip";

const STANDARD_UPLOAD_COLUMNS = ["Category", "Question", "Option_A", "Option_B"];

type PollOption = {
  id: string;
  label: string;
  sort_order: number;
};

type AdminPoll = {
  id: string;
  category: string | null;
  collection?: string | null;
  question: string;
  deep_dive?: string;
  deep_dive_youtube_url?: string;
  deep_dive_blog_post_id?: string | null;
  deep_dive_related_poll_ids?: unknown;
  image_url: string;
  gallery_linked?: boolean;
  order_index: number;
  created_at: string;
  is_published: boolean;
  is_hidden?: boolean;
  quality: number;
  poll_options: PollOption[];
};

type PollSortKey = "collection" | "category" | "question" | "youtube" | "blogPost" | "status" | "quality";

const POLL_TABLE_SORT_COLUMNS: { key: PollSortKey; label: string }[] = [
  { key: "collection", label: "Collection" },
  { key: "category", label: "Category" },
  { key: "question", label: "Question" },
  { key: "youtube", label: "YouTube" },
  { key: "blogPost", label: "Blog Post" },
  { key: "status", label: "Status" },
  { key: "quality", label: "Quality" }
];

type PollMetrics = {
  questionCount: number;
  totalAnswers: number;
};

type PollFilterState = {
  collection: "" | PollCollection;
  category: string;
  question: string;
  status: "all" | "published" | "draft" | "hidden";
  quality: "" | "1" | "2" | "3";
  not: boolean;
  requireYoutube: boolean;
  requireImage: boolean;
  requireBlogPost: boolean;
};

const emptyFilters: PollFilterState = {
  collection: "",
  category: "",
  question: "",
  status: "all",
  quality: "",
  not: false,
  requireYoutube: false,
  requireImage: false,
  requireBlogPost: false
};

function pollFilterCount(filters: PollFilterState): number {
  return [
    filters.collection,
    filters.category.trim(),
    filters.question.trim(),
    filters.status !== "all",
    filters.quality,
    filters.not,
    filters.requireYoutube,
    filters.requireImage,
    filters.requireBlogPost
  ].filter(Boolean).length;
}

const POLL_QUALITY_LABELS: Record<number, string> = { 1: "Good", 2: "Borderline", 3: "Bad" };

function matchesPollAttributeFilter(require: boolean, hasValue: boolean, invert: boolean): boolean {
  if (!require) {
    return true;
  }

  return invert ? !hasValue : hasValue;
}

function normalizePollFilters(filters: PollFilterState): PollFilterState {
  return {
    collection: filters.collection ?? "",
    category: filters.category ?? "",
    question: filters.question ?? "",
    status: filters.status ?? "all",
    quality: filters.quality ?? "",
    not: filters.not === true,
    requireYoutube: filters.requireYoutube === true,
    requireImage: filters.requireImage === true,
    requireBlogPost: filters.requireBlogPost === true
  };
}

function formatPollCollection(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  return POLL_COLLECTIONS.includes(normalized as PollCollection) ? normalized : "Standard";
}

function PollTableImageCell({ imageUrl }: { imageUrl: string }) {
  const src = resolvePollTableThumbnailSrc(imageUrl);

  if (!src) {
    return <span className="polls-table-image-empty">—</span>;
  }

  return (
    <img
      alt=""
      className="polls-table-image-thumb"
      height={POLL_TABLE_THUMB_WIDTH}
      loading="lazy"
      src={src}
      width={POLL_TABLE_THUMB_WIDTH}
    />
  );
}

function matchesFilter(value: string | number | null | undefined, filter: string) {
  if (!filter.trim()) {
    return true;
  }

  return String(value ?? "")
    .toLowerCase()
    .includes(filter.trim().toLowerCase());
}

export function AdminPollsManager() {
  const [polls, setPolls] = useState<AdminPoll[]>([]);
  const [metrics, setMetrics] = useState<PollMetrics>({
    questionCount: 0,
    totalAnswers: 0
  });
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPurgeOpen, setIsPurgeOpen] = useState(false);
  const [selectedPollIds, setSelectedPollIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<PollFilterState>(emptyFilters);
  const [pollSort, setPollSort] = useState<TableSort<PollSortKey>>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<{ pollIds: string[] } | null>(null);
  const [deletePlayerRecords, setDeletePlayerRecords] = useState(true);
  /** The polls whose delete just failed, so trying them again keeps the player-records choice made. */
  const failedDeleteKey = useRef<string | null>(null);
  const [isHiding, setIsHiding] = useState(false);
  const [blogPosts, setBlogPosts] = useState<AdminBlogPostOption[]>([]);
  const [loadTrouble, setLoadTrouble] = useState<string | null>(null);
  const reporter = useAdminReporter("polls");

  // Fetch worker with no synchronous setState; event handlers use
  // refreshPolls so they still flip the loading state.
  async function loadPolls() {
    try {
      const response = await fetch("/api/admin/polls?sync_gallery_links=1", {
        cache: "no-store"
      });

      const data = (await response.json()) as {
        polls?: AdminPoll[];
        metrics?: Partial<PollMetrics>;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load polls.");
      }

      setPolls(data.polls ?? []);
      setMetrics({
        questionCount: data.metrics?.questionCount ?? data.polls?.length ?? 0,
        totalAnswers: data.metrics?.totalAnswers ?? 0
      });
      setSelectedPollIds((current) => current.filter((id) => (data.polls ?? []).some((poll) => poll.id === id)));
    } catch (loadError) {
      setLoadTrouble(loadError instanceof Error ? loadError.message : "Failed to load polls.");
      setPolls([]);
      setMetrics({ questionCount: 0, totalAnswers: 0 });
    } finally {
      setIsLoading(false);
    }
  }

  function refreshPolls() {
    setIsLoading(true);
    setLoadTrouble(null);
    return loadPolls();
  }

  useEffect(() => {
    void loadPolls();
  }, []);

  useEffect(() => {
    async function loadBlogPosts() {
      try {
        const response = await fetch("/api/admin/blog/posts", { cache: "no-store" });
        const data = (await response.json()) as {
          posts?: Array<{ id: string; title: string; status: string }>;
        };

        if (response.ok) {
          setBlogPosts(
            (data.posts ?? []).map((post) => ({
              id: post.id,
              title: post.title,
              status: post.status
            }))
          );
        }
      } catch {
        setBlogPosts([]);
      }
    }

    void loadBlogPosts();
  }, []);

  const categoryFilterListId = useId();
  const { catalog: pollCategoryCatalog } = usePollCategoryCatalog();

  const availableCategories = useMemo(() => {
    return sortPollCategoryNames(pollCategoryCatalog.map((category) => category.name));
  }, [pollCategoryCatalog]);

  const activeFilters = useMemo(() => normalizePollFilters(filters), [filters]);

  const filteredPolls = useMemo(() => {
    const categoryFilter = activeFilters.category.trim();
    return polls.filter((poll) => {
      const statusText = pollStatusLabel(poll).toLowerCase();
      const hasYoutube = (poll.deep_dive_youtube_url ?? "").trim().length > 0;
      const hasImage = poll.gallery_linked === true;
      const hasBlogPost = Boolean((poll.deep_dive_blog_post_id ?? "").toString().trim());

      return (
        (!activeFilters.collection || formatPollCollection(poll.collection) === activeFilters.collection) &&
        (!categoryFilter || pollCategoriesEqual(poll.category, categoryFilter)) &&
        matchesFilter(poll.question, activeFilters.question) &&
        (activeFilters.status === "all" || statusText === activeFilters.status) &&
        (!activeFilters.quality || String(poll.quality ?? 1) === activeFilters.quality) &&
        matchesPollAttributeFilter(activeFilters.requireYoutube, hasYoutube, activeFilters.not) &&
        matchesPollAttributeFilter(activeFilters.requireImage, hasImage, activeFilters.not) &&
        matchesPollAttributeFilter(activeFilters.requireBlogPost, hasBlogPost, activeFilters.not)
      );
    });
  }, [activeFilters, polls]);

  const sortedPolls = useMemo(
    () =>
      sortTableRows(filteredPolls, pollSort, (poll, key) => {
        switch (key) {
          case "collection":
            return formatPollCollection(poll.collection);
          case "category":
            return poll.category ?? "Uncategorized";
          case "question":
            return poll.question;
          case "youtube":
            return sortableText(summarizeYoutube(poll.deep_dive_youtube_url ?? ""));
          case "blogPost":
            return sortableText(summarizeDeepDiveBlogPost(poll.deep_dive_blog_post_id ?? "", blogPosts));
          case "status":
            return pollStatusLabel(poll);
          case "quality":
            return poll.quality ?? 1;
        }
      }),
    [blogPosts, filteredPolls, pollSort]
  );

  const allSelected =
    filteredPolls.length > 0 && filteredPolls.every((poll) => selectedPollIds.includes(poll.id));

  const pollCountSummary = useMemo(() => {
    if (isLoading) {
      return "Loading polls...";
    }

    const totalPolls = metrics.questionCount;

    if (filteredPolls.length === polls.length) {
      return `${totalPolls} poll${totalPolls === 1 ? "" : "s"} loaded`;
    }

    return `${filteredPolls.length} of ${totalPolls} polls shown`;
  }, [filteredPolls.length, isLoading, metrics.questionCount, polls.length]);

  function togglePollSelection(pollId: string) {
    setSelectedPollIds((current) =>
      current.includes(pollId) ? current.filter((id) => id !== pollId) : [...current, pollId]
    );
  }

  function toggleSelectAll() {
    const filteredIds = filteredPolls.map((poll) => poll.id);

    setSelectedPollIds((current) => {
      if (allSelected) {
        return current.filter((id) => !filteredIds.includes(id));
      }

      return [...new Set([...current, ...filteredIds])];
    });
  }

  function requestDeletePolls(pollIds: string[]) {
    if (pollIds.length === 0) {
      return;
    }

    if (failedDeleteKey.current !== actionIds(pollIds)) {
      setDeletePlayerRecords(true);
    }
    setDeleteDialog({ pollIds });
  }

  /** The same set of polls always gives the same action name, so a retry replaces its own old error. */
  function actionIds(pollIds: string[]): string {
    return [...pollIds].sort().join(",");
  }

  /** "poll "Question"", or "3 polls ("A", "B", "C")", so a result names its polls. */
  function namePolls(pollIds: string[], count: number): string {
    const questions = pollIds
      .map((id) => polls.find((poll) => poll.id === id)?.question)
      .filter((question): question is string => Boolean(question));
    if (count === 1 && questions.length === 1) {
      return `poll "${questions[0]}"`;
    }
    const plural = `${count} poll${count === 1 ? "" : "s"}`;
    if (questions.length === 0 || questions.length > 3) {
      return plural;
    }
    return `${plural} (${questions.map((question) => `"${question}"`).join(", ")})`;
  }

  async function confirmDeletePolls(pollIds: string[]) {
    const action = `delete:${actionIds(pollIds)}`;
    setIsDeleting(true);
    reporter.begin(action);

    try {
      const response = await fetch("/api/admin/polls", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          pollIds,
          deletePlayerRecords
        })
      });

      const data = (await response.json()) as {
        deletedCount?: number;
        deletedResponseCount?: number;
        deletedReactionCount?: number;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete polls.");
      }

      const deletedCount = data.deletedCount ?? pollIds.length;
      const deletedResponseCount = data.deletedResponseCount ?? 0;
      const deletedReactionCount = data.deletedReactionCount ?? 0;
      const cleanupSummary =
        deletePlayerRecords && (deletedResponseCount > 0 || deletedReactionCount > 0)
          ? ` Removed ${deletedResponseCount} answer${deletedResponseCount === 1 ? "" : "s"} and ${deletedReactionCount} reaction${deletedReactionCount === 1 ? "" : "s"}.`
          : "";

      failedDeleteKey.current = null;
      reporter.success(action, `Deleted ${namePolls(pollIds, deletedCount)}.${cleanupSummary}`);
      setSelectedPollIds((current) => current.filter((id) => !pollIds.includes(id)));
      setPolls((current) => current.filter((poll) => !pollIds.includes(poll.id)));
      setMetrics((current) => ({
        ...current,
        questionCount: Math.max(0, current.questionCount - deletedCount)
      }));
    } catch (deleteError) {
      failedDeleteKey.current = actionIds(pollIds);
      reporter.fail(action, `Could not delete ${namePolls(pollIds, pollIds.length)}: ${deleteError instanceof Error ? deleteError.message : "Failed to delete polls."}`);
    } finally {
      setIsDeleting(false);
    }
  }

  async function hideSelectedPolls() {
    if (selectedPollIds.length === 0) {
      return;
    }

    const hideIds = selectedPollIds.filter((id) => {
      const poll = polls.find((entry) => entry.id === id);
      return poll && !poll.is_hidden;
    });

    if (hideIds.length === 0) {
      const action = `hide:${actionIds(selectedPollIds)}`;
      reporter.begin(action);
      reporter.success(action, `${namePolls(selectedPollIds, selectedPollIds.length)} already hidden.`);
      return;
    }

    const action = `hide:${actionIds(hideIds)}`;
    setIsHiding(true);
    reporter.begin(action);

    try {
      const response = await fetch("/api/admin/polls/hide", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          pollIds: hideIds
        })
      });

      const data = (await response.json()) as { hiddenCount?: number; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to hide polls.");
      }

      reporter.success(action, `Hidden ${namePolls(hideIds, data.hiddenCount ?? hideIds.length)} from the public site and player portal.`);
      setPolls((current) =>
        current.map((poll) => (hideIds.includes(poll.id) ? { ...poll, is_hidden: true } : poll))
      );
    } catch (hideError) {
      reporter.fail(action, `Could not hide ${namePolls(hideIds, hideIds.length)}: ${hideError instanceof Error ? hideError.message : "Failed to hide polls."}`);
    } finally {
      setIsHiding(false);
    }
  }

  async function updatePollQuality(pollId: string, quality: number) {
    const previousPolls = polls;
    const pollQuestion = polls.find((poll) => poll.id === pollId)?.question ?? "this poll";
    const qualityLabel = POLL_QUALITY_LABELS[quality] ?? String(quality);
    setPolls((current) => current.map((poll) => (poll.id === pollId ? { ...poll, quality } : poll)));
    const action = `quality:${pollId}`;
    reporter.begin(action);

    try {
      const response = await fetch(`/api/admin/polls/${pollId}/quality`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ quality })
      });

      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to update quality.");
      }

      reporter.success(action, `Saved quality "${qualityLabel}" for poll "${pollQuestion}".`);
    } catch (updateError) {
      setPolls(previousPolls);
      reporter.fail(
        action,
        `Could not save quality for poll "${pollQuestion}": ${
          updateError instanceof Error ? updateError.message : "Failed to update quality."
        }`
      );
    }
  }

  return (
    <div className="admin-stack admin-polls-stack">
      <section className="admin-section admin-polls-workspace">
        <div className="admin-polls-header">
          <div className="admin-polls-title-row">
            <div className="admin-polls-heading-copy">
              <h1 className="alphire-admin-title">Polls</h1>
              <p className="alphire-admin-title-line">{pollCountSummary}</p>
            </div>

            <div className="admin-polls-title-aside">
              <div className="admin-polls-action-bar admin-actions">
                <Link className="btn btn-primary" href="/admin/polls/new">
                  Create Poll
                </Link>
                <button
                  className={`btn${isImportOpen ? " is-active" : ""}`}
                  onClick={() => setIsImportOpen((current) => !current)}
                  type="button"
                >
                  {isImportOpen ? "Hide Import" : "Import"}
                </button>
                <button
                  className={`btn${isPurgeOpen ? " is-active" : ""}`}
                  onClick={() => setIsPurgeOpen((current) => !current)}
                  type="button"
                  aria-expanded={isPurgeOpen}
                >
                  {isPurgeOpen ? "Close" : "Purge"}
                </button>
                <Link className="btn" href="/admin/polls/settings">
                  Settings
                </Link>
              </div>

              <div className="admin-polls-metrics" aria-label="Key Poll Metrics">
                <article className="scalar-metric-pod admin-polls-metric-card admin-polls-metric-card-sky">
                  <span className="scalar-metric-pod-label admin-polls-metric-label">Questions</span>
                  <strong className="scalar-metric-pod-value admin-polls-metric-value">
                    {isLoading ? "—" : metrics.questionCount}
                  </strong>
                </article>
                <article className="scalar-metric-pod admin-polls-metric-card admin-polls-metric-card-mint">
                  <span className="scalar-metric-pod-label admin-polls-metric-label">Answers</span>
                  <strong className="scalar-metric-pod-value admin-polls-metric-value">
                    {isLoading ? "—" : metrics.totalAnswers}
                  </strong>
                </article>
              </div>
            </div>
          </div>
        </div>

      <AdminResult reporter={reporter} working={isDeleting ? "Deleting polls…" : isHiding ? "Hiding polls…" : null} />

      {loadTrouble ? <AdminInlineNote>{loadTrouble}</AdminInlineNote> : null}
      {deleteDialog ? (
        <AdminConfirmDialog
          confirmLabel={deleteDialog.pollIds.length === 1 ? "Delete Poll" : "Delete Polls"}
          message={
            <>
              This permanently removes {namePolls(deleteDialog.pollIds, deleteDialog.pollIds.length)} from Poll
              Manager. This cannot be undone.
              <label className="admin-polls-delete-option">
                <input
                  checked={deletePlayerRecords}
                  onChange={(event) => setDeletePlayerRecords(event.target.checked)}
                  type="checkbox"
                />
                <span>Delete Player Answers and Reactions</span>
              </label>
              <span className="admin-field-help">
                When checked, player answers and Like/Dislike reactions for these polls are removed so dashboard and
                leaderboard totals stay aligned. Leave unchecked only if you need to preserve player records without
                the poll.
              </span>
            </>
          }
          onAnswer={(confirmed) => {
            const pollIds = deleteDialog.pollIds;
            setDeleteDialog(null);
            if (confirmed) {
              void confirmDeletePolls(pollIds);
            }
          }}
          title={deleteDialog.pollIds.length === 1 ? `Delete ${namePolls(deleteDialog.pollIds, 1)}?` : `Delete ${deleteDialog.pollIds.length} Polls?`}
        />
      ) : null}

        {isPurgeOpen ? (
          <section className="admin-polls-purge-shell" aria-label="Stale Poll Response Purge">
            <AdminPollResponsePurgePanel />
          </section>
        ) : null}

        {isImportOpen ? (
          <section className="admin-polls-import-shell" aria-label="Poll CSV Import">
            <AdminPollUploadPod title="Standard Upload" columns={STANDARD_UPLOAD_COLUMNS}>
              <CsvImportForm
                submitLabel="Upload CSV"
                onImported={async () => {
                  await refreshPolls();
                }}
              />
            </AdminPollUploadPod>
            <AdminPollUploadPod title="Personality Type A" columns={[...PERSONALITY_TYPE_A_COLUMNS]}>
              <PersonalityCsvImportForm
                endpoint="/api/admin/polls/import-personality-type-a"
                onImported={async () => {
                  await refreshPolls();
                }}
              />
            </AdminPollUploadPod>
            <AdminPollUploadPod title="Personality Type B" columns={[...PERSONALITY_TYPE_B_COLUMNS]}>
              <PersonalityCsvImportForm
                endpoint="/api/admin/polls/import-personality-type-b"
                onImported={async () => {
                  await refreshPolls();
                }}
              />
            </AdminPollUploadPod>
            <AdminPollUploadPod title="Personality Type C" columns={[...PERSONALITY_TYPE_C_COLUMNS]}>
              <PersonalityCsvImportForm
                endpoint="/api/admin/polls/import-personality-type-c"
                onImported={async () => {
                  await refreshPolls();
                }}
              />
            </AdminPollUploadPod>
          </section>
        ) : null}

        <AdminFilterBar
          activeCount={pollFilterCount(activeFilters)}
          className="admin-polls-filter-bar"
          lead={
          <label className="polls-filter-select-all" aria-label="Select All Visible Polls">
            <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} disabled={filteredPolls.length === 0} />
          </label>
          }
          many
          onClear={() => setFilters(emptyFilters)}
          search={
          <label className="field polls-filter-field alphire-filter-search">
            <span>Question</span>
            <input
              type="text"
              value={activeFilters.question}
              onChange={(event) => setFilters((current) => ({ ...current, question: event.target.value }))}
            />
          </label>
          }
        >
          <label className="field polls-filter-field">
            <span>Collection</span>
            <select
              value={activeFilters.collection}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  collection: event.target.value as PollFilterState["collection"]
                }))
              }
            >
              <option value="">All Collections</option>
              {POLL_COLLECTIONS.map((collection) => (
                <option key={collection} value={collection}>
                  {collection}
                </option>
              ))}
            </select>
          </label>
          <label className="field polls-filter-field">
            <span>Category</span>
            <input
              aria-label="Filter by Category"
              list={categoryFilterListId}
              onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}
              placeholder="All categories"
              type="text"
              value={activeFilters.category}
            />
            <datalist id={categoryFilterListId}>
              {availableCategories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
          <label className="polls-filter-check">
            <input
              type="checkbox"
              checked={activeFilters.not}
              onChange={(event) =>
                setFilters((current) => ({ ...current, not: event.target.checked }))
              }
            />
            <span>NOT</span>
          </label>
          <label className="polls-filter-check">
            <input
              type="checkbox"
              checked={activeFilters.requireYoutube}
              onChange={(event) =>
                setFilters((current) => ({ ...current, requireYoutube: event.target.checked }))
              }
            />
            <span>YouTube</span>
          </label>
          <label className="polls-filter-check">
            <input
              type="checkbox"
              checked={activeFilters.requireImage}
              onChange={(event) =>
                setFilters((current) => ({ ...current, requireImage: event.target.checked }))
              }
            />
            <span>Image</span>
          </label>
          <label className="polls-filter-check">
            <input
              type="checkbox"
              checked={activeFilters.requireBlogPost}
              onChange={(event) =>
                setFilters((current) => ({ ...current, requireBlogPost: event.target.checked }))
              }
            />
            <span>Blog Post</span>
          </label>
          <label className="field polls-filter-field">
            <span>Status</span>
            <select
              value={activeFilters.status}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as PollFilterState["status"]
                }))
              }
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="hidden">Hidden</option>
            </select>
          </label>
          <label className="field polls-filter-field">
            <span>Quality</span>
            <select
              value={activeFilters.quality}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  quality: event.target.value as PollFilterState["quality"]
                }))
              }
            >
              <option value="">All</option>
              <option value="1">1 – Good</option>
              <option value="2">2 – Borderline</option>
              <option value="3">3 – Bad</option>
            </select>
          </label>
        </AdminFilterBar>

        <div className="admin-polls-bulk-actions-bar">
          <button
            className="btn"
            disabled={isHiding || selectedPollIds.length === 0}
            onClick={() => void hideSelectedPolls()}
            type="button"
          >
            {isHiding ? "Hiding..." : "Hide Selected"}
          </button>
          <button
            className="btn btn-danger"
            disabled={isDeleting || selectedPollIds.length === 0}
            onClick={() => requestDeletePolls(selectedPollIds)}
            type="button"
          >
            {isDeleting ? "Deleting..." : "Delete Selected"}
          </button>
        </div>

        <div className="table-shell">
          <table className="polls-table">
            <thead>
              <tr>
                <th className="checkbox-cell" aria-label="Select Rows" />
                <th className="polls-table-image-cell">Image</th>
                {POLL_TABLE_SORT_COLUMNS.map((column) => (
                  <AdminSortableHeading
                    activeSortKey={pollSort?.key ?? null}
                    key={column.key}
                    label={column.label}
                    onSort={(key) => setPollSort((current) => nextTableSort(current, key))}
                    sortDirection={pollSort?.direction ?? "asc"}
                    sortKey={column.key}
                  />
                ))}
                <th className="polls-actions-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedPolls.map((poll) => (
                <tr className="polls-table-row" key={poll.id}>
                  <td className="checkbox-cell">
                    <input
                      aria-label={`Select Poll ${poll.question}`}
                      type="checkbox"
                      checked={selectedPollIds.includes(poll.id)}
                      onChange={() => togglePollSelection(poll.id)}
                    />
                  </td>
                  <td className="polls-table-image-cell">
                    <PollTableImageCell imageUrl={poll.image_url} />
                  </td>
                  <td>{formatPollCollection(poll.collection)}</td>
                  <td>{poll.category ?? "Uncategorized"}</td>
                  <td className="polls-question-cell">{poll.question}</td>
                  <td className="polls-summary-cell">{summarizeYoutube(poll.deep_dive_youtube_url ?? "")}</td>
                  <td className="polls-summary-cell">
                    {summarizeDeepDiveBlogPost(poll.deep_dive_blog_post_id ?? "", blogPosts)}
                  </td>
                  <td>{pollStatusLabel(poll)}</td>
                  <td className="polls-quality-cell">
                    <select
                      aria-label="Poll Quality"
                      className={`polls-quality-select polls-quality-select-${poll.quality ?? 1}`}
                      value={poll.quality ?? 1}
                      onChange={(event) => void updatePollQuality(poll.id, Number.parseInt(event.target.value, 10))}
                    >
                      <option value={1}>1 – Good</option>
                      <option value={2}>2 – Borderline</option>
                      <option value={3}>3 – Bad</option>
                    </select>
                  </td>
                  <td className="polls-actions-cell">
                    <div className="polls-row-actions">
                      {poll.is_published && !poll.is_hidden ? (
                        <Link
                          className="btn btn-icon btn-sm"
                          href={buildPublicPollViewPath(poll)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open Poll on Home Page"
                          title="View Poll"
                        >
                          <OpenIcon />
                        </Link>
                      ) : null}
                      <Link
                        className="btn btn-icon btn-sm"
                        href={`/admin/polls/${poll.id}/edit`}
                        aria-label="Edit Poll"
                        title="Edit"
                      >
                        <EditIcon />
                      </Link>
                      <button
                        className="btn btn-icon btn-sm btn-danger"
                        onClick={() => requestDeletePolls([poll.id])}
                        type="button"
                        disabled={isDeleting}
                        aria-label="Delete Poll"
                        title="Delete"
                      >
                        <DeleteIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPolls.length === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={10}>
                    {loadTrouble
                      ? "The list could not be loaded, so it is not shown: see the note above."
                      : polls.length === 0
                      ? "No polls yet: polls you create or import will be listed here."
                      : "No polls match the current filters: clear a filter to see more."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
