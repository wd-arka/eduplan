import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, roleLevel, verifyAuthToken, type AppRole } from "@/lib/auth-edge";

const PUBLIC_PATHS = new Set([
  "/logowanie",
  "/api/auth/login",
  "/api/health",
]);

function isPublicAsset(pathname: string) {
  return (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  );
}

function loginRedirect(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/logowanie";
  url.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicAsset(pathname)) return NextResponse.next();

  const token = request.cookies.get(AUTH_COOKIE)?.value;
  let claims: Awaited<ReturnType<typeof verifyAuthToken>> | null = null;

  if (token) {
    try {
      claims = await verifyAuthToken(token);
    } catch {
      claims = null;
    }
  }

  if (pathname === "/logowanie") {
    if (claims) {
      const url = request.nextUrl.clone();
      url.pathname = claims.mustChangePassword ? "/zmiana-hasla" : "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  if (!claims) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Brak aktywnej sesji." }, { status: 401 });
    }
    return loginRedirect(request);
  }

  const role = claims.role as AppRole;
  const mustChangePassword = Boolean(claims.mustChangePassword);
  const changePasswordAllowed = pathname === "/zmiana-hasla" || pathname === "/api/auth/change-password" || pathname === "/api/auth/logout" || pathname === "/api/auth/me";

  if (mustChangePassword && !changePasswordAllowed) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Najpierw zmień hasło tymczasowe." }, { status: 428 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/zmiana-hasla";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if ((pathname === "/uzytkownicy" || pathname.startsWith("/api/users")) && role !== "ADMIN") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Ta funkcja jest dostępna tylko dla administratora." }, { status: 403 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const isWrite = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());
  const isAuthOperation = pathname.startsWith("/api/auth/");
  if (pathname.startsWith("/api/") && isWrite && !isAuthOperation && roleLevel(role) < roleLevel("TESTER")) {
    return NextResponse.json({ message: "Konto podglądowe nie może zapisywać zmian." }, { status: 403 });
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-eduplan-user-id", claims.sub || "");
  requestHeaders.set("x-eduplan-user-role", role);
  requestHeaders.set("x-eduplan-user-login", claims.login || "");

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)"],
};
