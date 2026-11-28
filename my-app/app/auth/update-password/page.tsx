"use client";

import { updatePassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Loader2,
  Building2,
  Sun,
  Moon,
  CheckCircle2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";

export default function UpdatePasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const redirectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const formData = new FormData(event.currentTarget);
    const password = (formData.get("password") as string | null) ?? "";
    const confirmPassword =
      (formData.get("confirmPassword") as string | null) ?? "";

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const result = await updatePassword(formData);
    setLoading(false);

    if (result === "success") {
      setSuccess(true);
      router.refresh();
      redirectTimeoutRef.current = setTimeout(() => {
        router.push("/dashboard");
      }, 2000);
    } else {
      setError(result);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F2F5] dark:bg-[#070919] text-slate-900 dark:text-slate-100 relative overflow-hidden transition-colors">
      {/* Theme Toggle Button in Top Corner */}
      <div className="fixed top-6 right-6 z-20">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="rounded-full border-[#98BDFF] dark:border-indigo-500/30 bg-white dark:bg-[#111633] text-[#4B49AC] dark:text-[#7DA0FA] shadow-sm hover:bg-[#F0F2F5] dark:hover:bg-indigo-950/60 cursor-pointer"
        >
          <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </div>

      {/* Left Deep-Navy Brand Panel */}
      <div className="lg:w-[54%] bg-[#070919] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-14 relative overflow-hidden">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#4B49AC]/20 rounded-full blur-[120px] pointer-events-none" />

        <div className="flex items-center gap-3 z-10">
          <div className="w-10 h-10 rounded-xl bg-[#4B49AC]/20 border border-[#7DA0FA]/30 flex items-center justify-center text-[#7DA0FA]">
            <Building2 className="w-5 h-5" />
          </div>
          <span className="font-bold text-sm sm:text-base tracking-tight">
            Brd 4C Management System
          </span>
        </div>

        <div className="my-12 lg:my-0 max-w-xl space-y-4 z-10">
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08]">
            Password Reset
            <br />
            Made Simple.
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Set a new password to restore secure access to your boarder
            administration and daily records hub.
          </p>

          <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#7DA0FA]" />
              Secure Role Access
            </span>
            <span className="inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#7DA0FA]" />
              Boarder Portal
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-400 z-10">
          © 2026 Brd 4C Management System. All rights reserved.
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex flex-col justify-center items-center bg-[#F0F2F5] dark:bg-[#0b0f26] px-4 py-10 relative overflow-hidden transition-colors">
        <div className="absolute w-[460px] h-[460px] bg-[#7DA0FA]/15 dark:bg-[#4B49AC]/15 rounded-full blur-[120px] pointer-events-none" />

        <Card className="w-full max-w-md border-[#98BDFF] dark:border-indigo-500/25 bg-white dark:bg-[#111633]/90 backdrop-blur-xl shadow-xl z-10 rounded-3xl">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl text-slate-900 dark:text-white font-semibold">
              Set New Password
            </CardTitle>
            <CardDescription className="text-slate-600 dark:text-slate-400">
              Please enter your new password below (at least 6 characters)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {success ? (
              <div className="flex flex-col items-center justify-center py-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Password updated successfully!
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Redirecting to your dashboard...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label
                    htmlFor="password"
                    className="text-xs text-slate-700 dark:text-slate-300 font-medium"
                  >
                    New Password
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    name="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="bg-[#F0F2F5]/70 dark:bg-[#090d20] border-[#98BDFF]/60 dark:border-indigo-500/25 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B49AC] dark:focus-visible:ring-[#7DA0FA]"
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="confirmPassword"
                    className="text-xs text-slate-700 dark:text-slate-300 font-medium"
                  >
                    Confirm New Password
                  </Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    name="confirmPassword"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="bg-[#F0F2F5]/70 dark:bg-[#090d20] border-[#98BDFF]/60 dark:border-indigo-500/25 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B49AC] dark:focus-visible:ring-[#7DA0FA]"
                  />
                </div>

                {error && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium text-center">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#4B49AC] hover:bg-[#403e96] dark:bg-[#4B49AC] dark:hover:bg-[#5a58be] text-white font-medium mt-2 transition-all shadow-md shadow-[#4B49AC]/20 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update Password"
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}