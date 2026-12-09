/** Routes that work without a session. Everything else needs one (see proxy.ts). */
export const PUBLIC_ROUTES = ['/login'];

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}
