// components/billing/BillSummary.tsx
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  FileText,
  Clock,
  Wallet,
  CheckCircle2,
  X,
  Download,
  Eye,
  ArrowLeft,
  SlidersHorizontal,
  Users,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';

import { UnifiedDashboardCard } from '@/components/dashboard/UnifiedDashboardCard';
import { AddBillDialog, EditBillModal } from './BillModals';
import PaymentModal from '@/components/dashboard/PaymentModal';

const toNum = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const formatPeso = (amount: number) =>
  `₱${toNum(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatBillingPeriod = (bill: any, shares: any[] = []): string => {
  if (!bill || typeof bill !== 'object') return '—';

  const validDays = (shares || [])
    .map((b: any) => Number(b.daysPresent ?? b.days_present))
    .filter((d: number) => !isNaN(d) && d > 0);

  const totalDays =
    validDays.length > 0
      ? Math.max(...validDays)
      : Number(bill.total_members) > 0
      ? 30
      : 31;

  const start =
    bill.billing_period_start ??
    bill.start_date ??
    bill.period_start ??
    bill.billing_start;

  const end =
    bill.billing_period_end ??
    bill.end_date ??
    bill.period_end ??
    bill.billing_end;

  if (start && end) {
    return `${start} to ${end} (${totalDays} Days)`;
  }
  if (typeof bill.billing_period === 'string' && bill.billing_period.trim()) {
    return bill.billing_period.trim();
  }
  if (start) {
    return `From ${start} (${totalDays} Days)`;
  }
  if (end) {
    return `Until ${end} (${totalDays} Days)`;
  }

  return '—';
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

export const BillSummary = ({
  userRole,
  currentUserId,
  userId,
  profiles,
  bills,
  billSharesMap,
  userPaymentRequests,
  isMounted,
  fetchData,
  deleteBill,
}: {
  userRole?: string;
  currentUserId?: string;
  userId?: string;
  profiles: any[];
  bills: any[];
  billSharesMap: Record<string, any[]>;
  userPaymentRequests: any[];
  isMounted: boolean;
  fetchData: () => void;
  deleteBill: (id: string) => void;
}) => {
  const supabase = createClient();
  const [isOpen, setIsOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string>('self');
  const [selectedDescription, setSelectedDescription] = useState<string>('all');
  const [markingPaidKey, setMarkingPaidKey] = useState<string | null>(null);
  const [expandedBills, setExpandedBills] = useState<Record<string, boolean>>({});

  // Report Customization & Preview States
  const [isReportMode, setIsReportMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customNotes, setCustomNotes] = useState(
    'Please settle your remaining balance on or before the due date.'
  );
  const [includePeriod, setIncludePeriod] = useState(true);
  const [includeShareDue, setIncludeShareDue] = useState(true);
  const [includeRemaining, setIncludeRemaining] = useState(true);
  const [includeTotals, setIncludeTotals] = useState(true);

  // Payment Modal States
  const [selectedBillForPay, setSelectedBillForPay] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [isDirectSettlement, setIsDirectSettlement] = useState<boolean>(false);

  const [editingBill, setEditingBill] = useState<any>(null);

  const isAdmin = userRole?.toLowerCase() === 'admin';
  const activeUserId = currentUserId || userId || (profiles.length > 0 ? profiles[0]?.id : null);
  const currentProfile = profiles.find((p: any) => p.id === activeUserId);
  const isDanz = currentProfile?.username?.toLowerCase() === 'danz';

  const receiverProfile =
    profiles.find((p: any) => p.id === selectedBillForPay?.payment_receiver_id) ||
    profiles.find((p: any) => p.role?.toLowerCase() === 'admin') ||
    null;

  useEffect(() => {
    const handleDataRefresh = () => {
      if (fetchData) fetchData();
    };

    window.addEventListener('billing-updated', handleDataRefresh);
    window.addEventListener('transaction-updated', handleDataRefresh);

    const channel = supabase
      .channel('bill-summary-notifications-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => {
          if (fetchData) fetchData();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('billing-updated', handleDataRefresh);
      window.removeEventListener('transaction-updated', handleDataRefresh);
      supabase.removeChannel(channel);
    };
  }, [fetchData, supabase]);

  const toggleExpand = (id: string) => {
    setExpandedBills((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenPayModal = (bill: any, amount: number) => {
    setSelectedBillForPay(bill);
    setPaymentAmount(amount);
    setIsDirectSettlement(false);
  };

  const handleOpenSettleModal = (bill: any, amount: number) => {
    setSelectedBillForPay(bill);
    setPaymentAmount(amount);
    setIsDirectSettlement(true);
  };

  const handleMarkAsSettled = async (billId: string) => {
    try {
      const { error } = await supabase
        .from('bills')
        .update({ status: 'settled', is_paid: true })
        .eq('id', billId);

      if (error) {
        console.error('Error marking bill as settled:', error);
        return;
      }

      window.dispatchEvent(new Event('billing-updated'));
      if (fetchData) fetchData();
    } catch (err) {
      console.error('Unexpected error marking bill as settled:', err);
    }
  };

  const handleAdminMarkSharePaid = async (row: {
    billId: string;
    billTitle: string;
    memberId: string | null;
    memberName: string;
    shareId: string | null;
    shareDue: number;
  }) => {
    if (!isAdmin) return;

    const rowKey = `${row.billId}-${row.shareId || row.memberId || row.memberName}`;
    setMarkingPaidKey(rowKey);

    try {
      let updateQuery = supabase.from('bill_shares').update({
        status: 'paid',
        paid_amount: row.shareDue,
      });

      if (row.shareId) {
        updateQuery = updateQuery.eq('id', row.shareId);
      } else if (row.memberId) {
        updateQuery = updateQuery
          .eq('bill_id', row.billId)
          .eq('boarder_id', row.memberId);
      } else {
        toast.error('Unable to identify share record to update.');
        setMarkingPaidKey(null);
        return;
      }

      const { error } = await updateQuery;
      if (error) {
        console.error('Error marking member share as paid:', error);
        toast.error(`Failed to mark ${row.memberName}'s share as paid.`);
        setMarkingPaidKey(null);
        return;
      }

      const currentShares = billSharesMap[row.billId] || [];
      const updatedShares = currentShares.map((s: any) => {
        const isTargetShare =
          (row.shareId && String(s.id) === String(row.shareId)) ||
          (!row.shareId &&
            row.memberId &&
            String(s.boarder_id ?? s.user_id ?? s.id) === String(row.memberId));
        return isTargetShare ? { ...s, status: 'paid' } : s;
      });

      const allPaid =
        updatedShares.length > 0 &&
        updatedShares.every((s: any) => s.status === 'paid' || s.isPaid || s.is_paid);

      if (allPaid) {
        await supabase
          .from('bills')
          .update({ status: 'paid', is_paid: true })
          .eq('id', row.billId);
      }

      toast.success(`Marked ${row.memberName}'s ${row.billTitle} share as paid.`);
      window.dispatchEvent(new Event('billing-updated'));
      if (fetchData) fetchData();
    } catch (err) {
      console.error('Unexpected error marking member share as paid:', err);
      toast.error('Unexpected error updating payment status.');
    } finally {
      setMarkingPaidKey(null);
    }
  };

  const hasBills = Array.isArray(bills) && bills.length > 0;

  const displayBills = (!hasBills ? [] : bills).filter((bill: any) => {
    const breakdown = billSharesMap[bill.id] || [];
    const allSharesPaid = breakdown.length > 0 && breakdown.every((b: any) => b.status === 'paid');
    const isBillPaid = bill.is_paid || bill.status === 'paid' || allSharesPaid;
    return !isBillPaid;
  });

  const hasActiveBills = displayBills.length;
  const activeBillsCount = displayBills.length;

  const totalPendingCollection = !hasActiveBills
    ? 0
    : displayBills.reduce((acc, bill) => {
        const breakdown = billSharesMap[bill.id] || [];
        const totalAmount = Number(bill.total_amount || bill.amount || 0);
        const collected = breakdown.reduce(
          (sum: number, b: any) =>
            sum + (b.status === 'paid' ? Number(b.paid_amount || b.shared_amount || 0) : 0),
          0
        );
        return acc + Math.max(0, totalAmount - collected);
      }, 0);

  const totalCollected = !hasActiveBills
    ? 0
    : bills.reduce((acc, bill) => {
        const breakdown = billSharesMap[bill.id] || [];
        const collected = breakdown.reduce(
          (sum: number, b: any) =>
            sum + (b.status === 'paid' ? Number(b.paid_amount || b.shared_amount || 0) : 0),
          0
        );
        return acc + collected;
      }, 0);

  const totalDue = !hasActiveBills
    ? 0
    : bills.reduce((acc: number, bill: any) => {
        const breakdown = billSharesMap[bill.id] || [];
        const allSharesPaid = breakdown.length > 0 && breakdown.every((b: any) => b.status === 'paid');
        if (bill.is_paid || bill.status === 'paid' || allSharesPaid) return acc;

        const myBreakdown = breakdown.find(
          (item: any) => item.id === activeUserId || item.boarder_id === activeUserId
        );
        const isPaymentReceiver = bill.payment_receiver_id === activeUserId;

        if (!myBreakdown) return acc;

        const baseShare = Number(myBreakdown.shared_amount ?? myBreakdown.shareDue ?? 0);
        const myPaidAmount = Number(myBreakdown.paid_amount ?? 0);

        const userShareDue = Math.max(0, baseShare - myPaidAmount);
        const isMySharePaid =
          myBreakdown.status === 'paid' || (isPaymentReceiver ? false : userShareDue <= 0);

        return acc + (!isMySharePaid ? userShareDue : 0);
      }, 0);

  // Build unpaid balance rows across all bills for the Balance Summary modal
  const summaryRows = useMemo(() => {
    if (!Array.isArray(bills)) return [];
    return bills.flatMap((bill: any) => {
      const shares = billSharesMap[bill.id] || [];
      const allSharesPaid = shares.length > 0 && shares.every((b: any) => b.status === 'paid');
      if (bill.is_paid || bill.status === 'paid' || allSharesPaid) return [];

      const billTitle = bill.description || bill.title || bill.name || 'Untitled Bill';
      const billingPeriod = formatBillingPeriod(bill, shares);

      return shares
        .map((share: any) => {
          const hasExplicitBoarderOrUser = Boolean(share.boarder_id || share.user_id);
          const memberId = share.boarder_id ?? share.user_id ?? share.id ?? null;
          const shareId = hasExplicitBoarderOrUser && share.id ? String(share.id) : null;
          const matchedProfile = profiles.find((p: any) => p.id === memberId);
          const memberName =
            share.member_display_name ||
            share.username ||
            matchedProfile?.username ||
            'No longer available';

          const shareDue = toNum(share.shared_amount ?? share.shareDue ?? share.amount ?? 0);
          const paidAmount = toNum(share.paid_amount ?? share.paidAmount ?? 0);
          const remaining = Math.max(0, shareDue - paidAmount);
          const isPaid = share.status === 'paid' || share.isPaid || share.is_paid || remaining <= 0;

          if (isPaid || remaining <= 0) return null;

          return {
            billId: String(bill.id),
            billTitle,
            billingPeriod,
            shareId,
            memberId: memberId ? String(memberId) : null,
            memberName,
            shareDue,
            remaining,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);
    });
  }, [bills, billSharesMap, profiles]);

  const descriptionOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const r of summaryRows) {
      if (r.billTitle) unique.add(r.billTitle);
    }
    return Array.from(unique);
  }, [summaryRows]);

  const memberOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of profiles || []) {
      if (p?.id && p.id !== '00000000-0000-0000-0000-000000000000') {
        map.set(String(p.id), p.username || p.name || 'Member');
      }
    }
    for (const r of summaryRows) {
      if (r.memberId && !map.has(r.memberId)) {
        map.set(r.memberId, r.memberName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [profiles, summaryRows]);

  const effectiveTarget = !isAdmin ? 'self' : selectedTarget;

  const filteredSummaryRows = useMemo(() => {
    let rows = summaryRows;

    if (effectiveTarget === 'all') {
      if (selectedDescription !== 'all') {
        rows = rows.filter((r) => r.billTitle === selectedDescription);
      }
      return rows;
    }

    const targetId = effectiveTarget === 'self' ? activeUserId : effectiveTarget;
    if (!targetId) return [];
    return rows.filter((r) => r.memberId === String(targetId));
  }, [summaryRows, effectiveTarget, activeUserId, selectedDescription]);

  const summaryTotals = useMemo(() => {
    let share = 0;
    let remaining = 0;
    for (const r of filteredSummaryRows) {
      share += r.shareDue;
      remaining += r.remaining;
    }
    return {
      share,
      remaining: Math.max(0, remaining),
    };
  }, [filteredSummaryRows]);

  const summaryHeading = useMemo(() => {
    if (effectiveTarget === 'all') {
      return selectedDescription !== 'all'
        ? `All Members — ${selectedDescription} Balance`
        : 'All Members — Balance Across All Bills';
    }
    if (effectiveTarget === 'self') return 'My Balance Across All Bills';
    const found = memberOptions.find((m) => m.id === effectiveTarget);
    return `${found?.name || 'Member'} — Balance Across All Bills`;
  }, [effectiveTarget, memberOptions, selectedDescription]);

  const billToLabel = useMemo(() => {
    if (effectiveTarget === 'all') {
      return selectedDescription !== 'all'
        ? `All Boarders (${selectedDescription})`
        : 'All Boarders';
    }
    if (effectiveTarget === 'self') {
      return currentProfile?.username || currentProfile?.name || 'Current Boarder';
    }
    const found = memberOptions.find((m) => m.id === effectiveTarget);
    return found?.name || 'Boarder';
  }, [effectiveTarget, selectedDescription, currentProfile, memberOptions]);

  const activeReportTitle = customTitle.trim() || summaryHeading;
  const statementDateStr = useMemo(() => new Date().toLocaleDateString('en-PH'), []);

  const activityWithRunningBalance = useMemo(() => {
    let running = 0;
    return filteredSummaryRows.map((r) => {
      running += r.remaining;
      return {
        ...r,
        runningBalance: running,
      };
    });
  }, [filteredSummaryRows]);

  const handleOpenReportConfigurator = () => {
    setCustomTitle(summaryHeading);
    setIsReportMode(true);
  };

  const handleConfirmDownloadPng = () => {
    try {
      const width = 1080;
      const rowCount = Math.max(1, activityWithRunningBalance.length);
      const tableHeight = 44 + rowCount * 44 + (includeTotals ? 48 : 0);
      const height = 430 + tableHeight;

      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        toast.error('Unable to initialize image renderer.');
        return;
      }

      ctx.scale(scale, scale);

      // Background & Card
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 20);
      ctx.fill();
      ctx.stroke();

      // Header
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Brd 4C Management System', 64, 82);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(activeReportTitle, 64, 106);

      ctx.fillStyle = '#4B49AC';
      ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('STATEMENT', width - 64, 92);

      // Divider
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 128);
      ctx.lineTo(width - 64, 128);
      ctx.stroke();

      // Bill To & Meta Box
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4B49AC';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('BILL TO', 64, 158);

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(billToLabel, 64, 182);

      ctx.fillStyle = '#64748b';
      ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(summaryHeading, 64, 204);

      const metaX = width - 354;
      const metaY = 144;
      const metaW = 290;
      const metaH = 76;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, metaX, metaY, metaW, metaH, 12);
      ctx.fill();
      ctx.stroke();

      const metaItems = [
        ['Statement Date', statementDateStr],
        ['Unpaid Items', String(activityWithRunningBalance.length)],
        [
          'Filter',
          effectiveTarget === 'all' && selectedDescription !== 'all'
            ? selectedDescription
            : 'All Unpaid',
        ],
      ];

      metaItems.forEach(([k, v], idx) => {
        const yPos = metaY + 22 + idx * 22;
        ctx.fillStyle = '#64748b';
        ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(k, metaX + 14, yPos);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(v, metaX + metaW - 14, yPos);
      });

      // Remittance & Account Summary
      const midY = 242;
      const remW = includeTotals ? 540 : width - 128;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      drawRoundedRect(ctx, 64, midY, remW, 108, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Remittance & Notes', 80, midY + 26);

      ctx.fillStyle = '#475569';
      ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const noteText =
        customNotes.trim() || 'Please settle your remaining balance on or before the due date.';
      ctx.fillText(noteText.slice(0, 74), 80, midY + 52);
      if (noteText.length > 74) {
        ctx.fillText(noteText.slice(74, 148), 80, midY + 72);
      }

      if (includeTotals) {
        const sumX = 624;
        const sumW = width - 64 - sumX;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#e2e8f0';
        drawRoundedRect(ctx, sumX, midY, sumW, 108, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#4B49AC';
        drawRoundedRect(ctx, sumX, midY, sumW, 30, 12);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('Account Summary', sumX + 14, midY + 20);

        const summaryLines = [
          [
            'Total Share',
            includeShareDue ? formatPeso(summaryTotals.share) : '—',
            '#0f172a',
          ],
          [
            'Balance Due',
            includeRemaining ? formatPeso(summaryTotals.remaining) : '—',
            '#4B49AC',
          ],
        ];

        summaryLines.forEach(([label, val, color], idx) => {
          const ly = midY + 56 + idx * 28;
          ctx.fillStyle = '#475569';
          ctx.font =
            idx === 1
              ? '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              : '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(label, sumX + 14, ly);

          ctx.fillStyle = color;
          ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(val, sumX + sumW - 14, ly);
        });
      }

      // Account Activity Table
      const actTitleY = 382;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Account Activity', 64, actTitleY);

      const tblX = 64;
      const tblY = actTitleY + 14;
      const tblW = width - 128;

      ctx.fillStyle = '#4B49AC';
      ctx.fillRect(tblX, tblY, tblW, 38);

      const colDesc = tblX + 14;
      const colPeriod = tblX + 350;
      const colShareDue = tblX + 670;
      const colRemaining = tblX + 805;
      const colBalance = tblW + tblX - 14;

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Description', colDesc, tblY + 24);
      ctx.fillText('Billing Period', colPeriod, tblY + 24);

      ctx.textAlign = 'right';
      ctx.fillText('Share Due', colShareDue, tblY + 24);
      ctx.fillText('Remaining', colRemaining, tblY + 24);
      ctx.fillText('Balance', colBalance, tblY + 24);

      let curY = tblY + 38;
      if (activityWithRunningBalance.length === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(tblX, curY, tblW, 44);
        ctx.fillStyle = '#64748b';
        ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('No unpaid balance items found for this selection.', tblX + tblW / 2, curY + 27);
        curY += 44;
      } else {
        activityWithRunningBalance.forEach((r, idx) => {
          ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
          ctx.fillRect(tblX, curY, tblW, 42);

          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(tblX, curY + 42);
          ctx.lineTo(tblX + tblW, curY + 42);
          ctx.stroke();

          const descText =
            effectiveTarget === 'all' ? `${r.memberName} — ${r.billTitle}` : r.billTitle;

          ctx.textAlign = 'left';
          ctx.fillStyle = '#0f172a';
          ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(descText.slice(0, 42), colDesc, curY + 26);

          ctx.fillStyle = '#64748b';
          ctx.font = '400 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(includePeriod ? r.billingPeriod : '—', colPeriod, curY + 26);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#0f172a';
          ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(includeShareDue ? formatPeso(r.shareDue) : '—', colShareDue, curY + 26);

          ctx.fillStyle = '#0f172a';
          ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(
            includeRemaining ? formatPeso(r.remaining) : '—',
            colRemaining,
            curY + 26
          );

          ctx.fillStyle = '#4B49AC';
          ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(formatPeso(r.runningBalance), colBalance, curY + 26);

          curY += 42;
        });
      }

      if (includeTotals) {
        ctx.fillStyle = '#eef2ff';
        ctx.fillRect(tblX, curY, tblW, 44);
        ctx.strokeStyle = '#4B49AC';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tblX, curY);
        ctx.lineTo(tblX + tblW, curY);
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('Current Balance:', colRemaining, curY + 27);

        ctx.fillStyle = '#4B49AC';
        ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(formatPeso(summaryTotals.remaining), colBalance, curY + 27);
      }

      const slug = activeReportTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const dateStamp = new Date().toISOString().slice(0, 10);
      const dataUrl = canvas.toDataURL('image/png');

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${slug || 'account-statement'}-${dateStamp}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success('Statement (.png) downloaded!');
      setIsReportMode(false);
    } catch {
      toast.error('Failed to generate statement image.');
    }
  };

  const closeSummaryModal = () => {
    setIsSummaryOpen(false);
    setIsReportMode(false);
  };

  if (!isMounted) return null;

  return (
    <div className="w-full space-y-6 text-slate-900">
      <Card className="bg-white border-slate-200 text-slate-800 shadow-xl overflow-hidden rounded-xl transition-colors">
        <div className="p-4 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-5">
            <div>
              <h3 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#4B49AC]" />
                Monthly Bills
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Track recurring monthly entries, validate partial or full payments, and automatically manage shared boarder balances.
              </p>
            </div>

            <div className="w-full sm:w-auto flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSelectedTarget('self');
                  setSelectedDescription('all');
                  setIsReportMode(false);
                  setIsSummaryOpen(true);
                }}
                className="rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold gap-1.5 h-9 px-4 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[#4B49AC]" />
                Balance Summary
              </Button>

              {isAdmin && (
                <AddBillDialog
                  isOpen={isOpen}
                  setIsOpen={setIsOpen}
                  onSuccess={fetchData}
                />
              )}
            </div>
          </div>

          {/* Top Summary Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            <div className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="p-2.5 sm:p-3 rounded-lg bg-[#4B49AC]/10 text-[#4B49AC] shrink-0">
                <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">Active Bills</p>
                <p className="text-base sm:text-lg font-bold text-slate-900">{activeBillsCount}</p>
              </div>
            </div>

            <div className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="p-2.5 sm:p-3 rounded-lg bg-[#4B49AC]/10 text-[#4B49AC] shrink-0">
                <Wallet className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">Pending Collection</p>
                <p className="text-base sm:text-lg font-bold text-slate-900 truncate">₱{totalPendingCollection.toFixed(2)}</p>
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="p-2.5 sm:p-3 rounded-lg bg-emerald-500/10 text-emerald-600 shrink-0">
                <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">Total Collected</p>
                <p className="text-base sm:text-lg font-bold text-slate-900 truncate">₱{totalCollected.toFixed(2)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {displayBills.length === 0 ? (
              <div className="text-center py-12 bg-slate-55 rounded-xl border border-dashed border-slate-200">
                <FileText className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-700">No active monthly bills found.</p>
                <p className="text-xs text-slate-400 mt-1">All shared monthly bills have been completely settled.</p>
              </div>
            ) : (
              displayBills.map((bill: any) => {
                const rawBreakdown = billSharesMap[bill.id] || [];
                const formattedBreakdown = rawBreakdown.map((b: any) => {
                  const targetUserId = b.boarder_id || b.user_id || b.id;
                  const matchedProfile = profiles.find((p: any) => p.id === targetUserId);

                  const baseShare = Number(b.shared_amount ?? b.shareDue ?? 0);
                  const paidVal = Number(b.paid_amount ?? 0);

                  return {
                    ...b,
                    shareDue: baseShare,
                    paidAmount: paidVal,
                    isPaid: b.status === 'paid',
                    username: b.member_display_name || b.username || matchedProfile?.username || 'No longer available',
                    name: b.member_display_name || b.name || matchedProfile?.username || 'No longer available',
                  };
                });

                return (
                  <UnifiedDashboardCard
                    key={bill.id}
                    item={bill}
                    breakdown={formattedBreakdown}
                    activeUserId={activeUserId}
                    isAdmin={isAdmin}
                    isDanz={isDanz}
                    isExpanded={!!expandedBills[bill.id]}
                    onToggleExpand={toggleExpand}
                    onPayNow={(b, amt) => handleOpenPayModal(b, amt)}
                    onSettleItem={(b) => {
                      const myShare = formattedBreakdown.find(
                        (item: any) => item.boarder_id === activeUserId || item.id === activeUserId
                      );
                      const baseShareAmt = Number(myShare?.shareDue || b.amount || 0);
                      const paidAmt = Number(myShare?.paidAmount || 0);
                      handleOpenSettleModal(b, Math.max(0, baseShareAmt - paidAmt));
                    }}
                    onEditItem={(b) => setEditingBill(b)}
                    onDeleteItem={deleteBill}
                    onMarkAsSettled={() => handleMarkAsSettled(bill.id)}
                    isBillSettled={bill.is_paid || bill.status === 'settled'}
                    userPaymentRequests={userPaymentRequests}
                    type="bill"
                  />
                );
              })
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-between items-center">
            <span className="text-sm sm:text-base font-semibold text-slate-600">Total Outstanding Due:</span>
            <span className="text-xl sm:text-2xl font-bold text-[#4B49AC]">₱{totalDue.toFixed(2)}</span>
          </div>
        </div>
      </Card>

      {/* Balance Summary & Statement Preview Modal */}
      {isSummaryOpen && (
        <div
          onClick={closeSummaryModal}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[9999]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-5xl rounded-3xl border border-slate-200 shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#4B49AC]/10 text-[#4B49AC] flex items-center justify-center">
                  {isReportMode ? (
                    <SlidersHorizontal className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {isReportMode
                      ? 'Customize & Preview Statement'
                      : 'All Bills Balance Summary'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isReportMode
                      ? 'Review the statement image preview before downloading'
                      : summaryHeading}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSummaryModal}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {isReportMode ? (
                <div className="space-y-5">
                  {/* Customization Controls */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="custom-report-title"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Statement Title
                        </label>
                        <input
                          id="custom-report-title"
                          type="text"
                          value={customTitle}
                          onChange={(e) => setCustomTitle(e.target.value)}
                          placeholder={summaryHeading}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="custom-report-notes"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Remittance / Notes
                        </label>
                        <input
                          id="custom-report-notes"
                          type="text"
                          value={customNotes}
                          onChange={(e) => setCustomNotes(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 block">
                        Include Columns & Summary
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          {
                            label: 'Billing Period',
                            checked: includePeriod,
                            onChange: setIncludePeriod,
                          },
                          {
                            label: 'Share Due',
                            checked: includeShareDue,
                            onChange: setIncludeShareDue,
                          },
                          {
                            label: 'Remaining',
                            checked: includeRemaining,
                            onChange: setIncludeRemaining,
                          },
                          {
                            label: 'Account Summary & Totals',
                            checked: includeTotals,
                            onChange: setIncludeTotals,
                          },
                        ].map((opt) => (
                          <label
                            key={opt.label}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={opt.checked}
                              onChange={(e) => opt.onChange(e.target.checked)}
                              className="rounded border-slate-300 text-[#4B49AC] focus:ring-[#4B49AC]"
                            />
                            {opt.label}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Statement Image Preview (System Theme, No Paid Column) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5 text-[#4B49AC]" />
                        Statement Preview
                      </span>
                      <span className="text-[11px] text-slate-500">File format: .png</span>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-6 space-y-5">
                      {/* Header */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b-2 border-slate-200 pb-4">
                        <div>
                          <div className="text-base sm:text-lg font-extrabold text-slate-900">
                            Brd 4C Management System
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {activeReportTitle}
                          </div>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tracking-wider text-[#4B49AC]">
                          STATEMENT
                        </div>
                      </div>

                      {/* Bill To & Statement Meta */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wide text-[#4B49AC]">
                            Bill To
                          </div>
                          <div className="text-sm font-bold text-slate-900 mt-0.5">
                            {billToLabel}
                          </div>
                          <div className="text-xs text-slate-500">{summaryHeading}</div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden text-xs">
                          <div className="flex justify-between px-3 py-1.5 border-b border-slate-100">
                            <span className="font-semibold text-slate-500">Statement Date</span>
                            <span className="font-semibold text-slate-900">
                              {statementDateStr}
                            </span>
                          </div>
                          <div className="flex justify-between px-3 py-1.5 border-b border-slate-100">
                            <span className="font-semibold text-slate-500">Unpaid Items</span>
                            <span className="font-semibold text-slate-900">
                              {activityWithRunningBalance.length}
                            </span>
                          </div>
                          <div className="flex justify-between px-3 py-1.5">
                            <span className="font-semibold text-slate-500">Filter</span>
                            <span className="font-semibold text-slate-900">
                              {effectiveTarget === 'all' && selectedDescription !== 'all'
                                ? selectedDescription
                                : 'All Unpaid'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Remittance & Account Summary */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
                          <div className="font-bold text-slate-900">Remittance & Notes</div>
                          <p className="text-slate-600 leading-relaxed">
                            {customNotes ||
                              'Please settle your remaining balance on or before the due date.'}
                          </p>
                        </div>

                        {includeTotals && (
                          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden text-xs">
                            <div className="bg-[#4B49AC] text-white font-bold px-3.5 py-2">
                              Account Summary
                            </div>
                            <div className="divide-y divide-slate-100">
                              <div className="flex justify-between px-3.5 py-2">
                                <span className="text-slate-600 font-medium">Total Share</span>
                                <span className="font-semibold text-slate-900">
                                  {includeShareDue ? formatPeso(summaryTotals.share) : '—'}
                                </span>
                              </div>
                              <div className="flex justify-between px-3.5 py-2 bg-slate-50 font-extrabold">
                                <span className="text-slate-900">Balance Due</span>
                                <span className="text-[#4B49AC]">
                                  {includeRemaining ? formatPeso(summaryTotals.remaining) : '—'}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Account Activity Table (No Paid Column) */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-900">Account Activity</div>
                        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#4B49AC] text-white">
                              <tr>
                                <th className="py-2 px-3 font-semibold">Description</th>
                                <th className="py-2 px-3 font-semibold">Billing Period</th>
                                <th className="py-2 px-3 font-semibold text-right">Share Due</th>
                                <th className="py-2 px-3 font-semibold text-right">Remaining</th>
                                <th className="py-2 px-3 font-semibold text-right">Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {activityWithRunningBalance.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={5}
                                    className="py-6 text-center text-slate-500"
                                  >
                                    No unpaid balance items found for this selection.
                                  </td>
                                </tr>
                              ) : (
                                activityWithRunningBalance.map((r, idx) => (
                                  <tr key={`${r.billId}-${idx}`} className="text-slate-800">
                                    <td className="py-2 px-3 font-semibold">
                                      {effectiveTarget === 'all'
                                        ? `${r.memberName} — ${r.billTitle}`
                                        : r.billTitle}
                                    </td>
                                    <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                                      {includePeriod ? r.billingPeriod : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {includeShareDue ? formatPeso(r.shareDue) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-semibold">
                                      {includeRemaining ? formatPeso(r.remaining) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold text-[#4B49AC]">
                                      {formatPeso(r.runningBalance)}
                                    </td>
                                  </tr>
                                ))
                              )}
                              {includeTotals && (
                                <tr className="bg-[#4B49AC]/5 font-extrabold border-t-2 border-[#4B49AC]">
                                  <td colSpan={4} className="py-2.5 px-3 text-right text-slate-900">
                                    Current Balance:
                                  </td>
                                  <td className="py-2.5 px-3 text-right text-[#4B49AC]">
                                    {formatPeso(summaryTotals.remaining)}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {isAdmin && (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTarget('self');
                            setSelectedDescription('all');
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                            selectedTarget === 'self'
                              ? 'bg-[#4B49AC] text-white'
                              : 'bg-white text-slate-700 border border-slate-200'
                          }`}
                        >
                          <User className="h-3.5 w-3.5" />
                          My Balance
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedTarget('all')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                            selectedTarget === 'all'
                              ? 'bg-[#4B49AC] text-white'
                              : 'bg-white text-slate-700 border border-slate-200'
                          }`}
                        >
                          <Users className="h-3.5 w-3.5" />
                          All Members
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {selectedTarget === 'all' && (
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="summary-description-select"
                              className="text-xs font-medium text-slate-600 shrink-0"
                            >
                              Description:
                            </label>
                            <select
                              id="summary-description-select"
                              value={selectedDescription}
                              onChange={(e) => setSelectedDescription(e.target.value)}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
                            >
                              <option value="all">All Descriptions</option>
                              {descriptionOptions.map((desc) => (
                                <option key={desc} value={desc}>
                                  {desc}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="summary-member-select"
                            className="text-xs font-medium text-slate-600 shrink-0"
                          >
                            Member:
                          </label>
                          <select
                            id="summary-member-select"
                            value={
                              selectedTarget !== 'self' && selectedTarget !== 'all'
                                ? selectedTarget
                                : ''
                            }
                            onChange={(e) => {
                              if (e.target.value) {
                                setSelectedTarget(e.target.value);
                                setSelectedDescription('all');
                              }
                            }}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#4B49AC]"
                          >
                            <option value="" disabled>
                              Select member...
                            </option>
                            {memberOptions.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/70">
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Total Share
                      </p>
                      <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                        {formatPeso(summaryTotals.share)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/70">
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Remaining Balance
                      </p>
                      <p className="text-base sm:text-lg font-extrabold text-[#4B49AC] mt-0.5">
                        {formatPeso(summaryTotals.remaining)}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          {effectiveTarget === 'all' && (
                            <th className="py-2.5 px-4 font-semibold">Member</th>
                          )}
                          <th className="py-2.5 px-4 font-semibold">Bill</th>
                          <th className="py-2.5 px-4 font-semibold">Billing Period</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Share Due</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Remaining</th>
                          {isAdmin && (
                            <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSummaryRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={
                                (effectiveTarget === 'all' ? 1 : 0) + (isAdmin ? 5 : 4)
                              }
                              className="py-8 text-center text-slate-500"
                            >
                              No unpaid bill balances found for this selection.
                            </td>
                          </tr>
                        ) : (
                          filteredSummaryRows.map((r, idx) => {
                            const rowKey = `${r.billId}-${r.shareId || r.memberId || idx}`;
                            const isSaving = markingPaidKey === rowKey;
                            return (
                              <tr key={rowKey} className="text-slate-800">
                                {effectiveTarget === 'all' && (
                                  <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                                    {r.memberName}
                                  </td>
                                )}
                                <td className="py-2.5 px-4 font-semibold">{r.billTitle}</td>
                                <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                                  {r.billingPeriod}
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  {formatPeso(r.shareDue)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-bold text-[#4B49AC]">
                                  {formatPeso(r.remaining)}
                                </td>
                                {isAdmin && (
                                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={isSaving}
                                      onClick={() => handleAdminMarkSharePaid(r)}
                                      className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      {isSaving ? 'Saving...' : 'Mark Paid'}
                                    </Button>
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 bg-slate-50/60">
              {isReportMode ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsReportMode(false)}
                    className="rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Summary
                  </Button>

                  <Button
                    type="button"
                    onClick={handleConfirmDownloadPng}
                    className="rounded-xl bg-[#4B49AC] hover:bg-[#403e96] text-white text-xs font-semibold gap-1.5 px-4 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Confirm & Download (.png)
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenReportConfigurator}
                    className="rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Customize & Preview Report
                  </Button>

                  <Button
                    type="button"
                    onClick={closeSummaryModal}
                    className="rounded-xl bg-[#4B49AC] hover:bg-[#403e96] text-white text-xs font-semibold px-4 cursor-pointer"
                  >
                    Done
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {selectedBillForPay && (
        <PaymentModal
          bill={selectedBillForPay}
          shareDue={paymentAmount}
          receiverProfile={receiverProfile || null}
          isDirectSettlement={isDirectSettlement}
          onClose={() => setSelectedBillForPay(null)}
          onSuccess={() => {
            setSelectedBillForPay(null);
            if (fetchData) fetchData();
          }}
        />
      )}

      <EditBillModal
        editingBill={editingBill}
        onClose={() => setEditingBill(null)}
        onSuccess={fetchData}
      />
    </div>
  );
};