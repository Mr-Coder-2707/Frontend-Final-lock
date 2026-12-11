import { NextResponse, type NextRequest } from "next/server";
import {
  DEFAULT_LOCALE,
  isKnownUnprefixedRoute,
  localizedPath,
} from "@/lib/i18n/locales";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = `/${DEFAULT_LOCALE}`;
    return NextResponse.redirect(url);
  }

  if (isKnownUnprefixedRoute(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = localizedPath(DEFAULT_LOCALE, pathname);
    url.search = search;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api routes (/api/*)
     * - Next.js internals (_next/static, _next/image, favicon.ico, icon.png)
     * - metadata/crawler files (robots.txt, sitemap.xml, llms.txt)
     * - static files with extensions (e.g. .png, .svg, .css, .js, .json, .txt)
     */
    "/((?!api|_next/static|_next/image|favicon\\.ico|icon\\.png|robots\\.txt|sitemap\\.xml|llms\\.txt|.*\\..*).*)",
  ],
};
