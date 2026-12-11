"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CalendarRange, Database } from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Jadwal Mingguan",
    icon: CalendarRange,
  },
  {
    href: "/analytics",
    label: "Analitik Bulanan",
    icon: BarChart3,
  },
  {
    href: "/settings",
    label: "Master Data",
    icon: Database,
  },
] as const;

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi utama"
      className="flex items-center gap-1 overflow-x-auto"
    >
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const isActive =
          href === "/"
            ? pathname === "/" || pathname.startsWith("/schedule")
            : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors ${
              isActive
                ? "bg-brand-soft font-semibold text-brand"
                : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
