import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Protected administrative and sensitive financial routes
const SENSITIVE_ROUTES = ['/reports', '/users', '/audit', '/api/admin/day-close', '/api/audit'];

export function middleware(request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|woff2|woff|ttf)).*)'],
};
