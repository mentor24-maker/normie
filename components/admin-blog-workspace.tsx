"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { AdminFilterBar } from "@/components/admin-filter-bar";
import { AdminSortableHeading } from "@/components/admin-game/table-sort-button";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminMediaItem } from "@/lib/admin-media";
import type {
  BlogCategoryRecord,
  BlogPostEditorInput,
  BlogPostRecord,
  BlogPostStatus,
  BlogTagRecord,
  BlogTopicRecord
} from "@/lib/blog";
import {
  getBlogPostPath,
  normalizeBlogSlugInput,
  slugifyBlogText,
  validateBlogPostInput
} from "@/lib/blog";
import { BlogFeaturedImageThumb } from "@/components/blog-featured-image-thumb";
import { DEFAULT_BLOG_SETTINGS, type BlogSettingsSnapshot } from "@/lib/blog-settings";
import { parseAdminJsonResponse, readAdminJson } from "@/lib/admin-fetch";
import { AdminBlogPostEditor } from "@/components/admin-blog-post-editor";
import { AdminBlogTaxonomyList } from "@/components/admin-blog-taxonomy-list";
import { BuilderGalleryModal } from "@/components/builder/builder-gallery-modal";
import { BuilderInlineNumberSelect } from "@/components/builder/builder-inline-number-select";
import { DeleteIcon, EditIcon, OpenIcon, PublishIcon, ViewIcon } from "@/components/admin-icons";
import { AdminInlineNote, AdminResult, useAdminReporter } from "@/components/admin-message-strip";
import { useNewDraftId } from "@/components/use-new-draft-id";

type BlogView = "posts" | "topics" | "categories" | "tags" | "settings";

const BLOG_VIEW_LABELS: Record<BlogView, string> = {
  posts: "Posts",
  topics: "Topics",
  categories: "Categories",
  tags: "Tags",
  settings: "Settings"
};

type TeamAuthor = {
  id: string;
  fullName: string;
};

type BlogSettingsKey = keyof BlogSettingsSnapshot;
type BlogPaintMode = "color" | "gradient";

type BlogPaintDraft = {
  mode: BlogPaintMode;
  color1: string;
  color2: string;
  opacity: string;
};

type BlogPaintTarget = {
  label: string;
  modeKey?: BlogSettingsKey;
  colorKey: BlogSettingsKey;
  gradientKey?: BlogSettingsKey;
};

type BlogImageTarget = {
  modeKey: BlogSettingsKey;
  imageKey: BlogSettingsKey;
};

type SortDirection = "asc" | "desc";

const BLOG_POST_TABLE_COLUMNS = [
  { key: "title", label: "Title" },
  { key: "status", label: "Status" },
  { key: "primaryTopic", label: "Primary Topic" },
  { key: "primaryCategory", label: "Primary Category" },
  { key: "updatedAt", label: "Updated" }
] as const;

type BlogPostSortKey = (typeof BLOG_POST_TABLE_COLUMNS)[number]["key"];

const DEFAULT_PAINT_DRAFT: BlogPaintDraft = {
  mode: "color",
  color1: "#ffffff",
  color2: "#f6fbff",
  opacity: "100"
};

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const expanded = clean.length === 3 ? clean.split("").map((char) => `${char}${char}`).join("") : clean;

  if (!/^[0-9a-f]{6}$/i.test(expanded)) {
    return null;
  }

  return {
    r: Number.parseInt(expanded.slice(0, 2), 16),
    g: Number.parseInt(expanded.slice(2, 4), 16),
    b: Number.parseInt(expanded.slice(4, 6), 16)
  };
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function parsePaintValue(value: string, fallback = DEFAULT_PAINT_DRAFT): BlogPaintDraft {
  const text = value.trim();
  const gradientMatch = text.match(/gradient\([^#]*(#[0-9a-f]{3,6}|rgba?\([^)]+\)).*(#[0-9a-f]{3,6}|rgba?\([^)]+\))/i);

  if (gradientMatch) {
    return {
      ...fallback,
      mode: "gradient",
      color1: paintColorToHex(gradientMatch[1]),
      color2: paintColorToHex(gradientMatch[2]),
      opacity: paintColorToOpacity(gradientMatch[1])
    };
  }

  return {
    ...fallback,
    mode: "color",
    color1: paintColorToHex(text),
    opacity: paintColorToOpacity(text)
  };
}

function paintColorToHex(value: string) {
  const rgbaMatch = value.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);

  if (rgbaMatch) {
    return rgbToHex(Number(rgbaMatch[1]), Number(rgbaMatch[2]), Number(rgbaMatch[3]));
  }

  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const rgb = hexToRgb(value);
    return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : DEFAULT_PAINT_DRAFT.color1;
  }

  return /^#[0-9a-f]{6}$/i.test(value) ? value : DEFAULT_PAINT_DRAFT.color1;
}

function paintColorToOpacity(value: string) {
  const rgbaMatch = value.match(/rgba\(\s*\d+[,\s]+\d+[,\s]+\d+[,\s]+([0-9.]+)/i);

  if (!rgbaMatch) {
    return "100";
  }

  return String(Math.round(Math.min(1, Math.max(0, Number.parseFloat(rgbaMatch[1]))) * 100));
}

function paintColorValue(hex: string, opacity: string) {
  const rgb = hexToRgb(hex) ?? { r: 255, g: 255, b: 255 };
  const alpha = Math.min(100, Math.max(0, Number.parseInt(opacity, 10) || 0)) / 100;

  return alpha >= 1 ? rgbToHex(rgb.r, rgb.g, rgb.b) : `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(2)})`;
}

function paintGradientValue(draft: BlogPaintDraft) {
  return `linear-gradient(135deg, ${paintColorValue(draft.color1, draft.opacity)} 0%, ${paintColorValue(draft.color2, draft.opacity)} 100%)`;
}

function buildPaintValue(draft: BlogPaintDraft) {
  return draft.mode === "gradient" ? paintGradientValue(draft) : paintColorValue(draft.color1, draft.opacity);
}

function createEmptyDraft(): BlogPostEditorInput & { id?: string } {
  return {
    title: "",
    slug: "",
    excerpt: "",
    bodyHtml: "",
    featuredImageUrl: "",
    status: "draft",
    publishedAt: null,
    authorTeamUserId: null,
    primaryTopicId: null,
    primaryCategoryId: null,
    topicIds: [],
    categoryIds: [],
    tagIds: [],
    relatedPostIds: [],
    metaTitle: "",
    metaDescription: "",
    ogTitle: "",
    ogDescription: "",
    ogImageUrl: "",
    twitterCardType: "summary_large_image",
    canonicalUrl: "",
    noindex: false
  };
}

function postMatchesFilters(
  post: BlogPostRecord,
  filters: {
    titleQuery: string;
    status: "" | BlogPostStatus;
    primaryTopicId: string;
    primaryCategoryId: string;
  }
) {
  const titleQuery = filters.titleQuery.trim().toLowerCase();

  if (titleQuery && !post.title.toLowerCase().includes(titleQuery)) {
    return false;
  }

  if (filters.status && post.status !== filters.status) {
    return false;
  }

  if (filters.primaryTopicId && post.primaryTopicId !== filters.primaryTopicId) {
    return false;
  }

  if (filters.primaryCategoryId && post.primaryCategoryId !== filters.primaryCategoryId) {
    return false;
  }

  return true;
}

function compareBlogPosts(
  left: BlogPostRecord,
  right: BlogPostRecord,
  sortKey: BlogPostSortKey,
  sortDirection: SortDirection
) {
  let result = 0;

  switch (sortKey) {
    case "title":
      result = left.title.localeCompare(right.title, undefined, { sensitivity: "base" });
      break;
    case "status":
      result = left.status.localeCompare(right.status);
      break;
    case "primaryTopic":
      result = (left.primaryTopic?.name ?? "").localeCompare(right.primaryTopic?.name ?? "", undefined, {
        sensitivity: "base"
      });
      break;
    case "primaryCategory":
      result = (left.primaryCategory?.name ?? "").localeCompare(right.primaryCategory?.name ?? "", undefined, {
        sensitivity: "base"
      });
      break;
    case "updatedAt":
      result = new Date(left.updatedAt).getTime() - new Date(right.updatedAt).getTime();
      break;
  }

  return sortDirection === "asc" ? result : -result;
}

/** When a post dated in the future will show on the public blog, in Mountain time; null when it shows now. */
function futureLiveDate(publishedAt: string | null): string | null {
  if (!publishedAt) {
    return null;
  }
  const date = new Date(publishedAt);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    return null;
  }
  return `${date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Denver" })} Mountain time`;
}

function postToDraft(post: BlogPostRecord): BlogPostEditorInput & { id: string } {
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    bodyHtml: post.bodyHtml,
    featuredImageUrl: post.featuredImageUrl,
    status: post.status,
    publishedAt: post.publishedAt,
    authorTeamUserId: post.authorTeamUserId,
    primaryTopicId: post.primaryTopicId,
    primaryCategoryId: post.primaryCategoryId,
    topicIds: post.topicIds,
    categoryIds: post.categoryIds,
    tagIds: post.tagIds,
    relatedPostIds: post.relatedPostIds,
    metaTitle: post.metaTitle,
    metaDescription: post.metaDescription,
    ogTitle: post.ogTitle,
    ogDescription: post.ogDescription,
    ogImageUrl: post.ogImageUrl,
    twitterCardType: post.twitterCardType,
    canonicalUrl: post.canonicalUrl,
    noindex: post.noindex
  };
}

export function AdminBlogWorkspace() {
  const [view, setView] = useState<BlogView>("posts");
  const [posts, setPosts] = useState<BlogPostRecord[]>([]);
  const [topics, setTopics] = useState<BlogTopicRecord[]>([]);
  const [categories, setCategories] = useState<BlogCategoryRecord[]>([]);
  const [tags, setTags] = useState<BlogTagRecord[]>([]);
  const [authors, setAuthors] = useState<TeamAuthor[]>([]);
  const [blogSettings, setBlogSettings] = useState<BlogSettingsSnapshot>(DEFAULT_BLOG_SETTINGS);
  const [galleryMedia, setGalleryMedia] = useState<AdminMediaItem[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [editingDraft, setEditingDraft] = useState<(BlogPostEditorInput & { id?: string }) | null>(null);
  const newPostId = useNewDraftId(editingDraft ? (editingDraft.id ?? "new") : "closed");
  const [paintTarget, setPaintTarget] = useState<BlogPaintTarget | null>(null);
  const [paintDraft, setPaintDraft] = useState<BlogPaintDraft>(DEFAULT_PAINT_DRAFT);
  const [galleryTarget, setGalleryTarget] = useState<BlogImageTarget | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const reporter = useAdminReporter("blog");
  const [loadTrouble, setLoadTrouble] = useState<string | null>(null);
  // The image picker has its own trouble: it must not make the posts and topics lists say they failed.
  const [mediaTrouble, setMediaTrouble] = useState<string | null>(null);

  const [topicDraft, setTopicDraft] = useState({ name: "", slug: "" });
  const [categoryDraft, setCategoryDraft] = useState({ name: "", slug: "" });
  const [tagDraft, setTagDraft] = useState({ name: "", slug: "" });
  const [filterTitle, setFilterTitle] = useState("");
  const [filterStatus, setFilterStatus] = useState<"" | BlogPostStatus>("");
  const [filterPrimaryTopicId, setFilterPrimaryTopicId] = useState("");
  const [filterPrimaryCategoryId, setFilterPrimaryCategoryId] = useState("");
  const [sortKey, setSortKey] = useState<BlogPostSortKey>("updatedAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const filteredPosts = useMemo(
    () =>
      posts.filter((post) =>
        postMatchesFilters(post, {
          titleQuery: filterTitle,
          status: filterStatus,
          primaryTopicId: filterPrimaryTopicId,
          primaryCategoryId: filterPrimaryCategoryId
        })
      ),
    [filterPrimaryCategoryId, filterPrimaryTopicId, filterStatus, filterTitle, posts]
  );

  const sortedPosts = useMemo(
    () => [...filteredPosts].sort((left, right) => compareBlogPosts(left, right, sortKey, sortDirection)),
    [filteredPosts, sortDirection, sortKey]
  );

  const hasActivePostFilters = Boolean(
    filterTitle.trim() || filterStatus || filterPrimaryTopicId || filterPrimaryCategoryId
  );

  function handlePostSort(nextKey: BlogPostSortKey) {
    if (sortKey === nextKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === "updatedAt" ? "desc" : "asc");
  }

  function updateBlogSetting<Key extends keyof BlogSettingsSnapshot>(
    key: Key,
    value: BlogSettingsSnapshot[Key]
  ) {
    setBlogSettings((current) => ({
      ...current,
      [key]: value
    }));
  }

  const loadMedia = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/media", { cache: "no-store" });
      const payload = await readAdminJson<{ media?: AdminMediaItem[]; error?: string }>(
        response,
        "Failed to load media gallery."
      );

      setGalleryMedia(payload.media ?? []);
      setMediaTrouble(null);
    } catch (loadError) {
      setMediaTrouble(loadError instanceof Error ? loadError.message : "Failed to load media gallery.");
    }
  }, []);

  function openPaintSelector(target: BlogPaintTarget) {
    const mode = target.modeKey ? blogSettings[target.modeKey] : "color";
    const fallback = parsePaintValue(String(blogSettings[target.colorKey] ?? ""));
    const nextDraft =
      mode === "gradient" && target.gradientKey
        ? parsePaintValue(String(blogSettings[target.gradientKey] ?? ""), { ...fallback, mode: "gradient" })
        : fallback;

    setPaintTarget(target);
    setPaintDraft(nextDraft);
  }

  function updatePaintDraft(nextDraft: BlogPaintDraft) {
    setPaintDraft(nextDraft);

    if (!paintTarget) {
      return;
    }

    if (paintTarget.modeKey) {
      updateBlogSetting(paintTarget.modeKey, nextDraft.mode as BlogSettingsSnapshot[typeof paintTarget.modeKey]);
    }

    if (nextDraft.mode === "gradient" && paintTarget.gradientKey) {
      updateBlogSetting(paintTarget.gradientKey, paintGradientValue(nextDraft) as BlogSettingsSnapshot[typeof paintTarget.gradientKey]);
    } else {
      updateBlogSetting(paintTarget.colorKey, buildPaintValue(nextDraft) as BlogSettingsSnapshot[typeof paintTarget.colorKey]);
    }
  }

  function openImageSelector(target: BlogImageTarget) {
    setGalleryTarget(target);
    setIsGalleryOpen(true);
    void loadMedia();
  }

  function selectGalleryImage(imagePath: string) {
    if (!galleryTarget) {
      return;
    }

    updateBlogSetting(galleryTarget.modeKey, "image" as BlogSettingsSnapshot[typeof galleryTarget.modeKey]);
    updateBlogSetting(galleryTarget.imageKey, imagePath as BlogSettingsSnapshot[typeof galleryTarget.imageKey]);
    setIsGalleryOpen(false);
    setGalleryTarget(null);
  }

  // Fetch worker with no synchronous setState (isLoading starts true);
  // event handlers reload via refreshAll so they still flip loading state.
  const loadAll = useCallback(async () => {
    try {
      const payload = await readAdminJson<{
        posts?: BlogPostRecord[];
        topics?: BlogTopicRecord[];
        categories?: BlogCategoryRecord[];
        tags?: BlogTagRecord[];
        settings?: BlogSettingsSnapshot;
        users?: Array<{ id: string; fullName?: string; full_name?: string }>;
        user?: { role?: string };
        error?: string;
      }>(await fetch("/api/admin/blog/bootstrap", { cache: "no-store" }), "Failed to load blog data.");

      setLoadTrouble(null);
      setPosts(payload.posts ?? []);
      setTopics(payload.topics ?? []);
      setCategories(payload.categories ?? []);
      setTags(payload.tags ?? []);
      setBlogSettings(payload.settings ?? DEFAULT_BLOG_SETTINGS);
      setAuthors(
        (payload.users ?? []).map((user) => ({
          id: user.id,
          fullName: user.fullName ?? user.full_name ?? "Team member"
        }))
      );
      const role = payload.user?.role ?? "";
      setCanPublish(role === "admin" || role === "owner");
    } catch (loadError) {
      setLoadTrouble(loadError instanceof Error ? loadError.message : "Failed to load blog data.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshAll = useCallback(() => {
    setIsLoading(true);
    setLoadTrouble(null);
    return loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function savePost() {
    if (!editingDraft) {
      return;
    }

    const validationError = validateBlogPostInput(editingDraft);
    const action = `post:${editingDraft.id ?? newPostId.current()}`;
    const postName = editingDraft.title.trim() || "Untitled";

    reporter.begin(action);

    if (validationError) {
      reporter.fail(action, `Could not save post "${postName}": ${validationError}`);
      return;
    }

    setIsSaving(true);

    try {
      const { id, ...createPayload } = editingDraft;
      const response = await fetch(
        editingDraft.id ? `/api/admin/blog/posts/${editingDraft.id}` : "/api/admin/blog/posts",
        {
          method: editingDraft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editingDraft.id ? editingDraft : createPayload)
        }
      );
      await readAdminJson<{ post?: BlogPostRecord; error?: string }>(response, "Failed to save post.");

      reporter.success(action, `Post "${postName}" saved.`);
      newPostId.renew();
      setEditingDraft(null);
      await refreshAll();
    } catch (saveError) {
      reporter.fail(action, `Could not save post "${postName}": ${saveError instanceof Error ? saveError.message : "Failed to save post."}`);
    } finally {
      setIsSaving(false);
    }
  }

  function getPostViewUrl(post: BlogPostRecord) {
    if (!post.primaryTopic?.slug) {
      return null;
    }

    return getBlogPostPath({ slug: post.slug, primaryTopic: post.primaryTopic });
  }

  const { confirm, dialog } = useAdminConfirm();

  async function publishPost(post: BlogPostRecord) {
    if (!canPublish) {
      return;
    }

    const liveAt = futureLiveDate(post.publishedAt);
    const confirmed = await confirm({
      title: `Publish "${post.title}"?`,
      message: liveAt ? `It goes live on the public blog on ${liveAt}; until then the public pages hide it.` : "It goes live on the public blog.",
      confirmLabel: "Publish Post",
      tone: "save"
    });

    if (!confirmed) {
      return;
    }

    const action = `publish:${post.id}`;
    setIsSaving(true);
    reporter.begin(action);

    try {
      const draft = postToDraft(post);
      const response = await fetch(`/api/admin/blog/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          status: "published",
          publishedAt: draft.publishedAt ?? new Date().toISOString()
        })
      });
      await readAdminJson<{ error?: string }>(response, "Failed to publish post.");

      reporter.success(action, liveAt ? `"${post.title}" is published and shows on the public blog from ${liveAt}.` : `"${post.title}" is published.`);
      await refreshAll();
    } catch (publishError) {
      reporter.fail(action, `Could not publish "${post.title}": ${publishError instanceof Error ? publishError.message : "Failed to publish post."}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function deletePost(postId: string) {
    const postTitle = posts.find((entry) => entry.id === postId)?.title;
    const confirmed = await confirm({
      title: postTitle ? `Delete post "${postTitle}"?` : "Delete this post?",
      message: "This cannot be undone.",
      confirmLabel: "Delete Post",
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    const action = `delete:${postId}`;
    const postName = postTitle ? `post "${postTitle}"` : "post";
    reporter.begin(action);

    const response = await fetch(`/api/admin/blog/posts/${postId}`, { method: "DELETE" });

    if (!response.ok) {
      try {
        const payload = await parseAdminJsonResponse<{ error?: string }>(response, "Failed to delete post.");
        reporter.fail(action, `Could not delete ${postName}: ${payload.error ?? "Failed to delete post."}`);
      } catch (deleteError) {
        reporter.fail(action, `Could not delete ${postName}: ${deleteError instanceof Error ? deleteError.message : "Failed to delete post."}`);
      }
      return;
    }

    reporter.success(action, postTitle ? `Post "${postTitle}" deleted.` : "Post deleted.");
    await refreshAll();
  }

  async function saveTopic() {
    setIsSaving(true);
    const action = `topic:${topicDraft.slug || topicDraft.name}`;
    reporter.begin(action, "topic:");

    try {
      const response = await fetch("/api/admin/blog/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(topicDraft)
      });
      await readAdminJson<{ error?: string }>(response, "Failed to save topic.");

      setTopicDraft({ name: "", slug: "" });
      reporter.success(action, `Topic "${topicDraft.name.trim()}" saved.`);
      await refreshAll();
    } catch (saveError) {
      reporter.fail(action, `Could not save topic "${topicDraft.name.trim()}": ${saveError instanceof Error ? saveError.message : "Failed to save topic."}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function saveCategory() {
    setIsSaving(true);
    const action = `category:${categoryDraft.slug || categoryDraft.name}`;
    reporter.begin(action, "category:");

    try {
      const response = await fetch("/api/admin/blog/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(categoryDraft)
      });
      await readAdminJson<{ error?: string }>(response, "Failed to save category.");

      setCategoryDraft({ name: "", slug: "" });
      reporter.success(action, `Category "${categoryDraft.name.trim()}" saved.`);
      await refreshAll();
    } catch (saveError) {
      reporter.fail(action, `Could not save category "${categoryDraft.name.trim()}": ${saveError instanceof Error ? saveError.message : "Failed to save category."}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function saveTag() {
    setIsSaving(true);
    const action = `tag:${tagDraft.slug || tagDraft.name}`;
    reporter.begin(action, "tag:");

    try {
      const response = await fetch("/api/admin/blog/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tagDraft)
      });
      await readAdminJson<{ error?: string }>(response, "Failed to save tag.");

      setTagDraft({ name: "", slug: "" });
      reporter.success(action, `Tag "${tagDraft.name.trim()}" saved.`);
      await refreshAll();
    } catch (saveError) {
      reporter.fail(action, `Could not save tag "${tagDraft.name.trim()}": ${saveError instanceof Error ? saveError.message : "Failed to save tag."}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function saveBlogSettings() {
    setIsSaving(true);
    reporter.begin("settings");

    try {
      const response = await fetch("/api/admin/blog/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(blogSettings)
      });
      const payload = await readAdminJson<{
        settings?: BlogSettingsSnapshot;
        error?: string;
      }>(response, "Failed to save blog settings.");

      setBlogSettings(payload.settings ?? blogSettings);
      reporter.success("settings", "Blog settings saved.");
    } catch (saveError) {
      reporter.fail("settings", `Could not save blog settings: ${saveError instanceof Error ? saveError.message : "Failed to save blog settings."}`);
    } finally {
      setIsSaving(false);
    }
  }

  const result = (
    <AdminResult
      reporter={reporter}
      working={isSaving ? "Saving blog changes…" : null}
    />
  );

  if (editingDraft) {
    return (
      <>
        {result}
      <AdminBlogPostEditor
        authors={authors}
        canPublish={canPublish}
        draft={editingDraft}
        isSaving={isSaving}
        onCancel={() => setEditingDraft(null)}
        onChange={setEditingDraft}
        onSave={() => void savePost()}
        categories={categories}
        posts={posts}
        tags={tags}
        topics={topics}
      />
      </>
    );
  }

  return (
    <>
    {result}
      {dialog}
    <section className="admin-stack">
      <section className="admin-section">
        <div className="admin-toolbar alphire-admin-title-row">
          <div>
            <h1 className="alphire-admin-title">Blog</h1>
            <p className="alphire-admin-title-line">Manage posts, topics, categories, and tags for the public blog at /blog.</p>
          </div>
          <div className="admin-actions">
            {view === "posts" ? (
              <button className="btn btn-primary" onClick={() => setEditingDraft(createEmptyDraft())} type="button">
                New Post
              </button>
            ) : null}
            <button
              className={`btn${view === "settings" ? " is-active" : ""}`}
              onClick={() => setView("settings")}
              type="button"
            >
              Settings
            </button>
          </div>
        </div>
        <div className="admin-blog-view-tabs">
          {(["posts", "topics", "categories", "tags"] as BlogView[]).map((tab) => (
            <button
              className={`btn${view === tab ? " is-active" : ""}`}
              key={tab}
              onClick={() => setView(tab)}
              type="button"
            >
              {BLOG_VIEW_LABELS[tab]}
            </button>
          ))}
        </div>
        {loadTrouble ? <AdminInlineNote>{loadTrouble}</AdminInlineNote> : null}
        {mediaTrouble ? <AdminInlineNote>{mediaTrouble}</AdminInlineNote> : null}
      </section>

      {view === "posts" ? (
        <section className="admin-section">
          <AdminFilterBar
            activeCount={[filterTitle.trim(), filterStatus, filterPrimaryTopicId, filterPrimaryCategoryId].filter(Boolean).length}
            onClear={() => {
              setFilterTitle("");
              setFilterStatus("");
              setFilterPrimaryTopicId("");
              setFilterPrimaryCategoryId("");
            }}
            search={
            <label className="field alphire-filter-search">
              <span>Title</span>
              <input
                type="search"
                value={filterTitle}
                onChange={(event) => setFilterTitle(event.target.value)}
                placeholder="Filter by title"
              />
            </label>
            }
          >
            <label className="field">
              <span>Status</span>
              <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value as "" | BlogPostStatus)}>
                <option value="">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="published">Published</option>
              </select>
            </label>
            <label className="field">
              <span>Primary Topic</span>
              <select value={filterPrimaryTopicId} onChange={(event) => setFilterPrimaryTopicId(event.target.value)}>
                <option value="">All Topics</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Primary Category</span>
              <select
                value={filterPrimaryCategoryId}
                onChange={(event) => setFilterPrimaryCategoryId(event.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </AdminFilterBar>
          {hasActivePostFilters ? (
            <p className="admin-products-filter-summary">
              Showing {sortedPosts.length} of {posts.length} posts
            </p>
          ) : null}
          <div className="table-shell">
            <table className="polls-table admin-blog-posts-table">
              <thead>
                <tr>
                  <th className="admin-blog-post-thumb-cell" scope="col">
                    Image
                  </th>
                  {BLOG_POST_TABLE_COLUMNS.map((column) => (
                    <AdminSortableHeading key={column.key}
                        activeSortKey={sortKey}
                        label={column.label}
                        onSort={handlePostSort}
                        sortDirection={sortDirection}
                        sortKey={column.key}
/>
                  ))}
                  <th className="crud-actions-cell" scope="col">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedPosts.map((post) => {
                  const viewUrl = getPostViewUrl(post);

                  return (
                    <tr key={post.id}>
                      <td className="admin-blog-post-thumb-cell">
                        <BlogFeaturedImageThumb imageUrl={post.featuredImageUrl} />
                      </td>
                      <td><strong>{post.title}</strong></td>
                      <td>{post.status}</td>
                      <td>{post.primaryTopic?.name ?? "—"}</td>
                      <td>{post.primaryCategory?.name ?? "—"}</td>
                      <td>{new Date(post.updatedAt).toLocaleString()}</td>
                      <td className="crud-actions-cell">
                        <div className="table-actions">
                          <button
                            className="btn btn-icon btn-sm"
                            onClick={() => setEditingDraft(postToDraft(post))}
                            type="button"
                            aria-label="Edit Post"
                            title="Edit"
                          >
                            <EditIcon />
                          </button>
                          {viewUrl ? (
                            <a
                              className="btn btn-icon btn-sm"
                              href={viewUrl}
                              rel="noopener noreferrer"
                              target="_blank"
                              aria-label="View Post"
                              title="View Post"
                            >
                              <OpenIcon />
                            </a>
                          ) : (
                            <button
                              className="btn btn-icon btn-sm"
                              disabled
                              type="button"
                              aria-label="View Post (Set Primary Topic)"
                              title="Set a Primary Topic to View"
                            >
                              <ViewIcon />
                            </button>
                          )}
                          {canPublish && post.status !== "published" ? (
                            <button
                              className="btn btn-icon btn-sm btn-save"
                              disabled={isSaving}
                              onClick={() => void publishPost(post)}
                              type="button"
                              aria-label="Publish Post"
                              title="Publish"
                            >
                              <PublishIcon />
                            </button>
                          ) : null}
                          <button
                            className="btn btn-icon btn-sm btn-danger"
                            onClick={() => void deletePost(post.id)}
                            type="button"
                            aria-label="Delete Post"
                            title="Delete"
                          >
                            <DeleteIcon />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!isLoading && sortedPosts.length === 0 ? (
                  <tr>
                    <td className="empty-cell" colSpan={7}>
                      {loadTrouble
                        ? "The list could not be loaded, so it is not shown: see the note above."
                        : posts.length === 0
                        ? "No posts yet: posts you write will be listed here."
                        : "No posts match the current filters: clear a filter to see more."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {view === "settings" ? (
        <section className="admin-section admin-blog-settings-panel">
          <div className="admin-blog-settings-metrics">
            <label className="field admin-blog-compact-field">
              <span>Article Width</span>
              <input
                min="320"
                max="1400"
                type="number"
                value={blogSettings.articlePodWidth}
                onChange={(event) => updateBlogSetting("articlePodWidth", event.target.value)}
              />
            </label>
            <label className="field admin-blog-compact-field">
              <span>Sidebar Width</span>
              <input
                min="220"
                max="520"
                type="number"
                value={blogSettings.sidebarWidth}
                onChange={(event) => updateBlogSetting("sidebarWidth", event.target.value)}
              />
            </label>
            <label className="field admin-blog-compact-field">
              <span>Sidebar Margin</span>
              <input
                min="0"
                max="120"
                type="number"
                value={blogSettings.horizontalMargin}
                onChange={(event) => updateBlogSetting("horizontalMargin", event.target.value)}
              />
            </label>
            <label className="field admin-blog-compact-field">
              <span>V Margin</span>
              <input
                min="0"
                max="120"
                type="number"
                value={blogSettings.verticalMargin}
                onChange={(event) => updateBlogSetting("verticalMargin", event.target.value)}
              />
            </label>
            <label className="field admin-blog-compact-field">
              <span>Pod Radius</span>
              <input
                min="0"
                max="80"
                type="number"
                value={blogSettings.podRadius}
                onChange={(event) => updateBlogSetting("podRadius", event.target.value)}
              />
            </label>
          </div>

          <div className="admin-blog-settings-columns">
            <section className="admin-blog-settings-group">
              <h3>Article Pods</h3>
              <div className="admin-blog-pod-settings-row">
                <label className="field admin-blog-compact-field">
                  <span>Border</span>
                  <input
                    min="0"
                    max="12"
                    type="number"
                    value={blogSettings.articlePodBorderWidth}
                    onChange={(event) => updateBlogSetting("articlePodBorderWidth", event.target.value)}
                  />
                </label>
                <div className="field admin-blog-paint-field">
                  <span>Border Color</span>
                  <button
                    className="admin-blog-rainbow-button"
                    onClick={() =>
                      openPaintSelector({
                        label: "Article Border",
                        colorKey: "articlePodBorderColor"
                      })
                    }
                    style={{ background: blogSettings.articlePodBorderColor }}
                    title="Choose Article Border Color"
                    type="button"
                  >
                    <span aria-hidden="true">◒</span>
                  </button>
                </div>
                <label className="field admin-blog-compact-field">
                  <span>Fill</span>
                  <select
                    value={blogSettings.articlePodBackgroundMode}
                    onChange={(event) =>
                      updateBlogSetting(
                        "articlePodBackgroundMode",
                        event.target.value as BlogSettingsSnapshot["articlePodBackgroundMode"]
                      )
                    }
                  >
                    <option value="color">Color</option>
                    <option value="gradient">Gradient</option>
                    <option value="image">Image</option>
                  </select>
                </label>
                <div className="field admin-blog-paint-field">
                  <span>Paint</span>
                  <button
                    className="admin-blog-rainbow-button"
                    onClick={() =>
                      openPaintSelector({
                        label: "Article Background",
                        modeKey: "articlePodBackgroundMode",
                        colorKey: "articlePodBackgroundColor",
                        gradientKey: "articlePodBackgroundGradient"
                      })
                    }
                    style={{
                      background:
                        blogSettings.articlePodBackgroundMode === "gradient"
                          ? blogSettings.articlePodBackgroundGradient
                          : blogSettings.articlePodBackgroundColor
                    }}
                    title="Choose Article Background"
                    type="button"
                  >
                    <span aria-hidden="true">◒</span>
                  </button>
                </div>
                <div className="field admin-blog-image-field">
                  <span>Image</span>
                  <button
                    className="btn"
                    onClick={() =>
                      openImageSelector({
                        modeKey: "articlePodBackgroundMode",
                        imageKey: "articlePodBackgroundImage"
                      })
                    }
                    type="button"
                  >
                    Select
                  </button>
                </div>
              </div>
            </section>

            <section className="admin-blog-settings-group">
              <h3>Sidebar Pod</h3>
              <div className="admin-blog-pod-settings-row">
                <label className="field admin-blog-compact-field">
                  <span>Border</span>
                  <input
                    min="0"
                    max="12"
                    type="number"
                    value={blogSettings.sidebarPodBorderWidth}
                    onChange={(event) => updateBlogSetting("sidebarPodBorderWidth", event.target.value)}
                  />
                </label>
                <div className="field admin-blog-paint-field">
                  <span>Border Color</span>
                  <button
                    className="admin-blog-rainbow-button"
                    onClick={() =>
                      openPaintSelector({
                        label: "Sidebar Border",
                        colorKey: "sidebarPodBorderColor"
                      })
                    }
                    style={{ background: blogSettings.sidebarPodBorderColor }}
                    title="Choose Sidebar Border Color"
                    type="button"
                  >
                    <span aria-hidden="true">◒</span>
                  </button>
                </div>
                <label className="field admin-blog-compact-field">
                  <span>Fill</span>
                  <select
                    value={blogSettings.sidebarPodBackgroundMode}
                    onChange={(event) =>
                      updateBlogSetting(
                        "sidebarPodBackgroundMode",
                        event.target.value as BlogSettingsSnapshot["sidebarPodBackgroundMode"]
                      )
                    }
                  >
                    <option value="color">Color</option>
                    <option value="gradient">Gradient</option>
                    <option value="image">Image</option>
                  </select>
                </label>
                <div className="field admin-blog-paint-field">
                  <span>Paint</span>
                  <button
                    className="admin-blog-rainbow-button"
                    onClick={() =>
                      openPaintSelector({
                        label: "Sidebar Background",
                        modeKey: "sidebarPodBackgroundMode",
                        colorKey: "sidebarPodBackgroundColor",
                        gradientKey: "sidebarPodBackgroundGradient"
                      })
                    }
                    style={{
                      background:
                        blogSettings.sidebarPodBackgroundMode === "gradient"
                          ? blogSettings.sidebarPodBackgroundGradient
                          : blogSettings.sidebarPodBackgroundColor
                    }}
                    title="Choose Sidebar Background"
                    type="button"
                  >
                    <span aria-hidden="true">◒</span>
                  </button>
                </div>
                <div className="field admin-blog-image-field">
                  <span>Image</span>
                  <button
                    className="btn"
                    onClick={() =>
                      openImageSelector({
                        modeKey: "sidebarPodBackgroundMode",
                        imageKey: "sidebarPodBackgroundImage"
                      })
                    }
                    type="button"
                  >
                    Select
                  </button>
                </div>
              </div>
            </section>
          </div>

          <button
            className="btn btn-save"
            disabled={isSaving}
            onClick={() => void saveBlogSettings()}
            type="button"
          >
            {isSaving ? "Saving..." : "Save Settings"}
          </button>
        </section>
      ) : null}

      {view === "topics" ? (
        <section className="admin-section admin-blog-taxonomy-panel">
          <div className="admin-form-grid">
            <label className="field">
              <span>Name</span>
              <input
                value={topicDraft.name}
                onChange={(event) =>
                  setTopicDraft({
                    name: event.target.value,
                    slug: slugifyBlogText(event.target.value)
                  })
                }
              />
            </label>
            <label className="field">
              <span>Slug</span>
              <input
                value={topicDraft.slug}
                onChange={(event) => setTopicDraft({ ...topicDraft, slug: normalizeBlogSlugInput(event.target.value) })}
              />
            </label>
          </div>
          <button
            className="btn btn-save"
            disabled={isSaving}
            onClick={() => void saveTopic()}
            type="button"
          >
            Add Topic
          </button>
          <AdminBlogTaxonomyList
            disabled={isSaving}
            items={topics}
            label="topic"
            onChanged={loadAll}
            loadFailed={Boolean(loadTrouble)}
            onError={(text, action) => (text ? reporter.fail(`topics:${action}`, text) : reporter.begin(`topics:${action}`))}
            onMessage={(text, action) => reporter.success(`topics:${action}`, text)}
            resource="topics"
          />
        </section>
      ) : null}

      {view === "categories" ? (
        <section className="admin-section admin-blog-taxonomy-panel">
          <div className="admin-form-grid">
            <label className="field">
              <span>Name</span>
              <input
                value={categoryDraft.name}
                onChange={(event) =>
                  setCategoryDraft({
                    name: event.target.value,
                    slug: slugifyBlogText(event.target.value)
                  })
                }
              />
            </label>
            <label className="field">
              <span>Slug</span>
              <input
                value={categoryDraft.slug}
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, slug: normalizeBlogSlugInput(event.target.value) })
                }
              />
            </label>
          </div>
          <button
            className="btn btn-save"
            disabled={isSaving}
            onClick={() => void saveCategory()}
            type="button"
          >
            Add Category
          </button>
          <AdminBlogTaxonomyList
            disabled={isSaving}
            items={categories}
            label="category"
            onChanged={loadAll}
            loadFailed={Boolean(loadTrouble)}
            onError={(text, action) => (text ? reporter.fail(`categories:${action}`, text) : reporter.begin(`categories:${action}`))}
            onMessage={(text, action) => reporter.success(`categories:${action}`, text)}
            resource="categories"
          />
        </section>
      ) : null}

      {view === "tags" ? (
        <section className="admin-section admin-blog-taxonomy-panel">
          <div className="admin-form-grid">
            <label className="field">
              <span>Name</span>
              <input
                value={tagDraft.name}
                onChange={(event) =>
                  setTagDraft({
                    name: event.target.value,
                    slug: slugifyBlogText(event.target.value)
                  })
                }
              />
            </label>
            <label className="field">
              <span>Slug</span>
              <input
                value={tagDraft.slug}
                onChange={(event) => setTagDraft({ ...tagDraft, slug: normalizeBlogSlugInput(event.target.value) })}
              />
            </label>
          </div>
          <button
            className="btn btn-save"
            disabled={isSaving}
            onClick={() => void saveTag()}
            type="button"
          >
            Add Tag
          </button>
          <AdminBlogTaxonomyList
            columns={3}
            disabled={isSaving}
            items={tags}
            label="tag"
            onChanged={loadAll}
            loadFailed={Boolean(loadTrouble)}
            onError={(text, action) => (text ? reporter.fail(`tags:${action}`, text) : reporter.begin(`tags:${action}`))}
            onMessage={(text, action) => reporter.success(`tags:${action}`, text)}
            resource="tags"
          />
        </section>
      ) : null}

      {paintTarget ? (
        <div className="admin-blog-paint-overlay" onClick={() => setPaintTarget(null)} role="presentation">
          <div
            aria-label={`${paintTarget.label} selector`}
            aria-modal="true"
            className="admin-blog-paint-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="admin-blog-paint-header">
              <div>
                <div className="panel-label">Paint</div>
                <h3>{paintTarget.label}</h3>
              </div>
              <button className="btn" onClick={() => setPaintTarget(null)} type="button">
                Close
              </button>
            </div>
            <div className="admin-blog-paint-preview" style={{ background: buildPaintValue(paintDraft) }} />
            <div className="admin-blog-paint-tabs">
              {(["color", "gradient"] as BlogPaintMode[]).map((mode) => (
                <button
                  className={`btn btn-sm${paintDraft.mode === mode ? " is-active" : ""}`}
                  key={mode}
                  onClick={() => updatePaintDraft({ ...paintDraft, mode })}
                  type="button"
                >
                  {mode}
                </button>
              ))}
            </div>
            <div className="admin-blog-paint-controls">
              <label className="field">
                <span>{paintDraft.mode === "gradient" ? "Color 1" : "Color"}</span>
                <input
                  type="color"
                  value={paintDraft.color1}
                  onChange={(event) => updatePaintDraft({ ...paintDraft, color1: event.target.value })}
                />
              </label>
              {paintDraft.mode === "gradient" ? (
                <label className="field">
                  <span>Color 2</span>
                  <input
                    type="color"
                    value={paintDraft.color2}
                    onChange={(event) => updatePaintDraft({ ...paintDraft, color2: event.target.value })}
                  />
                </label>
              ) : null}
              <div className="admin-blog-opacity-row">
                <BuilderInlineNumberSelect
                  label="Opacity"
                  value={paintDraft.opacity}
                  min={0}
                  max={100}
                  fallback="100"
                  onChange={(opacity) => updatePaintDraft({ ...paintDraft, opacity })}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isGalleryOpen ? (
        <BuilderGalleryModal
          onClose={() => {
            setIsGalleryOpen(false);
            setGalleryTarget(null);
          }}
          onSelectImage={selectGalleryImage}
        />
      ) : null}
    </section>
    </>
  );
}
