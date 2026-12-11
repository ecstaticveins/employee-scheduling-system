import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Masuk SPV — XXI Shift Planner (TSM Rungkut)",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div
          className="rounded-xl border border-border-subtle bg-card p-6 sm:p-7"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <CalendarDays className="h-5 w-5" />
            </div>
            <span className="mb-1 inline-flex items-center rounded-md bg-sunken px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-ink-secondary">
              TSM RUNGKUT · INTERNAL SPV
            </span>
            <h1 className="mt-1 text-[20px] font-bold tracking-tight text-ink">
              XXI Shift Planner
            </h1>
            <p className="mt-1 text-[13px] text-ink-secondary">
              Masuk menggunakan akun Supervisor untuk mengelola jadwal mingguan
              kru.
            </p>
          </div>

          <LoginForm />
        </div>

        <p className="mt-4 text-center text-[12px] text-ink-muted">
          Akses terbatas untuk Supervisor Operasional XXI Transmart Rungkut.
        </p>
      </div>
    </main>
  );
}
