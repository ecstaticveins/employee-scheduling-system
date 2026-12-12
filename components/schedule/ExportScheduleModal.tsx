"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ImageDown,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { useScheduleStore } from "@/store/useScheduleStore";
import { ExportCanvas } from "@/components/schedule/ExportCanvas";

export function ExportScheduleButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        <ImageDown className="h-4 w-4" />
        <span>Ekspor Gambar AM</span>
      </button>

      {isOpen && <ExportScheduleModal onClose={() => setIsOpen(false)} />}
    </>
  );
}

function ExportScheduleModal({ onClose }: { onClose: () => void }) {
  const schedule = useScheduleStore((s) => s.schedule);
  const divisions = useScheduleStore((s) => s.divisions);
  const employees = useScheduleStore((s) => s.employees);
  const entries = useScheduleStore((s) => s.entries);
  const dailyTasks = useScheduleStore((s) => s.dailyTasks);
  const homeBranchCode = useScheduleStore((s) => s.homeBranchCode);

  const exportRef = useRef<HTMLDivElement>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<
    "idle" | "copying" | "copied" | "error"
  >("idle");
  const [copyErrorText, setCopyErrorText] = useState<string | null>(null);

  const generatePng = useCallback(async () => {
    const node = exportRef.current;
    if (!node) return;

    setIsGenerating(true);
    setErrorMessage(null);
    setCopyFeedback("idle");
    setCopyErrorText(null);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );

      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        width: 1200,
        backgroundColor: "#FFFFFF",
        cacheBust: true,
      });

      setPreviewDataUrl(dataUrl);
    } catch {
      setErrorMessage(
        "Gagal merender gambar PNG jadwal. Silakan coba muat ulang pratinjau."
      );
    } finally {
      setIsGenerating(false);
    }
  }, []);

  useEffect(() => {
    if (schedule) {
      void generatePng();
    } else {
      setIsGenerating(false);
    }
  }, [schedule, generatePng]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleDownload() {
    if (!previewDataUrl || !schedule) return;
    const link = document.createElement("a");
    link.href = previewDataUrl;
    link.download = `jadwal-xxi-tsm-${schedule.start_date}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function handleCopyToClipboard() {
    if (!previewDataUrl) return;
    setCopyErrorText(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard?.write ||
      typeof ClipboardItem === "undefined"
    ) {
      setCopyFeedback("error");
      setCopyErrorText(
        "Browser ini belum mendukung salin gambar ke clipboard. Gunakan tombol Unduh PNG."
      );
      return;
    }

    setCopyFeedback("copying");
    try {
      const response = await fetch(previewDataUrl);
      const blob = await response.blob();
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/png": blob,
        }),
      ]);
      setCopyFeedback("copied");
      setTimeout(() => {
        setCopyFeedback((prev) => (prev === "copied" ? "idle" : prev));
      }, 3000);
    } catch {
      setCopyFeedback("error");
      setCopyErrorText(
        "Izin clipboard ditolak browser. Gunakan tombol Unduh PNG sebagai alternatif."
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 backdrop-blur-[1px] sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Off-screen fixed 1200px container for consistent high-res PNG capture */}
      {schedule && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: "-10000px",
            top: 0,
            width: "1200px",
            pointerEvents: "none",
            zIndex: -1,
          }}
        >
          <ExportCanvas
            ref={exportRef}
            schedule={schedule}
            divisions={divisions}
            employees={employees}
            entries={entries}
            dailyTasks={dailyTasks}
            homeBranchCode={homeBranchCode}
          />
        </div>
      )}

      <div
        className="flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-xl border border-border-subtle bg-card"
        style={{ boxShadow: "var(--shadow-overlay)" }}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
          <div>
            <h2
              id="export-modal-title"
              className="text-[16px] font-bold text-ink"
            >
              Pratinjau Ekspor PNG — Area Manager
            </h2>
            <p className="text-[12px] text-ink-secondary">
              Kanvas tetap{" "}
              <span className="font-mono font-semibold text-ink">1200px</span>{" "}
              (2x Retina PNG) siap kirim ke WhatsApp tanpa terpotong.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau ekspor"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preview Area */}
        <div className="flex-1 overflow-auto bg-canvas p-4 sm:p-5">
          {!schedule ? (
            <div className="rounded-lg border border-border-subtle bg-card p-8 text-center text-[13px] text-ink-secondary">
              Data jadwal masih dimuat. Silakan tutup dan buka kembali dalam
              beberapa detik.
            </div>
          ) : isGenerating ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2.5 rounded-xl border border-border-subtle bg-card">
              <Loader2 className="h-6 w-6 animate-spin text-brand" />
              <span className="text-[13px] font-medium text-ink-secondary">
                Merender gambar jadwal resolusi tinggi...
              </span>
            </div>
          ) : errorMessage ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-status-danger-border bg-status-danger-bg p-6 text-center text-[13px] text-status-danger-text">
              <AlertCircle className="h-6 w-6" />
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => void generatePng()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-3 text-[12.5px] font-semibold text-ink shadow-xs hover:bg-sunken"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Render Ulang</span>
              </button>
            </div>
          ) : previewDataUrl ? (
            <div className="overflow-hidden rounded-lg border border-border-strong bg-white shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewDataUrl}
                alt={`Pratinjau Jadwal XXI TSM Rungkut ${schedule.start_date}`}
                className="block h-auto w-full"
              />
            </div>
          ) : null}
        </div>

        {/* Modal Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-card px-5 py-3.5">
          <div className="text-[12px]">
            {copyFeedback === "copied" && (
              <span className="inline-flex items-center gap-1.5 font-medium text-status-success-text">
                <Check className="h-4 w-4" />
                Gambar disalin! Siap paste (Ctrl/Cmd+V) ke WhatsApp.
              </span>
            )}
            {copyFeedback === "error" && copyErrorText && (
              <span className="inline-flex items-center gap-1.5 font-medium text-status-danger-text">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {copyErrorText}
              </span>
            )}
            {copyFeedback === "idle" && schedule && (
              <span className="font-mono text-[11.5px] text-ink-muted">
                File: jadwal-xxi-tsm-{schedule.start_date}.png
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void generatePng()}
              disabled={isGenerating || !schedule}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-card px-3 text-[12.5px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Segarkan</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyToClipboard()}
              disabled={
                isGenerating || !previewDataUrl || copyFeedback === "copying"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-soft px-3.5 text-[13px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copyFeedback === "copying" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : copyFeedback === "copied" ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>
                {copyFeedback === "copied"
                  ? "Tersalin ke Clipboard"
                  : "Salin Gambar ke Clipboard"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating || !previewDataUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>Unduh PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
