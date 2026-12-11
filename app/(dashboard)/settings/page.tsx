import { Database } from "lucide-react";

export default function SettingsPage() {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-ink">
            Master Data
          </h1>
          <p className="mt-0.5 text-[13.5px] text-ink-secondary">
            Kelola daftar karyawan aktif, divisi, dan cabang tugas perbantuan (BKO).
          </p>
        </div>
        <span className="inline-flex items-center rounded-md bg-shift-full-bg px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wide text-shift-full-text">
          PLACEHOLDER · MASTER DATA
        </span>
      </div>

      <div
        className="rounded-xl border border-border-subtle bg-card p-6"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Database className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-bold text-ink">
              Pengaturan Karyawan &amp; Cabang
            </h2>
            <p className="max-w-2xl text-[13.5px] leading-relaxed text-ink-secondary">
              Halaman ini disiapkan untuk pengelolaan data karyawan (
              <span className="font-mono text-[12px] font-semibold text-ink">
                employees
              </span>
              ) termasuk urutan baris &amp; status aktif, serta daftar cabang luar (
              <span className="font-mono text-[12px] font-semibold text-ink">
                branches
              </span>
              : RKT, RYL, NGL, dll.).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
