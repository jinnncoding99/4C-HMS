// app/notifications/page.tsx
'use client';

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Bell, Plane, CreditCard, UserPlus, Receipt } from "lucide-react";

const ANNOUNCEMENT_TYPES = new Set([
  "bill",
  "bill_announcement",
  "expense_announcement",
]);

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [selectedNotif, setSelectedNotif] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const syncUnreadFlag = (remainingCount: number) => {
    localStorage.setItem(
      "has_unread_notifications",
      remainingCount > 0 ? "true" : "false"
    );
  };

  const removeNotifFromState = (notifId: string | number) => {
    setNotifications((prev) => {
      const updated = prev.filter((item) => item.id !== notifId);
      syncUnreadFlag(updated.length);
      return updated;
    });
  };

  const fetchNotifications = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .or(`email.eq.${user.email},details->>user_id.eq.${user.id}`);

    if (error) {
      console.error("Error fetching notifications:", error);
    }

    const notifs = data || [];
    setNotifications(notifs);
    syncUnreadFlag(notifs.length);
  }, [supabase]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const parseVacationMessage = (message: string) => {
    if (!message) return null;
    const dateRegex = /\d{4}-\d{2}-\d{2}/g;
    const dates = message.match(dateRegex);
    if (dates && dates.length >= 2) {
      const start = new Date(dates[0]);
      const end = new Date(dates[1]);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      return { start: dates[0], end: dates[1], days: diffDays };
    }
    return null;
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "vacation":
        return <Plane size={18} />;
      case "payment_approval":
        return <CreditCard size={18} />;
      case "bill":
      case "bill_announcement":
      case "expense_announcement":
        return <Receipt size={18} />;
      default:
        return <UserPlus size={18} />;
    }
  };

  const handleAction = async (approve: boolean) => {
    if (!selectedNotif || isSubmitting) return;
    setIsSubmitting(true);

    try {
      if (approve) {
        if (selectedNotif.type === "vacation") {
          const details = parseVacationMessage(selectedNotif.message);
          if (details) {
            const { error: vacError } = await supabase
              .from("vacation_history")
              .insert({
                user_email: selectedNotif.email,
                start_date: details.start,
                end_date: details.end,
                days_requested: details.days,
                reason: selectedNotif.message,
              });

            if (vacError) {
              console.error("Error recording vacation history:", vacError.message);
              alert("Could not save vacation request.");
              return;
            }
          }
        } else if (selectedNotif.type === "expense_approval") {
          const splitId = selectedNotif.details?.split_id;
          if (splitId) {
            const { error: splitError } = await supabase
              .from("expense_splits")
              .update({
                status: "approved",
                approved_at: new Date().toISOString(),
              })
              .eq("id", splitId);

            if (splitError) {
              console.error("Error approving expense split:", splitError.message);
              alert("Could not approve expense split.");
              return;
            }
          }
        } else if (selectedNotif.type === "payment_approval") {
          const billId = selectedNotif.details?.bill_id;
          const userId = selectedNotif.details?.user_id;
          const paymentAmount = parseFloat(selectedNotif.details?.amount || 0);

          if (billId && userId && paymentAmount > 0) {
            const { data: senderShare, error: fetchError } = await supabase
              .from("bill_shares")
              .select("*")
              .eq("bill_id", billId)
              .eq("boarder_id", userId)
              .single();

            if (fetchError || !senderShare) {
              console.error(
                "Error fetching sender bill share:",
                fetchError?.message
              );
              alert("Could not locate sender's share record.");
              return;
            }

            const currentSharedAmount = parseFloat(
              senderShare.shared_amount || senderShare.share_due || 0
            );
            const newSharedAmount = Math.max(0, currentSharedAmount - paymentAmount);

            const { error: senderUpdateError } = await supabase
              .from("bill_shares")
              .update(
                newSharedAmount === 0
                  ? { shared_amount: 0, is_paid: true }
                  : { shared_amount: newSharedAmount }
              )
              .eq("id", senderShare.id);

            if (senderUpdateError) {
              console.error(
                "Error updating sender bill share:",
                senderUpdateError.message
              );
              alert("Could not update sender's share.");
              return;
            }

            const { data: billData } = await supabase
              .from("bills")
              .select("payment_receiver_id")
              .eq("id", billId)
              .single();

            const receiverId =
              billData?.payment_receiver_id || selectedNotif.details?.receiver_id;

            if (receiverId) {
              const { data: receiverShare } = await supabase
                .from("bill_shares")
                .select("*")
                .eq("bill_id", billId)
                .eq("boarder_id", receiverId)
                .single();

              if (receiverShare) {
                const receiverCurrentAmount = parseFloat(
                  receiverShare.shared_amount || receiverShare.share_due || 0
                );
                await supabase
                  .from("bill_shares")
                  .update({ shared_amount: receiverCurrentAmount + paymentAmount })
                  .eq("id", receiverShare.id);
              }
            }
          }
        }
      }

      // Delete the actionable notification after Approve or Reject completes
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("id", selectedNotif.id);

      if (deleteError) {
        console.error("Error deleting notification:", deleteError.message);
        alert("Action completed, but notification could not be removed.");
        return;
      }

      removeNotifFromState(selectedNotif.id);
      setSelectedNotif(null);

      window.dispatchEvent(new Event("billing-updated"));
      window.dispatchEvent(new Event("notification-updated"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDismiss = async () => {
    if (!selectedNotif || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("id", selectedNotif.id);

      if (deleteError) {
        console.error("Error dismissing notification:", deleteError.message);
        return;
      }

      removeNotifFromState(selectedNotif.id);
      setSelectedNotif(null);

      window.dispatchEvent(new Event("notification-updated"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAnnouncement = selectedNotif
    ? ANNOUNCEMENT_TYPES.has(selectedNotif.type)
    : false;

  return (
    <div className="p-6 bg-background min-h-screen text-foreground">
      <Button
        variant="ghost"
        className="mb-4 text-muted-foreground hover:text-primary pl-0 cursor-pointer"
        onClick={() => router.push("/dashboard")}
      >
        <ArrowLeft size={18} className="mr-2" /> Back to Dashboard
      </Button>

      <h2 className="text-2xl font-bold mb-6 border-b border-primary pb-2 flex items-center gap-3">
        <Bell className="text-primary" /> Notifications
      </h2>

      <div className="space-y-4">
        {notifications.length === 0 ? (
          <p className="text-muted-foreground text-center py-10">
            No pending notifications found.
          </p>
        ) : (
          notifications.map((notif) => (
            <Card
              key={notif.id}
              className="p-4 bg-card border border-border flex justify-between items-center cursor-pointer hover:border-primary/50 transition"
              onClick={() => setSelectedNotif(notif)}
            >
              <div className="flex items-center gap-4">
                <div className="text-primary">{getIcon(notif.type)}</div>
                <div className="flex flex-col">
                  <span className="text-primary text-[10px] font-bold uppercase tracking-widest">
                    {notif.type?.replace("_", " ")}
                  </span>
                  <p className="font-bold text-foreground">
                    {notif.email || "System Notification"}
                  </p>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {selectedNotif && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]">
          <div className="bg-card p-6 rounded-2xl border border-primary w-full max-w-sm text-card-foreground shadow-2xl">
            <h3 className="text-lg font-bold text-foreground mb-4">
              {isAnnouncement
                ? "New Notice"
                : `Process ${selectedNotif.type?.replace("_", " ")}`}
            </h3>

            <div className="bg-muted p-3 rounded-lg mb-4 border border-border">
              <p className="text-sm font-bold text-primary">
                {selectedNotif.email || "System"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {selectedNotif.message}
              </p>
              {selectedNotif.details?.receipt_url && (
                <a
                  href={selectedNotif.details.receipt_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-400 underline block mt-2"
                >
                  View Uploaded Receipt Proof
                </a>
              )}
            </div>

            {selectedNotif.type === "vacation" &&
              parseVacationMessage(selectedNotif.message) && (
                <div className="bg-muted p-3 rounded-lg mb-4 border border-border">
                  <p className="text-xs text-muted-foreground">
                    Duration:{" "}
                    <strong className="text-foreground">
                      {parseVacationMessage(selectedNotif.message)?.days} days
                    </strong>
                  </p>
                </div>
              )}

            {isAnnouncement ? (
              <div className="flex flex-col gap-2">
                <Button
                  disabled={isSubmitting}
                  onClick={handleDismiss}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold cursor-pointer"
                >
                  {isSubmitting ? "Saving..." : "Got It"}
                </Button>
              </div>
            ) : (
              <div className="flex gap-4">
                <Button
                  disabled={isSubmitting}
                  onClick={() => handleAction(true)}
                  className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-bold cursor-pointer"
                >
                  {isSubmitting ? "Processing..." : "Approve"}
                </Button>
                <Button
                  disabled={isSubmitting}
                  onClick={() => handleAction(false)}
                  variant="destructive"
                  className="flex-1 cursor-pointer"
                >
                  Reject
                </Button>
              </div>
            )}

            <Button
              disabled={isSubmitting}
              variant="ghost"
              onClick={() => setSelectedNotif(null)}
              className="w-full mt-2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}