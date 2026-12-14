import { Suspense } from "react";
import { ScheduleList } from "@/components/schedule/ScheduleList";
import { TodayOperationalSummary } from "@/components/schedule/TodayOperationalSummary";
import { CreateScheduleButton } from "@/components/schedule/CreateScheduleModal";

function TodaySummarySkeleton() {
  return (
    <div className="h-44 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
  );
}

function ScheduleListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          key={index}
          className="h-36 animate-pulse rounded-xl border border-border-subtle bg-card p-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-36 rounded bg-sunken" />
            <div className="h-5 w-16 rounded bg-sunken" />
          </div>
          <div className="mt-3 h-5 w-48 rounded bg-sunken" />
          <div className="mt-6 h-8 w-full rounded bg-sunken" />
        </div>
      ))}
    </div>
  );
}

export default function ScheduleHomePage() {
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-ink">
            Jadwal Mingguan
          </h1>
          <p className="mt-0.5 text-[13.5px] text-ink-secondary">
            Daftar periode jadwal Senin–Minggu operasional XXI TSM Rungkut.
          </p>
        </div>

        <CreateScheduleButton />
      </div>

      <Suspense fallback={<TodaySummarySkeleton />}>
        <TodayOperationalSummary />
      </Suspense>

      <Suspense fallback={<ScheduleListSkeleton />}>
        <ScheduleList />
      </Suspense>
    </section>
  );
}
