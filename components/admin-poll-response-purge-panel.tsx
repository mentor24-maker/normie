"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { useState } from "react";
import { AdminResult, useAdminReporter } from "@/components/admin-message-strip";

export function AdminPollResponsePurgePanel() {
  const [isPurging, setIsPurging] = useState(false);
  const reporter = useAdminReporter("poll-purge");

  const { confirm, dialog } = useAdminConfirm();

  async function handlePurge() {
    const confirmed = await confirm({
      title: "Remove stale poll responses?",
      message:
        "Every saved answer and reaction that no longer belongs to a live published poll is removed. Player dashboard and leaderboard totals reset to match. This cannot be undone.",
      confirmLabel: "Remove Responses",
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    setIsPurging(true);
    reporter.begin();

    try {
      const response = await fetch("/api/admin/responses/purge-orphaned", { method: "POST" });
      const data = (await response.json()) as {
        deletedCount?: number;
        deletedResponseCount?: number;
        deletedReactionCount?: number;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to purge stale poll responses.");
      }

      reporter.success(
        null,
        `Removed ${data.deletedResponseCount ?? 0} stale answer row(s) and ${data.deletedReactionCount ?? 0} stale reaction row(s).`
      );
    } catch (purgeError) {
      reporter.fail(null, purgeError instanceof Error ? purgeError.message : "Failed to purge stale poll responses.");
    } finally {
      setIsPurging(false);
    }
  }

  return (
    <section className="admin-section admin-polls-purge-panel">
      {dialog}
      <div className="panel-label">Player Data Cleanup</div>
      <h2>Stale Poll Responses</h2>
      <p className="page-copy admin-copy">
        After deleting, hiding, or unpublishing polls, old answer and reaction rows can remain in the database and
        inflate player totals. This removes every player record that does not point at a currently published poll.
      </p>

      <AdminResult reporter={reporter} working={isPurging ? "Removing stale poll responses…" : null} />

      <button
        className="btn"
        disabled={isPurging}
        onClick={() => void handlePurge()}
        type="button"
      >
        {isPurging ? "Purging..." : "Purge Stale Responses"}
      </button>
    </section>
  );
}
