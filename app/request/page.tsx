import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDaysISO, getTodayWIBISO } from "@/lib/date-utils";
import { CrewRequestPortal } from "@/components/request/CrewRequestPortal";

export const metadata: Metadata = {
  title: "Portal Pengajuan Kru — XXI Shift Planner (TSM Rungkut)",
  description:
    "Formulir pengajuan libur (OFF) dan tukar shift kru bioskop XXI Transmart Rungkut.",
};

function CrewPortalSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[520px] space-y-5 px-4 py-6 sm:py-8">
      <div className="h-32 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
      <div className="h-96 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
    </div>
  );
}

async function CrewRequestLoader() {
  const supabase = await createClient();

  const [divisionsRes, employeesRes] = await Promise.all([
    supabase
      .from("divisions")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("employees")
      .select("id, name, division_id, is_active")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  if (divisionsRes.error || employeesRes.error) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-8">
        <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-5 text-[13.5px] text-status-danger-text">
          Gagal memuat daftar kru dari server. Silakan muat ulang halaman atau
          hubungi SPV jika kendala berlanjut.
        </div>
      </div>
    );
  }

  // Safe after dynamic cookie + DB IO boundary inside Suspense
  const todayWIB = getTodayWIBISO();
  const tomorrowWIB = addDaysISO(todayWIB, 1);
  const plus14DaysWIB = addDaysISO(todayWIB, 14);

  return (
    <CrewRequestPortal
      divisions={divisionsRes.data ?? []}
      employees={employeesRes.data ?? []}
      tomorrowWIB={tomorrowWIB}
      plus14DaysWIB={plus14DaysWIB}
    />
  );
}

export default function RequestPortalPage() {
  return (
    <main className="min-h-screen bg-canvas">
      <Suspense fallback={<CrewPortalSkeleton />}>
        <CrewRequestLoader />
      </Suspense>
    </main>
  );
}
