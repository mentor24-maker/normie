"use client";

import { useAdminConfirm } from "@/components/admin-confirm-dialog";
import { useEffect, useState } from "react";
import { AdminInlineNote, AdminResult, useAdminReporter } from "@/components/admin-message-strip";

type RepairCandidate = {
  id: string;
  orderIndex: number;
  currentQuestion: string;
  derivedCategory: string;
  derivedQuestion: string;
  currentOptionCount: number;
  remainingOptionCount: number;
};

export function AdminPollRepairPanel({ onRepaired }: { onRepaired?: () => Promise<void> | void }) {
  const [candidates, setCandidates] = useState<RepairCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRepairing, setIsRepairing] = useState(false);
  const reporter = useAdminReporter("poll-repair");
  // Once a repair has been tried the panel stays on the page, so its result is read next to it.
  const [hasTried, setHasTried] = useState(false);
  const [loadTrouble, setLoadTrouble] = useState<string | null>(null);

  // Fetch worker with no synchronous setState: the mount effect can call it
  // directly (isLoading starts true), event handlers go through
  // refreshCandidates so they still flip the loading state.
  async function loadCandidates() {
    try {
      const response = await fetch("/api/admin/polls/repair", { cache: "no-store" });
      const data = (await response.json()) as { candidates?: RepairCandidate[]; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to inspect legacy poll structure.");
      }

      setCandidates(data.candidates ?? []);
      setLoadTrouble(null);
    } catch (loadError) {
      setLoadTrouble(
        loadError instanceof Error ? loadError.message : "Failed to inspect legacy poll structure."
      );
      setCandidates([]);
    } finally {
      setIsLoading(false);
    }
  }

  function refreshCandidates() {
    setIsLoading(true);
    setLoadTrouble(null);
    return loadCandidates();
  }

  useEffect(() => {
    void loadCandidates();
  }, []);

  const { confirm, dialog } = useAdminConfirm();

  async function handleRepair() {
    const confirmed = await confirm({
      title: `Repair ${candidates.length} legacy poll row(s)?`,
      message:
        "For each one, the current poll question moves into the category, the first option becomes the question, and that option is dropped from the answers.",
      confirmLabel: "Repair Polls",
      tone: "choice"
    });

    if (!confirmed) {
      return;
    }

    setIsRepairing(true);
    setHasTried(true);
    reporter.begin();

    try {
      const response = await fetch("/api/admin/polls/repair", { method: "POST" });
      const data = (await response.json()) as { repairedCount?: number; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to repair legacy poll structure.");
      }

      reporter.success(null, `Repaired ${data.repairedCount ?? 0} poll row(s).`);
      await refreshCandidates();
      await onRepaired?.();
    } catch (repairError) {
      reporter.fail(null, repairError instanceof Error ? repairError.message : "Failed to repair legacy poll structure.");
    } finally {
      setIsRepairing(false);
    }
  }

  if (isLoading && candidates.length === 0 && !hasTried && !loadTrouble) {
    return null;
  }

  if (candidates.length === 0 && !hasTried && !loadTrouble) {
    return null;
  }

  return (
    <section className="admin-section">
      <div className="panel-label">Legacy Data Check</div>
      {dialog}
      <h2>Poll structure repair</h2>
      <p className="page-copy admin-copy">
        The intended model is a linked poll category, with the actual prompt in
        `polls.question`, and only answer choices in `poll_options`. This tool detects the older
        malformed shape where the category landed in `question` and the real prompt became the first
        option.
      </p>

      <AdminResult reporter={reporter} working={isRepairing ? "Repairing polls…" : null} />
      {loadTrouble ? <AdminInlineNote>{loadTrouble}</AdminInlineNote> : null}

      {candidates.length > 0 ? (
        <>
          <div className="admin-actions">
            <button className="btn" onClick={() => void refreshCandidates()} type="button" disabled={isLoading}>
              Refresh Check
            </button>
            <button className="btn btn-save" onClick={() => void handleRepair()} type="button" disabled={isRepairing}>
              {isRepairing ? "Repairing..." : `Repair ${candidates.length} Polls`}
            </button>
          </div>
          <div className="table-shell">
            <table className="polls-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Current `question`</th>
                  <th>Derived category</th>
                  <th>Derived real question</th>
                  <th>Answers after repair</th>
                </tr>
              </thead>
              <tbody>
                {candidates.slice(0, 12).map((candidate) => (
                  <tr key={candidate.id}>
                    <td>{candidate.orderIndex}</td>
                    <td>{candidate.currentQuestion}</td>
                    <td>{candidate.derivedCategory}</td>
                    <td>{candidate.derivedQuestion}</td>
                    <td>{candidate.remainingOptionCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}
