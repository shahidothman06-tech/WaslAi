import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isLocale, negotiateLocale } from "@/lib/i18n/config";

const SESSION_COOKIE = "wasl_session";

/** Send visitors without a locale prefix to /ar/... or /en/..., and guests away from the dashboard. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first, second] = pathname.split("/");
  if (isLocale(first)) {
    // Optimistic check only (no DB call here): without a session cookie, go to login.
    // The API verifies the session on every request.
    if (second === "dashboard" && !request.cookies.has(SESSION_COOKIE)) {
      const url = request.nextUrl.clone();
      url.pathname = `/${first}/login`;
      url.search = `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(url);
    }
    return;
  }

  const locale = negotiateLocale(
    request.cookies.get(LOCALE_COOKIE)?.value,
    request.headers.get("accept-language"),
  );
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip the API proxy, Next internals and any file with an extension (favicon, images).
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
