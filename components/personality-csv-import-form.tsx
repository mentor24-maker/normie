"use client";

import { FormEvent, useState } from "react";
import { AdminImportDiagnostics } from "@/components/admin-import-diagnostics";
import { AdminPollUploadFileInput } from "@/components/admin-poll-upload-file-input";
import { parseAdminJsonResponse } from "@/lib/admin-fetch";
import type { PersonalityImportDiagnostics } from "@/lib/personality-poll-csv-import";
import { AdminResult, useAdminReporter } from "@/components/admin-message-strip";

type PersonalityCsvImportFormProps = {
  endpoint: string;
  onImported?: () => Promise<void> | void;
};

type ImportResponse = {
  createdCount?: number;
  error?: string;
  diagnostics?: PersonalityImportDiagnostics & { createdCount?: number };
};

function formatDiagnostics(diagnostics: PersonalityImportDiagnostics | undefined) {
  if (!diagnostics) {
    return "";
  }

  return JSON.stringify(diagnostics, null, 2);
}

export function PersonalityCsvImportForm({ endpoint, onImported }: PersonalityCsvImportFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const reporter = useAdminReporter(`personality-csv-import:${endpoint}`);
  const [diagnostics, setDiagnostics] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file) {
      reporter.fail(null, "Choose a CSV file first.");
      setDiagnostics(null);
      return;
    }

    setIsSubmitting(true);
    setReport(null);
    reporter.begin();
    setDiagnostics(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData
      });

      const data = await parseAdminJsonResponse<ImportResponse>(response, "Import failed.");

      if (!response.ok) {
        if (data.diagnostics) {
          setDiagnostics(formatDiagnostics(data.diagnostics));
        }

        throw new Error(data.error ?? "Import failed.");
      }

      setDiagnostics(data.diagnostics ? formatDiagnostics(data.diagnostics) : null);
      setReport(`Imported ${data.createdCount ?? 0} poll row${data.createdCount === 1 ? "" : "s"} from ${file.name}.`);
      setFile(null);
      await onImported?.();
    } catch (submitError) {
      reporter.fail(null, `${file.name}: ${submitError instanceof Error ? submitError.message : "Import failed."}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="admin-poll-upload-form personality-import-form" onSubmit={handleSubmit}>
      <AdminPollUploadFileInput file={file} onFileChange={setFile} />
      <button
        className="submit-button admin-blog-add-button admin-poll-upload-submit btn btn-save"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Importing..." : "Upload CSV"}
      </button>

      <AdminResult reporter={reporter} working={isSubmitting ? `Importing ${file?.name ?? "the CSV file"}…` : null} />
      {report ? <p className="admin-import-report" role="status">{report}</p> : null}
      {diagnostics ? (
        <AdminImportDiagnostics diagnostics={diagnostics} onDismiss={() => setDiagnostics(null)} />
      ) : null}
    </form>
  );
}
