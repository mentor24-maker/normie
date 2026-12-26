"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { readAdminJson } from "@/lib/admin-fetch";
import type { AdminCryptoHolderRow, AdminCryptoHoldersSnapshot } from "@/lib/admin-crypto-holders";
import { NORMIE_TOKEN_SYMBOL } from "@/lib/normie-token";
import { sumWalletBalancesUsd } from "@/lib/normie-token-price";
import { formatNormieTokenAmount } from "@/lib/normie-wallet-balances";
import { buildNormieWalletSendUrl } from "@/lib/solana-wallet-links";
import { AdminInlineNote } from "@/components/admin-message-strip";
import { sortableText } from "@/lib/admin-table-sort";
import { AdminSortableHeading } from "@/components/admin-game/table-sort-button";
import { nextTableSort, sortTableRows, type TableSort } from "@/lib/admin-table-sort";

type HolderSortKey = "player" | "email" | "handle" | "wallet" | "held" | "usd";

const HOLDER_TABLE_COLUMNS: { key: HolderSortKey; label: string }[] = [
  { key: "player", label: "Player" },
  { key: "email", label: "Email" },
  { key: "handle", label: "Handle" },
  { key: "wallet", label: "Wallets Address" },
  { key: "held", label: `${NORMIE_TOKEN_SYMBOL} Held` },
  { key: "usd", label: "USD Value" }
];

function holderSortValue(row: AdminCryptoHolderRow, key: HolderSortKey): string | number | null {
  switch (key) {
    case "player":
      return row.fullName;
    case "email":
      return sortableText(row.email);
    case "handle":
      return row.handle && row.handle !== "—" ? row.handle : null;
    case "wallet":
      return row.walletAddress;
    case "held":
      return row.error ? null : Number(row.amountRaw);
    case "usd": {
      const dollars = Number((row.amountUsdFormatted ?? "").replace(/[^0-9.]/g, ""));
      return row.error || row.amountUsdFormatted === null || Number.isNaN(dollars) ? null : dollars;
    }
  }
}

function formatTimestamp(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

export function AdminCryptoHoldersWorkspace() {
  const [snapshot, setSnapshot] = useState<AdminCryptoHoldersSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [holderSort, setHolderSort] = useState<TableSort<HolderSortKey>>(null);

  // Fetch worker with no synchronous setState (see refreshHolders for the
  // event-handler entry point).
  const loadHolders = useCallback(async (refresh = false) => {
    try {
      const url = refresh ? "/api/admin/crypto/holders?refresh=1" : "/api/admin/crypto/holders";
      const response = await fetch(url, { cache: "no-store" });
      const data = await readAdminJson<{ data?: AdminCryptoHoldersSnapshot }>(
        response,
        "Crypto holders could not be loaded."
      );

      setSnapshot(data.data ?? null);
    } catch (loadError) {
      setSnapshot(null);
      setError(loadError instanceof Error ? loadError.message : "Crypto holders could not be loaded.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshHolders = useCallback(
    (refresh = false) => {
      setIsLoading(true);
      setError(null);
      return loadHolders(refresh);
    },
    [loadHolders]
  );

  useEffect(() => {
    void loadHolders(false);
  }, [loadHolders]);

  const summary = snapshot
    ? `${snapshot.playerCount} player${snapshot.playerCount === 1 ? "" : "s"}, ${snapshot.walletCount} registered wallet${snapshot.walletCount === 1 ? "" : "s"}`
    : isLoading
      ? "Loading holders..."
      : "No holder data loaded";

  const totals = useMemo(() => {
    if (!snapshot?.rows.length) {
      return { normieTotal: "0", usdTotal: null as string | null };
    }

    const totalRaw = snapshot.rows.reduce((sum, row) => {
      if (row.error) {
        return sum;
      }

      return sum + BigInt(row.amountRaw.replace(/\D/g, "") || "0");
    }, BigInt(0));

    const normieTotal = formatNormieTokenAmount(totalRaw.toString(), snapshot.decimals);
    const walletRows = snapshot.rows.map((row) => ({
      address: row.walletAddress,
      amountRaw: row.amountRaw,
      amountFormatted: row.amountFormatted,
      amountUsdFormatted: row.amountUsdFormatted,
      error: row.error
    }));
    const usdTotal = sumWalletBalancesUsd(walletRows, snapshot.tokenPriceUsd, snapshot.decimals);

    return { normieTotal, usdTotal };
  }, [snapshot]);

  return (
    <section className="admin-stack">
      <section className="admin-section">
        <div className="admin-toolbar alphire-admin-title-row">
          <div>
            <h1 className="alphire-admin-title">Crypto</h1>
            <p className="alphire-admin-title-line">{summary}</p>
          </div>
          <div className="admin-actions">
            <button
              className="btn"
              disabled={isLoading}
              onClick={() => void refreshHolders(true)}
              type="button"
            >
              {isLoading ? "Refreshing..." : "Refresh Balances"}
            </button>
          </div>
        </div>

        {snapshot?.fetchedAt ? (
          <p className="page-copy admin-copy admin-crypto-holders-meta">
            Balances as of {formatTimestamp(snapshot.fetchedAt)}
            {snapshot.tokenPriceUsd
              ? ` — ${NORMIE_TOKEN_SYMBOL} price ${snapshot.tokenPriceUsd.toLocaleString("en-US", {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 8
                })} via ${snapshot.tokenPriceSource === "jupiter" ? "Jupiter" : "Dexscreener"}`
              : null}
            {snapshot.priceDiagnostics.hint ? ` — ${snapshot.priceDiagnostics.hint}` : null}
            {!snapshot.configured ? ` — ${snapshot.rpcDiagnostics.hint ?? "Solana RPC is not configured."}` : null}
          </p>
        ) : null}

        {error ? <AdminInlineNote>{error}</AdminInlineNote> : null}
      </section>

      <section className="admin-section">
        <div className="table-shell">
          <table className="polls-table admin-crypto-holders-table">
            <thead>
              <tr>
                {HOLDER_TABLE_COLUMNS.map((column) => (
                  <AdminSortableHeading
                    activeSortKey={holderSort?.key ?? null}
                    key={column.key}
                    label={column.label}
                    onSort={(key) => setHolderSort((current) => nextTableSort(current, key))}
                    sortDirection={holderSort?.direction ?? "asc"}
                    sortKey={column.key}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortTableRows(snapshot?.rows ?? [], holderSort, holderSortValue).map((row) => (
                <AdminCryptoHolderTableRow key={`${row.userId}-${row.walletAddress || "none"}`} row={row} />
              ))}
              {!isLoading && (snapshot?.rows.length ?? 0) === 0 ? (
                <tr>
                  <td className="empty-cell" colSpan={6}>
                    {error
                      ? "The list could not be loaded, so it is not shown: see the note above."
                      : "No wallets yet: players who register a wallet will be listed here."}
                  </td>
                </tr>
              ) : null}
            </tbody>
            {(snapshot?.rows.length ?? 0) > 0 ? (
              <tfoot>
                <tr className="admin-crypto-holders-table-foot">
                  <td colSpan={4}>
                    <strong>Total Registered Wallets</strong>
                  </td>
                  <td>
                    <strong>{totals.normieTotal}</strong>
                  </td>
                  <td>
                    <strong>{totals.usdTotal ?? "—"}</strong>
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </section>
    </section>
  );
}

function AdminCryptoHolderTableRow({ row }: { row: AdminCryptoHolderRow }) {
  const balanceLabel = row.error ? "Unavailable" : row.amountFormatted;
  const usdLabel = row.error ? "Unavailable" : row.amountUsdFormatted ?? "—";
  const profileHref = `/admin/users?user=${encodeURIComponent(row.userId)}`;
  const sendHref = buildNormieWalletSendUrl(row.walletAddress);

  return (
    <tr>
      <td>
        <Link className="admin-crypto-holder-name-link" href={profileHref}>
          <strong>{row.fullName}</strong>
        </Link>
      </td>
      <td>{row.email}</td>
      <td>{row.handle && row.handle !== "—" ? `@${row.handle}` : "—"}</td>
      <td>
        <a
          className="admin-crypto-wallet-send-link"
          href={sendHref}
          rel="noopener noreferrer"
          title={`Send ${NORMIE_TOKEN_SYMBOL} in Phantom, Solflare, or another Solana wallet`}
        >
          <code className="admin-crypto-wallet-address">{row.walletAddress}</code>
        </a>
      </td>
      <td title={row.error}>{balanceLabel}</td>
      <td title={row.error}>{usdLabel}</td>
    </tr>
  );
}
