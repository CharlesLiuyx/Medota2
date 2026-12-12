import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, LOCALE_HEADER, resolveLocale } from "@/i18n/locale";

export function proxy(request: NextRequest) {
  // Old bookmarks enter the normal catalog, with no separate page or data access.
  if (request.nextUrl.pathname === "/research/review") {
    const params = request.nextUrl.searchParams;
    const slug = /^npc_dota_hero_([a-z0-9_]+)$/.exec(
      params.get("hero") ?? "",
    )?.[1];
    const target = new URL(slug ? "/heroes/" + slug : "/heroes", request.url);
    target.searchParams.set(
      "lang",
      resolveLocale(
        params.get("lang"),
        request.cookies.get(LOCALE_COOKIE)?.value,
      ),
    );
    return NextResponse.redirect(target);
  }
  const headers = new Headers(request.headers);
  headers.set(
    LOCALE_HEADER,
    resolveLocale(
      request.nextUrl.searchParams.get("lang"),
      request.cookies.get(LOCALE_COOKIE)?.value,
    ),
  );
  return NextResponse.next({ request: { headers } });
}
export const config = {
  matcher: [
    "/((?!api/|_next/|valve-assets/|map/assets/|favicon.ico|icon.svg|apple-icon.png).*)",
  ],
};
