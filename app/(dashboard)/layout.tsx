import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { NavLinks } from "@/components/layout/NavLinks";
import { UserSessionControls } from "@/components/layout/UserSessionControls";

function UserSessionSkeleton() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="hidden h-7 w-36 animate-pulse rounded-lg bg-sunken sm:block" />
      <div className="h-8 w-20 animate-pulse rounded-lg bg-sunken" />
    </div>
  );
}

function NavLinksSkeleton() {
  return (
    <div className="flex items-center gap-1">
      <div className="h-8 w-28 animate-pulse rounded-lg bg-sunken" />
      <div className="h-8 w-28 animate-pulse rounded-lg bg-sunken" />
      <div className="h-8 w-24 animate-pulse rounded-lg bg-sunken" />
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-card">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 text-ink"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <CalendarDays className="h-4 w-4" />
              </span>
              <span className="text-[14px] font-bold tracking-tight sm:text-[15px]">
                XXI Shift Planner — TSM Rungkut
              </span>
            </Link>

            <div className="hidden md:block">
              <Suspense fallback={<NavLinksSkeleton />}>
                <NavLinks />
              </Suspense>
            </div>
          </div>

          <Suspense fallback={<UserSessionSkeleton />}>
            <UserSessionControls />
          </Suspense>
        </div>

        <div className="border-t border-border-subtle px-3 py-1.5 md:hidden">
          <Suspense fallback={<NavLinksSkeleton />}>
            <NavLinks />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-3 py-5 sm:px-6 sm:py-6">
        {children}
      </main>
    </div>
  );
}
