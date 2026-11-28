// components/modals/UserManagementModal.tsx
'use client';

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  X,
  Search,
  ShieldAlert,
  LayoutGrid,
  List,
  Trash2,
  Shield,
  User as UserIcon,
  Users,
  Mail,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
}

export default function UserManagementModal({
  isOpen = false,
  onClose,
  userRole = "Boarder",
}: UserManagementModalProps) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoadState] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [userToModify, setUserToModify] = useState<{
    id: string;
    role: string;
    username: string;
  } | null>(null);
  const [userToDelete, setUserToDelete] = useState<{
    id: string;
    username: string;
    email?: string | null;
  } | null>(null);

  const supabase = createClient();
  const isAdmin = userRole.toLowerCase() === "admin";

  useEffect(() => {
    if (!isOpen) return;
    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
      }
      fetchUsers();
    };
    init();
  }, [isOpen, supabase]);

  const fetchUsers = async () => {
    const { data } = await supabase.from("profiles").select("*");
    if (data) {
      const activeUsers = data.filter(
        (u) => u.id !== "00000000-0000-0000-0000-000000000000"
      );
      setUsers(activeUsers);
    }
  };

  const executeRoleUpdate = async () => {
    if (!isAdmin || !userToModify) return;
    const { id: userId, role: currentRole } = userToModify;
    const normalizedCurrent = currentRole?.toLowerCase();
    const newRole = normalizedCurrent === "admin" ? "user" : "admin";

    setLoadState(userId);
    setUserToModify(null);

    const { error } = await supabase
      .from("profiles")
      .update({ role: newRole })
      .eq("id", userId);

    if (error) {
      console.error("Error updating role:", error.message);
      toast.error("Failed to update role. Please try again.");
    } else {
      toast.success("User role updated successfully!");
      if (selectedUser?.id === userId) {
        setSelectedUser((prev: any) =>
          prev ? { ...prev, role: newRole } : null
        );
      }
      fetchUsers();
    }
    setLoadState(null);
  };

  const executeUserDelete = async () => {
    if (!isAdmin || !userToDelete) return;
    const { id: userId, username, email } = userToDelete;

    setLoadState(userId);
    setUserToDelete(null);

    try {
      const { error } = await supabase.rpc("archive_and_delete_profile", {
        p_user_id: userId,
        p_email: email ?? null,
      });

      if (error) throw error;

      toast.success(
        `User ${username} deleted. History marked as No longer available.`
      );
      if (selectedUser?.id === userId) {
        setSelectedUser(null);
      }
      fetchUsers();
    } catch (err: any) {
      console.error("Error deleting user:", err.message);
      toast.error(
        "Failed to delete user: " +
          (err.message || "Check database function/RLS permissions.")
      );
    } finally {
      setLoadState(null);
    }
  };

  const filteredUsers = users.filter((user) => {
    const matchesSearch = user.username
      ?.toLowerCase()
      .includes(searchQuery.toLowerCase());
    const uRole = user.role?.toLowerCase() || "";

    let matchesRole = true;
    if (roleFilter === "admin") {
      matchesRole = uRole === "admin";
    } else if (roleFilter === "boarder") {
      matchesRole = uRole === "boarder" || uRole === "user";
    }

    return matchesSearch && matchesRole;
  });

  const totalCount = users.length;
  const adminCount = users.filter(
    (u) => u.role?.toLowerCase() === "admin"
  ).length;
  const boarderCount = users.filter(
    (u) =>
      u.role?.toLowerCase() === "user" || u.role?.toLowerCase() === "boarder"
  ).length;

  const uploadedQrUrl = selectedUser?.qr_code_url || null;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-[9999] overflow-y-auto">
      {/* Modal Container */}
      <div className="bg-white w-full max-w-5xl rounded-3xl border border-slate-200 shadow-2xl flex flex-col h-[90vh] max-h-[850px] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/50 shrink-0">
          <div>
            <h2 className="text-xl font-bold text-slate-900">User Management</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? "Click a member to view profile & payment QR, or manage permissions and roles."
                : "Click a member to view profile details and payment QR."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body Scrollable Area */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* Summary Statistics Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 shrink-0">
            <div className="bg-slate-50 p-3 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center sm:justify-between text-center sm:text-left gap-2">
              <div>
                <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total
                </p>
                <h3 className="text-lg sm:text-2xl font-black mt-0.5 text-slate-900">
                  {totalCount}
                </h3>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
            </div>

            <div className="bg-slate-50 p-3 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center sm:justify-between text-center sm:text-left gap-2">
              <div>
                <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Admins
                </p>
                <h3 className="text-lg sm:text-2xl font-black mt-0.5 text-amber-600">
                  {adminCount}
                </h3>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Shield size={18} />
              </div>
            </div>

            <div className="bg-slate-50 p-3 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center sm:justify-between text-center sm:text-left gap-2">
              <div>
                <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Boarders
                </p>
                <h3 className="text-lg sm:text-2xl font-black mt-0.5 text-indigo-600">
                  {boarderCount}
                </h3>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
                <UserIcon size={18} />
              </div>
            </div>
          </div>

          {/* Search, Filter Bar, and View Mode Switcher */}
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between shrink-0">
            <div className="relative flex-1 w-full">
              <Search
                className="absolute left-3.5 top-3 text-slate-400"
                size={18}
              />
              <input
                type="text"
                placeholder="Search users by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#4B49AC] text-sm"
              />
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                {(["all", "admin", "boarder"] as const).map((role) => (
                  <button
                    key={role}
                    onClick={() => setRoleFilter(role)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition cursor-pointer ${
                      roleFilter === role
                        ? "bg-[#4B49AC] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    viewMode === "grid"
                      ? "bg-white text-[#4B49AC] shadow-xs"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid size={16} />
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    viewMode === "list"
                      ? "bg-white text-[#4B49AC] shadow-xs"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                  title="List View"
                >
                  <List size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* User Cards / List Display */}
          {filteredUsers.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-16 bg-slate-50 rounded-2xl border border-dashed border-slate-200"
            >
              <p className="text-slate-500 font-medium text-sm">
                No users found matching your filters.
              </p>
            </motion.div>
          ) : (
            <motion.div
              layout
              className={
                viewMode === "grid"
                  ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4"
                  : "flex flex-col space-y-2 sm:space-y-3"
              }
            >
              <AnimatePresence>
                {filteredUsers.map((user) => {
                  const userRoleLower = user.role?.toLowerCase() || "";
                  const isUserAdmin = userRoleLower === "admin";
                  return (
                    <motion.div
                      key={user.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.2 }}
                      onClick={() => setSelectedUser(user)}
                      className={`bg-white border border-slate-200 shadow-2xs hover:shadow-md hover:border-[#4B49AC]/40 transition-all cursor-pointer ${
                        viewMode === "grid"
                          ? "p-4 rounded-2xl flex flex-col justify-between gap-4 text-center items-center"
                          : "p-3 sm:p-4 rounded-2xl flex flex-row items-center justify-between gap-3"
                      }`}
                    >
                      {/* Avatar & User Info */}
                      <div
                        className={`flex ${
                          viewMode === "grid"
                            ? "flex-col items-center"
                            : "flex-row items-center"
                        } gap-3 w-full min-w-0`}
                      >
                        <div
                          className={`${
                            viewMode === "grid"
                              ? "w-12 h-12 sm:w-14 sm:h-14 rounded-full text-lg"
                              : "w-10 h-10 rounded-xl text-sm"
                          } bg-[#4B49AC]/10 text-[#4B49AC] flex items-center font-bold justify-center shrink-0 overflow-hidden`}
                        >
                          {user.avatar_url ? (
                            <img
                              src={user.avatar_url}
                              alt={user.username}
                              className="w-full h-full object-cover"
                            />
                          ) : user.username ? (
                            user.username.slice(0, 2).toUpperCase()
                          ) : (
                            "U"
                          )}
                        </div>

                        <div
                          className={`min-w-0 flex-1 flex flex-col ${
                            viewMode === "grid" ? "items-center" : "items-start"
                          }`}
                        >
                          <h4
                            className={`font-bold text-slate-900 text-sm flex items-center gap-1.5 w-full ${
                              viewMode === "grid"
                                ? "justify-center"
                                : "justify-start"
                            }`}
                          >
                            <span className="truncate">{user.username}</span>
                            {user.id === currentUserId && (
                              <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md font-medium shrink-0">
                                (You)
                              </span>
                            )}
                          </h4>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1 ${
                              isUserAdmin
                                ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                                : "bg-indigo-500/10 text-indigo-600 border border-indigo-500/20"
                            }`}
                          >
                            {isUserAdmin ? (
                              <Shield size={10} />
                            ) : (
                              <UserIcon size={10} />
                            )}
                            {isUserAdmin ? "Admin" : "Boarder"}
                          </span>
                        </div>
                      </div>

                      {/* Actions Footer - Only Rendered if Viewer is Admin */}
                      {isAdmin && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`flex items-center gap-2 ${
                            viewMode === "grid"
                              ? "w-full pt-4 border-t border-slate-100 flex-row justify-center"
                              : "shrink-0"
                          }`}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className={`text-xs border-slate-200 hover:bg-slate-100 font-semibold cursor-pointer h-8 shadow-none ${
                              viewMode === "grid" ? "flex-1 px-0" : "px-3"
                            }`}
                            disabled={loading === user.id}
                            onClick={() =>
                              setUserToModify({
                                id: user.id,
                                role: user.role,
                                username: user.username,
                              })
                            }
                          >
                            {loading === user.id
                              ? "..."
                              : isUserAdmin
                              ? "Demote"
                              : "Promote"}
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={loading === user.id}
                            onClick={() =>
                              setUserToDelete({
                                id: user.id,
                                username: user.username,
                                email: user.email,
                              })
                            }
                            className="text-xs text-red-500 hover:bg-red-500/10 h-8 w-8 p-0 flex items-center justify-center shrink-0 cursor-pointer"
                            title="Delete User"
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      </div>

      {/* User Info & Uploaded Payment QR Sub-Modal */}
      {selectedUser && (
        <div
          onClick={() => setSelectedUser(null)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[10000]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white p-6 rounded-3xl border border-slate-200 w-full max-w-sm text-center shadow-2xl space-y-5 relative animate-in fade-in zoom-in-95 duration-150"
          >
            <button
              onClick={() => setSelectedUser(null)}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer absolute right-4 top-4"
              title="Close"
            >
              <X size={18} />
            </button>

            {/* Picture, Username & Role */}
            <div className="flex flex-col items-center pt-1">
              <div className="w-20 h-20 rounded-full bg-[#4B49AC]/10 text-[#4B49AC] flex items-center font-bold text-2xl justify-center overflow-hidden border-2 border-[#4B49AC]/20 shadow-xs">
                {selectedUser.avatar_url ? (
                  <img
                    src={selectedUser.avatar_url}
                    alt={selectedUser.username}
                    className="w-full h-full object-cover"
                  />
                ) : selectedUser.username ? (
                  selectedUser.username.slice(0, 2).toUpperCase()
                ) : (
                  "U"
                )}
              </div>

              <h3 className="text-lg font-bold text-slate-900 mt-3 flex items-center gap-1.5">
                <span>{selectedUser.username || "Unnamed User"}</span>
                {selectedUser.id === currentUserId && (
                  <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md font-medium">
                    (You)
                  </span>
                )}
              </h3>

              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full mt-1.5 ${
                  selectedUser.role?.toLowerCase() === "admin"
                    ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                    : "bg-indigo-500/10 text-indigo-600 border border-indigo-500/20"
                }`}
              >
                {selectedUser.role?.toLowerCase() === "admin" ? (
                  <Shield size={12} />
                ) : (
                  <UserIcon size={12} />
                )}
                {selectedUser.role?.toLowerCase() === "admin"
                  ? "Admin"
                  : "Boarder"}
              </span>
            </div>

            {/* Email */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-left">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Mail size={12} /> Email
              </p>
              <p className="text-xs font-medium text-slate-800 mt-0.5 break-all">
                {selectedUser.email || "No email on profile"}
              </p>
            </div>

            {/* Uploaded Payment QR Code */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <QrCode size={12} /> Payment QR Code
              </p>
              {uploadedQrUrl ? (
                <img
                  src={uploadedQrUrl}
                  alt={`${selectedUser.username || "User"} payment QR code`}
                  className="w-44 h-44 object-contain bg-white p-2 rounded-xl border border-slate-200 shadow-2xs"
                />
              ) : (
                <p className="text-xs text-slate-500 py-6">
                  No payment QR uploaded yet.
                </p>
              )}
            </div>

            <Button
              onClick={() => setSelectedUser(null)}
              className="w-full bg-[#4B49AC] hover:opacity-90 text-white font-bold cursor-pointer rounded-xl text-xs h-10"
            >
              Done
            </Button>
          </div>
        </div>
      )}

      {/* Confirmation Sub-Modal for Role Change */}
      {isAdmin && userToModify && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[10001]">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 w-full max-w-sm text-center shadow-2xl space-y-4">
            <ShieldAlert className="mx-auto text-[#4B49AC]" size={40} />
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Confirm Role Change
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to change{" "}
                <strong>{userToModify.username}&apos;s</strong> role?
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                onClick={executeRoleUpdate}
                className="flex-1 bg-[#4B49AC] hover:opacity-90 text-white font-bold cursor-pointer shadow-none text-xs"
              >
                Confirm
              </Button>
              <Button
                variant="ghost"
                onClick={() => setUserToModify(null)}
                className="flex-1 text-slate-500 hover:text-slate-900 cursor-pointer text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Sub-Modal for User Deletion */}
      {isAdmin && userToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[10001]">
          <div className="bg-white p-6 rounded-2xl border border-red-500/40 w-full max-w-sm text-center shadow-2xl space-y-4">
            <Trash2 className="mx-auto text-red-500" size={40} />
            <div>
              <h3 className="text-lg font-bold text-slate-900">Delete User</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to delete{" "}
                <strong>{userToDelete.username}</strong>? Their historical
                records will be marked as <strong>No longer available</strong>{" "}
                while keeping amounts intact.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                onClick={executeUserDelete}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-none text-xs"
              >
                Delete
              </Button>
              <Button
                variant="ghost"
                onClick={() => setUserToDelete(null)}
                className="flex-1 text-slate-500 hover:text-slate-900 cursor-pointer text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}