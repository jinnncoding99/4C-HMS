'use client';

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Dashboard from "@/components/dashboard/MainDashboard";
import UserManagementModal from "../../components/dashboard/UserManagementModal";
import { Loader2 } from "lucide-react";

export default function UsersPage() {
  const [role, setRole] = useState<string>("Boarder");
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const isUsersRoute = pathname === "/dashboard/users";

  useEffect(() => {
    const fetchUserRole = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth");
        return;
      }

      setUserId(user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      setRole(profile?.role || "Boarder");
      setLoading(false);
    };

    fetchUserRole();
  }, [supabase, router]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-background">
        <Loader2 className="animate-spin text-primary" size={48} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">
      <Dashboard
        userId={userId ?? undefined}
        role={role}
        onOpenUserManagement={() => router.push("/dashboard/users")}
      />

      <UserManagementModal
        isOpen={isUsersRoute}
        userRole={role}
        onClose={() => router.push("/dashboard")}
      />
    </div>
  );
}