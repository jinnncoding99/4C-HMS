import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const errorCode = searchParams.get("error_code");
  const errorDescription = searchParams.get("error_description");
  const nextParam = searchParams.get("next");

  // Prevent open redirects by only allowing relative paths starting with "/"
  const nextPath =
    nextParam && nextParam.startsWith("/") ? nextParam : "/dashboard";

  if (errorCode || errorDescription) {
    const loginUrl = new URL("/auth", origin);
    if (errorCode) loginUrl.searchParams.set("error_code", errorCode);
    if (errorDescription) {
      loginUrl.searchParams.set("error_description", errorDescription);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(new URL(nextPath, origin));
    }
  }

  return NextResponse.redirect(
    new URL("/auth?error_description=Invalid+or+expired+reset+link", origin)
  );
}