import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { SettingsManager } from "@/components/settings/SettingsManager";

function SettingsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-14 animate-pulse rounded-xl border border-border-subtle bg-card p-3" />
      <div className="h-72 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
    </div>
  );
}

async function SettingsContent() {
  const supabase = await createClient();

  const [divisionsRes, employeesRes, branchesRes] = await Promise.all([
    supabase
      .from("divisions")
      .select("id, name, sort_order, created_at")
      .order("sort_order", { ascending: true }),
    supabase
      .from("employees")
      .select(
        "id, division_id, name, jobdesk, is_backup, default_shift, is_active, sort_order, pin_code, created_at"
      )
      .order("sort_order", { ascending: true }),
    supabase
      .from("branches")
      .select("code, name, is_home_branch, is_active, created_at")
      .order("is_home_branch", { ascending: false })
      .order("code", { ascending: true }),
  ]);

  if (divisionsRes.error || employeesRes.error || branchesRes.error) {
    return (
      <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-5 text-[13.5px] text-status-danger-text">
        Gagal memuat Master Data dari database. Silakan muat ulang halaman.
      </div>
    );
  }

  return (
    <SettingsManager
      divisions={divisionsRes.data ?? []}
      employees={employeesRes.data ?? []}
      branches={branchesRes.data ?? []}
    />
  );
}

export default function SettingsPage() {
  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-ink">
          Master Data
        </h1>
        <p className="mt-0.5 text-[13.5px] text-ink-secondary">
          Kelola daftar kru aktif per divisi dan kode cabang tujuan perbantuan
          (luar cabang) XXI TSM Rungkut.
        </p>
      </div>

      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </section>
  );
}
