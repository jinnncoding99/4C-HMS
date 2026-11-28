// components/billing/BillBalanceSummaryModal.tsx
"use client";

import React, { useMemo, useState } from "react";
import { X, FileText, Copy, Check, Users, User, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export interface BillShareRow {
  billId: string;
  billTitle: string;
  billingPeriod?: string;
  memberId: string | null;
  memberName: string;
  shareDue: number;
  paidAmount: number;
  status?: string;
}

export interface MemberOption {
  id: string;
  name: string;
}

interface BillBalanceSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  currentUserId: string | null;
  members: MemberOption[];
  rows: BillShareRow[];
}

const toNum = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const formatPeso = (amount: number) =>
  `₱${toNum(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const BillBalanceSummaryModal: React.FC<BillBalanceSummaryModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  currentUserId,
  members,
  rows,
}) => {
  // "self" for normal users; admins can switch to "self" | "all" | <memberId>
  const [selectedTarget, setSelectedTarget] = useState<string>("self");
  const [selectedPeriod, setSelectedPeriod] = useState<string>("all");
  const [copied, setCopied] = useState(false);

  const effectiveTarget = !isAdmin ? "self" : selectedTarget;

  // Unique billing periods available across rows
  const periodOptions = useMemo(() => {
    const periods = new Set<string>();
    for (const r of rows) {
      if (r.billingPeriod && r.billingPeriod.trim() && r.billingPeriod !== "—") {
        periods.add(r.billingPeriod.trim());
      }
    }
    return Array.from(periods);
  }, [rows]);

  // Filter by target (self / all / specific member) AND billing period
  const filteredRows = useMemo(() => {
    const targetFiltered =
      effectiveTarget === "all"
        ? rows
        : rows.filter((r) => {
            const targetId =
              effectiveTarget === "self" ? currentUserId : effectiveTarget;
            if (!targetId) return false;
            return r.memberId === String(targetId);
          });

    if (selectedPeriod === "all") {
      return targetFiltered;
    }

    return targetFiltered.filter(
      (r) => (r.billingPeriod || "—") === selectedPeriod
    );
  }, [rows, effectiveTarget, currentUserId, selectedPeriod]);

  const summary = useMemo(() => {
    let totalShare = 0;
    let totalPaid = 0;

    for (const r of filteredRows) {
      totalShare += toNum(r.shareDue);
      totalPaid += toNum(r.paidAmount);
    }

    const totalRemaining = Math.max(0, totalShare - totalPaid);
    return { totalShare, totalPaid, totalRemaining };
  }, [filteredRows]);

  // Grouped per-member totals when Admin selects "All Members"
  const perMemberTotals = useMemo(() => {
    if (effectiveTarget !== "all") return [];

    const map = new Map<
      string,
      {
        memberId: string;
        memberName: string;
        share: number;
        paid: number;
        remaining: number;
      }
    >();

    for (const r of filteredRows) {
      const key = r.memberId || `unassigned-${r.memberName}`;
      const existing = map.get(key) || {
        memberId: r.memberId || key,
        memberName: r.memberName || "No longer available",
        share: 0,
        paid: 0,
        remaining: 0,
      };
      existing.share += toNum(r.shareDue);
      existing.paid += toNum(r.paidAmount);
      existing.remaining = Math.max(0, existing.share - existing.paid);
      map.set(key, existing);
    }

    return Array.from(map.values());
  }, [filteredRows, effectiveTarget]);

  const headingLabel = useMemo(() => {
    const base =
      effectiveTarget === "all"
        ? "All Members — Balance Across All Bills"
        : effectiveTarget === "self"
        ? "My Balance Across All Bills"
        : `${
            members.find((m) => m.id === effectiveTarget)?.name ||
            "Selected Member"
          } — Balance Across All Bills`;

    return selectedPeriod !== "all" ? `${base} (${selectedPeriod})` : base;
  }, [effectiveTarget, members, selectedPeriod]);

  const handleCopySummary = async () => {
    const lines = [headingLabel, "----------------------------------------"];

    if (effectiveTarget === "all") {
      for (const m of perMemberTotals) {
        lines.push(
          `${m.memberName}: Share ${formatPeso(m.share)} | Paid ${formatPeso(
            m.paid
          )} | Remaining ${formatPeso(m.remaining)}`
        );
      }
    } else {
      for (const r of filteredRows) {
        const bal = Math.max(0, toNum(r.shareDue) - toNum(r.paidAmount));
        const periodPart =
          r.billingPeriod && r.billingPeriod !== "—"
            ? ` (${r.billingPeriod})`
            : "";
        lines.push(
          `${r.billTitle}${periodPart}: Share ${formatPeso(
            r.shareDue
          )} | Paid ${formatPeso(r.paidAmount)} | Remaining ${formatPeso(bal)}`
        );
      }
    }

    lines.push("----------------------------------------");
    lines.push(`Total Share: ${formatPeso(summary.totalShare)}`);
    lines.push(`Total Paid: ${formatPeso(summary.totalPaid)}`);
    lines.push(`Total Remaining Balance: ${formatPeso(summary.totalRemaining)}`);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      toast.success("Balance summary copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy summary.");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[9999]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#4B49AC]/10 text-[#4B49AC] flex items-center justify-center">
              <FileText size={18} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                All Bills Balance Summary
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {headingLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Controls: Member / Role Selector + Billing Period Filter */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700">
            {isAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTarget("self")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    selectedTarget === "self"
                      ? "bg-[#4B49AC] text-white"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <User size={13} />
                  My Balance
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTarget("all")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    selectedTarget === "all"
                      ? "bg-[#4B49AC] text-white"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Users size={13} />
                  All Members
                </button>

                <div className="flex items-center gap-2 ml-0 sm:ml-1">
                  <label
                    htmlFor="member-summary-select"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0"
                  >
                    Member:
                  </label>
                  <select
                    id="member-summary-select"
                    value={
                      selectedTarget !== "self" && selectedTarget !== "all"
                        ? selectedTarget
                        : ""
                    }
                    onChange={(e) => {
                      if (e.target.value) setSelectedTarget(e.target.value);
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
                  >
                    <option value="" disabled>
                      Choose a member...
                    </option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Showing your shares across all bills
              </div>
            )}

            {/* Billing Period Filter */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="billing-period-select"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 shrink-0"
              >
                <Calendar size={13} className="text-[#4B49AC]" />
                Billing Period:
              </label>
              <select
                id="billing-period-select"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
              >
                <option value="all">All Periods</option>
                {periodOptions.map((period) => (
                  <option key={period} value={period}>
                    {period}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Totals Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Total Share
              </p>
              <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {formatPeso(summary.totalShare)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Total Paid
              </p>
              <p className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatPeso(summary.totalPaid)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Remaining Balance
              </p>
              <p className="text-base sm:text-lg font-extrabold text-[#4B49AC] dark:text-indigo-400 mt-0.5">
                {formatPeso(summary.totalRemaining)}
              </p>
            </div>
          </div>

          {/* Table View */}
          {effectiveTarget === "all" ? (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Member</th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Total Share
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Paid
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Remaining Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {perMemberTotals.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-slate-500"
                      >
                        No bill shares found for this selection.
                      </td>
                    </tr>
                  ) : (
                    perMemberTotals.map((m) => (
                      <tr
                        key={m.memberId}
                        className="text-slate-800 dark:text-slate-200"
                      >
                        <td className="py-2.5 px-4 font-semibold">
                          {m.memberName}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {formatPeso(m.share)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-medium">
                          {formatPeso(m.paid)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-[#4B49AC] dark:text-indigo-400">
                          {formatPeso(m.remaining)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Bill</th>
                    <th className="py-2.5 px-4 font-semibold">Billing Period</th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Share Due
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Paid
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Remaining Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-slate-500"
                      >
                        No bill shares found for this selection.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((r, idx) => {
                      const remaining = Math.max(
                        0,
                        toNum(r.shareDue) - toNum(r.paidAmount)
                      );
                      return (
                        <tr
                          key={`${r.billId}-${r.memberId ?? idx}`}
                          className="text-slate-800 dark:text-slate-200"
                        >
                          <td className="py-2.5 px-4 font-semibold">
                            {r.billTitle}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {r.billingPeriod || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {formatPeso(r.shareDue)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-medium">
                            {formatPeso(r.paidAmount)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-[#4B49AC] dark:text-indigo-400">
                            {formatPeso(remaining)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopySummary}
            className="rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy Summary"}
          </Button>

          <Button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#4B49AC] hover:bg-[#403e96] text-white text-xs font-semibold px-4 cursor-pointer"
          >
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};