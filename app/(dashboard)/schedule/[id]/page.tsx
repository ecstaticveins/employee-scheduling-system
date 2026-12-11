import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarRange, Table2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getIndonesianDayName, getWeekDatesISO } from "@/lib/date-utils";
import { ScheduleDetailHeader } from "@/components/schedule/ScheduleDetailHeader";

function ScheduleDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
      <div className="h-64 animate-pulse rounded-xl border border-border-subtle bg-card p-6" />
    </div>
  );
}

async function ScheduleDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [scheduleRes, entriesCountRes] = await Promise.all([
    supabase
      .from("schedules")
      .select("id, start_date, end_date, status, notes")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("shift_entries")
      .select("id", { count: "exact", head: true })
      .eq("schedule_id", id),
  ]);

  if (scheduleRes.error || !scheduleRes.data) {
    return (
      <div
        className="rounded-xl border border-border-subtle bg-card p-8 text-center"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-shift-off-bg text-shift-off-text">
          <CalendarRange className="h-5 w-5" />
        </div>
        <h1 className="text-[18px] font-bold text-ink">
          Jadwal Tidak Ditemukan
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-secondary">
          Periode jadwal yang Anda cari tidak tersedia atau telah dihapus.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Jadwal</span>
        </Link>
      </div>
    );
  }

  const schedule = scheduleRes.data;
  const weekDates = getWeekDatesISO(schedule.start_date);
  const entryCount = entriesCountRes.count ?? 0;

  return (
    <div className="space-y-4">
      <ScheduleDetailHeader
        scheduleId={schedule.id}
        startDate={schedule.start_date}
        endDate={schedule.end_date}
        status={schedule.status}
      />

      <div
        className="rounded-xl border border-border-subtle bg-card p-5 sm:p-6"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Table2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-ink">
                Area Matriks Jadwal (Slice 1.3)
              </h2>
              <p className="text-[12.5px] text-ink-secondary">
                Kerangka periode aktif siap. Grid interaktif{" "}
                <span className="font-mono text-[12px] text-ink">
                  ScheduleMatrix
                </span>{" "}
                akan dipasang di area ini.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-md bg-sunken px-2.5 py-1 font-mono text-[11.5px] font-semibold text-ink-secondary tabular-nums">
            {entryCount} shift_entries tersimpan
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-7">
          {weekDates.map((date) => (
            <div
              key={date}
              className="rounded-lg border border-border-subtle bg-sunken px-3 py-2 text-center"
            >
              <div className="text-[12px] font-semibold text-ink">
                {getIndonesianDayName(date)}
              </div>
              <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {date}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ScheduleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <section>
      <Suspense fallback={<ScheduleDetailSkeleton />}>
        <ScheduleDetailContent params={params} />
      </Suspense>
    </section>
  );
}
