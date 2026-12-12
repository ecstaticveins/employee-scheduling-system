import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarRange } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatIndonesianDateRange } from "@/lib/date-utils";
import { StatusBadge } from "@/components/schedule/StatusBadge";
import { CreateScheduleButton } from "@/components/schedule/CreateScheduleModal";

export async function ScheduleList() {
  const supabase = await createClient();
  const { data: schedules, error } = await supabase
    .from("schedules")
    .select("id, start_date, end_date, status, updated_at")
    .order("start_date", { ascending: false });

  if (error) {
    return (
      <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-5 text-[13.5px] text-status-danger-text">
        Gagal memuat daftar jadwal dari server. Silakan muat ulang halaman.
      </div>
    );
  }

  if (!schedules || schedules.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-card px-6 py-12 text-center"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <CalendarRange className="h-6 w-6" />
        </div>
        <h2 className="text-[16px] font-bold text-ink">
          Belum Ada Periode Jadwal
        </h2>
        <p className="mt-1 max-w-md text-[13.5px] text-ink-secondary">
          Mulai susun jadwal mingguan kru TSM Rungkut dengan memilih tanggal
          hari Senin pertama. Shift default Security dan Backup akan terisi
          otomatis.
        </p>
        <div className="mt-5">
          <CreateScheduleButton label="Buat Jadwal Minggu Pertama" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {schedules.map((schedule) => (
        <article
          key={schedule.id}
          className="flex flex-col justify-between rounded-xl border border-border-subtle bg-card p-4 transition-colors hover:border-border-strong"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-ink-secondary">
                <CalendarDays className="h-4 w-4 shrink-0 text-brand" />
                <span className="font-mono text-[11.5px] font-medium tabular-nums">
                  {schedule.start_date} – {schedule.end_date}
                </span>
              </div>
              <StatusBadge status={schedule.status} />
            </div>

            <h2 className="mt-2.5 text-[16px] font-bold tracking-tight text-ink tabular-nums">
              {formatIndonesianDateRange(schedule.start_date, schedule.end_date)}
            </h2>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
            <span className="text-[12px] text-ink-muted">Senin – Minggu</span>
            <Link
              href={`/schedule/${schedule.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-3 py-1.5 text-[12.5px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
            >
              <span>Buka Jadwal</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
