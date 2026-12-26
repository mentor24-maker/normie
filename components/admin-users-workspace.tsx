"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { AdminFilterBar } from "@/components/admin-filter-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TEAM_USER_ROLES,
  TEAM_USER_STATUSES,
  type AdminUserRecord,
  type UserRole,
  type UserStatus
} from "@/lib/admin-users";
import { PUBLIC_USER_STATUSES, type PublicUserRecord, type PublicUserStatus } from "@/lib/public-users";
import { formatPlayerLastSignIn } from "@/lib/player-email-confirmation";
import { readAdminJson } from "@/lib/admin-fetch";
import { DeleteIcon, EditIcon, ResendIcon } from "@/components/admin-icons";
import { AdminInlineNote, AdminResult, useAdminReporter } from "@/components/admin-message-strip";
import { useNewDraftId } from "@/components/use-new-draft-id";

type PollPickerRow = {
  id: string;
  category: string | null;
  question: string;
  order_index: number;
};

type DirectoryRecord = AdminUserRecord | PublicUserRecord;

type UserFormState = {
  email: string;
  password: string;
  fullName: string;
  handle: string;
  role: UserRole;
  status: UserStatus | PublicUserStatus;
  source: string;
  notes: string;
  isTester: boolean;
  testerPollId: string;
};

const emptyUserForm: UserFormState = {
  email: "",
  password: "",
  fullName: "",
  handle: "",
  role: "editor",
  status: "active",
  source: "manual",
  notes: "",
  isTester: false,
  testerPollId: ""
};

function createEmptyForm(directoryKind: "users" | "team"): UserFormState {
  return {
    ...emptyUserForm,
    status: "active",
    source: directoryKind === "team" ? "team" : "manual"
  };
}

function isPublicUserRecord(user: DirectoryRecord): user is PublicUserRecord {
  return "handle" in user;
}

function createFormFromUser(user: DirectoryRecord, directoryKind: "users" | "team"): UserFormState {
  return {
    email: user.email,
    password: "",
    fullName: user.fullName,
    handle: isPublicUserRecord(user) ? user.handle : "",
    role: "role" in user ? user.role : "viewer",
    status: user.status,
    source: directoryKind === "team" ? "team" : "manual",
    notes: user.notes,
    isTester: isPublicUserRecord(user) ? user.isTester : false,
    testerPollId: isPublicUserRecord(user) ? user.testerPollId ?? "" : ""
  };
}

function formatTimestamp(value: string) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

type SortDirection = "asc" | "desc";

type UserDirectorySortKey =
  | "user"
  | "status"
  | "lastSignIn"
  | "handle"
  | "pollsTaken"
  | "pointsEarned"
  | "createdAt";

type TeamDirectorySortKey = "user" | "role" | "status" | "lastSignIn" | "createdAt";

type DirectorySortKey = UserDirectorySortKey | TeamDirectorySortKey;

function getUserDisplayName(user: DirectoryRecord) {
  return user.fullName || "Unnamed user";
}

function getLastSignInTimestamp(user: DirectoryRecord) {
  if (isPublicUserRecord(user)) {
    if (!user.emailConfirmedAt || !user.lastSignInAt) {
      return 0;
    }

    const timestamp = new Date(user.lastSignInAt).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  if (!("lastSignInAt" in user) || !user.lastSignInAt) {
    return 0;
  }

  const timestamp = new Date(user.lastSignInAt).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function compareDirectoryUsers(
  left: DirectoryRecord,
  right: DirectoryRecord,
  sortKey: DirectorySortKey,
  sortDirection: SortDirection
) {
  let result = 0;

  switch (sortKey) {
    case "user": {
      const leftLabel = `${getUserDisplayName(left)} ${left.email}`.trim();
      const rightLabel = `${getUserDisplayName(right)} ${right.email}`.trim();
      result = leftLabel.localeCompare(rightLabel, undefined, { sensitivity: "base" });
      break;
    }
    case "role":
      result = ("role" in left ? left.role : "").localeCompare(
        "role" in right ? right.role : "",
        undefined,
        { sensitivity: "base" }
      );
      break;
    case "status":
      result = left.status.localeCompare(right.status, undefined, { sensitivity: "base" });
      break;
    case "lastSignIn":
      result = getLastSignInTimestamp(left) - getLastSignInTimestamp(right);
      break;
    case "handle":
      result = (isPublicUserRecord(left) ? left.handle : "").localeCompare(
        isPublicUserRecord(right) ? right.handle : "",
        undefined,
        { sensitivity: "base" }
      );
      break;
    case "pollsTaken":
      result = ("pollsTaken" in left ? left.pollsTaken : 0) - ("pollsTaken" in right ? right.pollsTaken : 0);
      break;
    case "pointsEarned":
      result =
        ("pointsEarned" in left ? left.pointsEarned : 0) -
        ("pointsEarned" in right ? right.pointsEarned : 0);
      break;
    case "createdAt":
      result = new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
      break;
  }

  return sortDirection === "asc" ? result : -result;
}

function userMatchesFilters(
  user: DirectoryRecord,
  filters: {
    userQuery: string;
    statusFilter: string;
    handleQuery: string;
    roleFilter: string;
  },
  directoryKind: "users" | "team"
) {
  const userQuery = filters.userQuery.trim().toLowerCase();

  if (userQuery) {
    const haystack = `${getUserDisplayName(user)} ${user.email}`.toLowerCase();

    if (!haystack.includes(userQuery)) {
      return false;
    }
  }

  if (filters.statusFilter && user.status !== filters.statusFilter) {
    return false;
  }

  if (directoryKind === "team" && filters.roleFilter && "role" in user && user.role !== filters.roleFilter) {
    return false;
  }

  const handleQuery = filters.handleQuery.trim().toLowerCase();

  if (directoryKind === "users" && handleQuery) {
    if (!isPublicUserRecord(user) || !user.handle.toLowerCase().includes(handleQuery)) {
      return false;
    }
  }

  return true;
}

function DirectoryTableSortButton({
  label,
  sortKey,
  activeSortKey,
  sortDirection,
  onSort
}: {
  label: string;
  sortKey: DirectorySortKey;
  activeSortKey: DirectorySortKey;
  sortDirection: SortDirection;
  onSort: (key: DirectorySortKey) => void;
}) {
  const isActive = activeSortKey === sortKey;
  const indicator = isActive ? (sortDirection === "asc" ? "▲" : "▼") : "↕";

  return (
    <button
      aria-sort={isActive ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
      className={`admin-table-sort-button${isActive ? " is-active" : ""}`}
      onClick={() => onSort(sortKey)}
      type="button"
    >
      <span>{label}</span>
      <span aria-hidden="true" className="admin-table-sort-indicator">
        {indicator}
      </span>
    </button>
  );
}

type AdminUsersWorkspaceProps = {
  apiPath?: string;
  directoryKind?: "users" | "team";
  pageTitle?: string;
  formTitleNew?: string;
  formTitleEdit?: string;
  introCopy?: string;
  newButtonLabel?: string;
  createButtonLabel?: string;
  directoryTitle?: string;
  emptyMessage?: string;
  initialSelectedUserId?: string;
};

export function AdminUsersWorkspace({
  apiPath = "/api/admin/users",
  directoryKind = "users",
  pageTitle = "Users",
  formTitleNew = "Register User",
  formTitleEdit = "Edit User",
  introCopy = "Manage registered player accounts, profile status, poll responses, and related end-user artifacts.",
  newButtonLabel = "New User",
  createButtonLabel = "Create User",
  directoryTitle = "All Users",
  emptyMessage = "No users yet: people who sign up or are added will be listed here.",
  initialSelectedUserId = ""
}: AdminUsersWorkspaceProps) {
  const [users, setUsers] = useState<DirectoryRecord[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const newUserId = useNewDraftId(selectedUserId);
  const [form, setForm] = useState<UserFormState>(() => createEmptyForm(directoryKind));
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [loadTrouble, setLoadTrouble] = useState<string | null>(null);
  const [testerPollsTrouble, setTesterPollsTrouble] = useState<string | null>(null);
  const reporter = useAdminReporter(`directory-${directoryKind}`);
  const [testerPollOptions, setTesterPollOptions] = useState<PollPickerRow[]>([]);
  const [isLoadingTesterPolls, setIsLoadingTesterPolls] = useState(false);
  const [sortKey, setSortKey] = useState<DirectorySortKey>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [filterUser, setFilterUser] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterHandle, setFilterHandle] = useState("");
  const [filterRole, setFilterRole] = useState("");

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId]
  );

  const hasActiveFilters = Boolean(
    filterUser.trim() ||
      filterStatus ||
      (directoryKind === "users" ? filterHandle.trim() : filterRole)
  );

  const filteredUsers = useMemo(
    () =>
      users.filter((user) =>
        userMatchesFilters(
          user,
          {
            userQuery: filterUser,
            statusFilter: filterStatus,
            handleQuery: filterHandle,
            roleFilter: filterRole
          },
          directoryKind
        )
      ),
    [directoryKind, filterHandle, filterRole, filterStatus, filterUser, users]
  );

  const sortedUsers = useMemo(
    () => [...filteredUsers].sort((left, right) => compareDirectoryUsers(left, right, sortKey, sortDirection)),
    [filteredUsers, sortDirection, sortKey]
  );

  function handleSort(nextKey: DirectorySortKey) {
    if (sortKey === nextKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === "createdAt" || nextKey === "lastSignIn" ? "desc" : "asc");
  }

  const loadUsers = useCallback(async function loadUsers() {
    setIsLoading(true);
    setLoadTrouble(null);

    try {
      const response = await fetch(apiPath, { cache: "no-store" });
      const data = (await response.json()) as { users?: DirectoryRecord[]; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load users.");
      }

      setUsers(data.users ?? []);
    } catch (loadError) {
      setLoadTrouble(loadError instanceof Error ? loadError.message : "Failed to load users.");
      setUsers([]);
    } finally {
      setIsLoading(false);
    }
  }, [apiPath]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  // Apply the deep-linked user once the loaded list contains it, and re-seed
  // the form when the selection changes — both adjusted during render
  // instead of setState-in-effect cascades.
  const [prevInitialSelection, setPrevInitialSelection] = useState({ initialSelectedUserId, isLoading, users });

  if (
    prevInitialSelection.initialSelectedUserId !== initialSelectedUserId ||
    prevInitialSelection.isLoading !== isLoading ||
    prevInitialSelection.users !== users
  ) {
    setPrevInitialSelection({ initialSelectedUserId, isLoading, users });
    const userId = initialSelectedUserId.trim();

    if (userId && !isLoading && users.some((user) => user.id === userId)) {
      setSelectedUserId(userId);
    }
  }

  const [prevFormSource, setPrevFormSource] = useState({ selectedUser, directoryKind });

  if (prevFormSource.selectedUser !== selectedUser || prevFormSource.directoryKind !== directoryKind) {
    setPrevFormSource({ selectedUser, directoryKind });
    setForm(selectedUser ? createFormFromUser(selectedUser, directoryKind) : createEmptyForm(directoryKind));
  }

  const loadTesterPollOptions = useCallback(async () => {
    setIsLoadingTesterPolls(true);
    setTesterPollsTrouble(null);

    try {
      const response = await fetch("/api/admin/polls/picker", { cache: "no-store" });
      const data = await readAdminJson<{ polls?: PollPickerRow[]; error?: string }>(
        response,
        "Failed to load polls."
      );

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load polls.");
      }

      setTesterPollOptions(data.polls ?? []);
    } catch (loadError) {
      setTesterPollsTrouble(loadError instanceof Error ? loadError.message : "Failed to load polls.");
      setTesterPollOptions([]);
    } finally {
      setIsLoadingTesterPolls(false);
    }
  }, []);

  useEffect(() => {
    if (directoryKind !== "users" || !selectedUserId || !form.isTester) {
      return;
    }

    void loadTesterPollOptions();
  }, [directoryKind, form.isTester, loadTesterPollOptions, selectedUserId]);

  function updateForm<K extends keyof UserFormState>(key: K, value: UserFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resetForm() {
    newUserId.renew();
    setSelectedUserId("");
    setForm(createEmptyForm(directoryKind));
  }

  async function handleSubmit() {
    const action = `save:${selectedUserId || newUserId.current()}`;
    setIsSaving(true);
    reporter.begin(action);

    try {
      const response = await fetch(
        selectedUserId ? `${apiPath}/${selectedUserId}` : apiPath,
        {
          method: selectedUserId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(form)
        }
      );

      const data = (await response.json()) as { user?: DirectoryRecord; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save user.");
      }

      reporter.success(action, `${selectedUserId ? "Updated" : "Created"} ${form.email}.`);
      newUserId.renew();
      await loadUsers();

      if (data.user?.id) {
        setSelectedUserId(data.user.id);
      } else if (!selectedUserId) {
        setSelectedUserId("");
        setForm(createEmptyForm(directoryKind));
      }
    } catch (saveError) {
      reporter.fail(action, `Could not ${selectedUserId ? "update" : "create"} ${form.email}: ${saveError instanceof Error ? saveError.message : "Failed to save user."}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleInvite(source?: DirectoryRecord) {
    const payload = source ? createFormFromUser(source, directoryKind) : form;

    const action = `invite:${source?.id || selectedUserId || `email-${payload.email.trim().toLowerCase()}`}`;
    setIsInviting(true);
    reporter.begin(action);

    try {
      const response = await fetch("/api/admin/team/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...payload,
          resend: Boolean(source)
        })
      });
      const data = (await response.json()) as { user?: DirectoryRecord; message?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to invite team member.");
      }

      reporter.success(action, data.message ?? `Invitation sent to ${payload.email}.`);
      await loadUsers();

      if (data.user?.id) {
        setSelectedUserId(data.user.id);
      }
    } catch (inviteError) {
      reporter.fail(action, `Could not invite ${payload.email}: ${inviteError instanceof Error ? inviteError.message : "Failed to invite team member."}`);
    } finally {
      setIsInviting(false);
    }
  }

  const { confirm, dialog } = useAdminConfirm();

  async function handleDelete(user: DirectoryRecord) {
    const isPlayer = directoryKind === "users";
    const confirmed = await confirm({
      title: `Delete ${user.email}?`,
      message: isPlayer
        ? "The player's poll responses and profile data are deleted with them. This cannot be undone."
        : "This cannot be undone.",
      confirmLabel: isPlayer ? "Delete Player" : "Delete Team Member",
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    const action = `delete:${user.id}`;
    setIsDeleting(true);
    reporter.begin(action);

    try {
      const response = await fetch(`${apiPath}/${user.id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete user.");
      }

      if (selectedUserId === user.id) {
        resetForm();
      }

      reporter.success(action, `Deleted ${user.email}.`);
      await loadUsers();
    } catch (deleteError) {
      reporter.fail(action, `Could not delete ${user.email}: ${deleteError instanceof Error ? deleteError.message : "Failed to delete user."}`);
    } finally {
      setIsDeleting(false);
    }
  }

  const userSummary = isLoading
    ? "Loading users..."
    : `${users.length} user${users.length === 1 ? "" : "s"} loaded`;

  return (
    <section className="admin-stack">
      {dialog}
      <section className="admin-section">
        <div className="admin-toolbar alphire-admin-title-row">
          <div>
            <h1 className="alphire-admin-title">{pageTitle}</h1>
            <p className="alphire-admin-title-line">
              {introCopy}
            </p>
          </div>
          <div className="admin-actions">
            <button className="btn btn-primary" onClick={resetForm} type="button">
              {newButtonLabel}
            </button>
            {directoryKind === "team" ? (
              <button className="btn" onClick={() => void handleInvite()} type="button" disabled={isInviting}>
                {isInviting ? "Inviting..." : "Invite Team Member"}
              </button>
            ) : null}
            <button
              className="btn btn-save"
              onClick={() => void handleSubmit()}
              type="button"
              disabled={isSaving}
            >
              {isSaving ? "Saving..." : selectedUserId ? "Save Changes" : createButtonLabel}
            </button>
          </div>
        </div>

        <h2 className="admin-section-heading">{selectedUserId ? formTitleEdit : formTitleNew}</h2>

        <div className="admin-form-grid">
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(event) => updateForm("email", event.target.value)}
              placeholder={directoryKind === "team" ? "team@normie.one" : "reader@example.com"}
            />
          </label>
          {directoryKind === "team" || selectedUserId === "" ? (
            <label className="field">
              <span>{selectedUserId ? "New password (optional)" : "Password"}</span>
              <input
                type="password"
                value={form.password}
                onChange={(event) => updateForm("password", event.target.value)}
                placeholder={selectedUserId ? "Leave blank to keep current password" : "At least 8 characters"}
              />
            </label>
          ) : null}
          <label className="field">
            <span>Full name</span>
            <input
              type="text"
              value={form.fullName}
              onChange={(event) => updateForm("fullName", event.target.value)}
              placeholder="Alex Normie"
            />
          </label>
          {directoryKind === "users" ? (
            <label className="field">
              <span>Handle</span>
              <input
                type="text"
                value={form.handle}
                onChange={(event) => updateForm("handle", event.target.value)}
                placeholder="normie_player"
              />
            </label>
          ) : (
            <label className="field">
              <span>Role</span>
              <select value={form.role} onChange={(event) => updateForm("role", event.target.value as UserRole)}>
                {TEAM_USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Status</span>
            <select
              value={form.status}
              onChange={(event) => updateForm("status", event.target.value as UserFormState["status"])}
            >
              {(directoryKind === "team" ? TEAM_USER_STATUSES : PUBLIC_USER_STATUSES).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          {directoryKind === "users" && selectedUserId ? (
            <>
              <label className="field">
                <span>Tester</span>
                <input
                  checked={form.isTester}
                  onChange={(event) => {
                    const isTester = event.target.checked;
                    setForm((current) => ({
                      ...current,
                      isTester,
                      testerPollId: isTester ? current.testerPollId : ""
                    }));
                  }}
                  type="checkbox"
                />
              </label>
              {form.isTester ? (
                <label className="field">
                  <span>Assigned Poll</span>
                  <select
                    value={form.testerPollId}
                    onChange={(event) => updateForm("testerPollId", event.target.value)}
                    disabled={isLoadingTesterPolls}
                  >
                    <option value="">
                      {isLoadingTesterPolls ? "Loading polls..." : "Select a poll"}
                    </option>
                    {form.testerPollId &&
                    !testerPollOptions.some((poll) => poll.id === form.testerPollId) ? (
                      <option value={form.testerPollId}>Current assignment</option>
                    ) : null}
                    {testerPollOptions.map((poll) => (
                      <option key={poll.id} value={poll.id}>
                        {poll.order_index}. {poll.question}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </>
          ) : null}
          {directoryKind === "team" ? (
            <label className="field admin-form-notes">
              <span>Notes</span>
              <textarea
                className="builder-textarea"
                value={form.notes}
                onChange={(event) => updateForm("notes", event.target.value)}
                placeholder="What this person is responsible for, access notes, etc."
              />
            </label>
          ) : null}
          {directoryKind === "users" && selectedUser && isPublicUserRecord(selectedUser) ? (
            <div className="field admin-form-notes">
              <span>Crypto Wallets</span>
              {selectedUser.cryptoWallets.length === 0 ? (
                <p className="page-copy admin-copy">No wallets yet: this person has not registered one.</p>
              ) : (
                <ul className="admin-crypto-wallet-list">
                  {selectedUser.cryptoWallets.map((wallet) => (
                    <li key={wallet}>
                      <code>{wallet}</code>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        <AdminResult reporter={reporter} working={isSaving ? "Saving user…" : isInviting ? "Sending invitation…" : isDeleting ? "Deleting user…" : null} />

        {loadTrouble ? <AdminInlineNote>{loadTrouble}</AdminInlineNote> : null}
        {testerPollsTrouble ? <AdminInlineNote>{testerPollsTrouble}</AdminInlineNote> : null}
      </section>

      <section className="admin-section">
        <div className="admin-toolbar">
          <div>
            <h2>{directoryTitle}</h2>
            <p className="page-copy admin-copy">{userSummary}</p>
          </div>
          <div className="admin-actions">
            <button className="btn" onClick={() => void loadUsers()} type="button" disabled={isLoading}>
              Refresh
            </button>
          </div>
        </div>

        <AdminFilterBar
          activeCount={[filterUser.trim(), filterStatus, directoryKind === "users" ? filterHandle.trim() : filterRole].filter(Boolean).length}
          onClear={() => {
            setFilterUser("");
            setFilterStatus("");
            setFilterHandle("");
            setFilterRole("");
          }}
          search={
<label className="field alphire-filter-search">
            <span>User</span>
            <input
              type="search"
              value={filterUser}
              onChange={(event) => setFilterUser(event.target.value)}
              placeholder="Filter by name or email"
            />
          </label>
          }
        >
{directoryKind === "users" ? (
            <label className="field">
              <span>Handle</span>
              <input
                type="search"
                value={filterHandle}
                onChange={(event) => setFilterHandle(event.target.value)}
                placeholder="Filter by handle"
              />
            </label>
          ) : (
            <label className="field">
              <span>Role</span>
              <select value={filterRole} onChange={(event) => setFilterRole(event.target.value)}>
                <option value="">All roles</option>
                {TEAM_USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
          )}
<label className="field">
            <span>Status</span>
            <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
              <option value="">All statuses</option>
              {(directoryKind === "team" ? TEAM_USER_STATUSES : PUBLIC_USER_STATUSES).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        </AdminFilterBar>
        {hasActiveFilters ? (
          <p className="admin-products-filter-summary">
            Showing {sortedUsers.length} of {users.length} {directoryKind === "users" ? "players" : "users"}
          </p>
        ) : null}

        <div className="table-shell">
          <table className="polls-table users-table">
            <thead>
              <tr>
                <th>
                  <DirectoryTableSortButton
                    activeSortKey={sortKey}
                    label="User"
                    onSort={handleSort}
                    sortDirection={sortDirection}
                    sortKey="user"
                  />
                </th>
                {directoryKind === "team" ? (
                  <th>
                    <DirectoryTableSortButton
                      activeSortKey={sortKey}
                      label="Role"
                      onSort={handleSort}
                      sortDirection={sortDirection}
                      sortKey="role"
                    />
                  </th>
                ) : null}
                <th>
                  <DirectoryTableSortButton
                    activeSortKey={sortKey}
                    label="Status"
                    onSort={handleSort}
                    sortDirection={sortDirection}
                    sortKey="status"
                  />
                </th>
                <th>
                  <DirectoryTableSortButton
                    activeSortKey={sortKey}
                    label="Last Sign-In"
                    onSort={handleSort}
                    sortDirection={sortDirection}
                    sortKey="lastSignIn"
                  />
                </th>
                {directoryKind === "users" ? (
                  <th>
                    <DirectoryTableSortButton
                      activeSortKey={sortKey}
                      label="Handle"
                      onSort={handleSort}
                      sortDirection={sortDirection}
                      sortKey="handle"
                    />
                  </th>
                ) : null}
                {directoryKind === "users" ? (
                  <th>
                    <DirectoryTableSortButton
                      activeSortKey={sortKey}
                      label="Polls"
                      onSort={handleSort}
                      sortDirection={sortDirection}
                      sortKey="pollsTaken"
                    />
                  </th>
                ) : null}
                {directoryKind === "users" ? (
                  <th>
                    <DirectoryTableSortButton
                      activeSortKey={sortKey}
                      label="Points"
                      onSort={handleSort}
                      sortDirection={sortDirection}
                      sortKey="pointsEarned"
                    />
                  </th>
                ) : null}
                <th>
                  <DirectoryTableSortButton
                    activeSortKey={sortKey}
                    label="Created"
                    onSort={handleSort}
                    sortDirection={sortDirection}
                    sortKey="createdAt"
                  />
                </th>
                <th className="crud-actions-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedUsers.map((user) => (
                <tr className={selectedUserId === user.id ? "is-selected-row" : undefined} key={user.id}>
                  <td>
                    <strong>{user.fullName || "Unnamed user"}</strong>
                    <div className="admin-table-subcopy">{user.email}</div>
                  </td>
                  {directoryKind === "team" && "role" in user ? <td>{user.role}</td> : null}
                  <td>{user.status}</td>
                  <td>
                    {directoryKind === "team" && "lastSignInAt" in user
                      ? formatTimestamp(user.lastSignInAt)
                      : isPublicUserRecord(user)
                        ? formatPlayerLastSignIn(user.lastSignInAt, user.emailConfirmedAt)
                        : ""}
                  </td>
                  {directoryKind === "users" && isPublicUserRecord(user) ? (
                    <td>@{user.handle}</td>
                  ) : null}
                  {directoryKind === "users" && "pollsTaken" in user ? <td>{user.pollsTaken}</td> : null}
                  {directoryKind === "users" && "pointsEarned" in user ? <td>{user.pointsEarned}</td> : null}
                  <td>{formatTimestamp(user.createdAt)}</td>
                  <td className="crud-actions-cell">
                    <div className="table-actions">
                      <button
                        className="btn btn-icon btn-sm"
                        onClick={() => setSelectedUserId(user.id)}
                        type="button"
                        aria-label="Edit user"
                        title="Edit"
                      >
                        <EditIcon />
                      </button>
                      {directoryKind === "team" && user.status === "invited" ? (
                        <button
                          className="btn btn-icon btn-sm"
                          onClick={() => void handleInvite(user)}
                          type="button"
                          disabled={isInviting}
                          aria-label="Resend invite"
                          title="Resend invite"
                        >
                          <ResendIcon />
                        </button>
                      ) : null}
                      <button
                        className="btn btn-icon btn-sm btn-danger"
                        onClick={() => void handleDelete(user)}
                        type="button"
                        disabled={isDeleting}
                        aria-label="Delete user"
                        title="Delete"
                      >
                        <DeleteIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sortedUsers.length === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={directoryKind === "users" ? 8 : 6}>
                    {loadTrouble
                      ? "The list could not be loaded, so it is not shown: see the note above."
                      : hasActiveFilters
                        ? "No users match the current filters: clear a filter to see more."
                        : emptyMessage}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
