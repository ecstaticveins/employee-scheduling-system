import { BarChart3 } from "lucide-react";

export default function AnalyticsPage() {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-ink">
            Analitik Bulanan
          </h1>
          <p className="mt-0.5 text-[13.5px] text-ink-secondary">
            Pantau distribusi shift, rasio Fairness, dan Fatigue Status kru per bulan.
          </p>
        </div>
        <span className="inline-flex items-center rounded-md bg-shift-hp-bg px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wide text-shift-hp-text">
          PLACEHOLDER · ANALYTICS
        </span>
      </div>

      <div
        className="rounded-xl border border-border-subtle bg-card p-6"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-bold text-ink">
              Dashboard Rincian Shift, Fairness &amp; Fatigue
            </h2>
            <p className="max-w-2xl text-[13.5px] leading-relaxed text-ink-secondary">
              Halaman ini disiapkan untuk rekap bulanan per karyawan (jumlah{" "}
              <span className="font-mono text-[12px] font-semibold text-ink">
                P, M, S, HP, HP/S, MOD, OFF
              </span>{" "}
              dan tugas cabang luar), indikator pemerataan beban kerja, serta deteksi
              potensi kelelahan lintas minggu.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
