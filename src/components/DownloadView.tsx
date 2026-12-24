import React from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
  ReceiptText,
} from 'lucide-react';
import { SOTemplate } from '../lib/soEngine';

export type DownloadTemplateChoice = 'so_daily' | 'sales';

interface DownloadViewProps {
  selectedChoice: DownloadTemplateChoice;
  onSelectChoice: (choice: DownloadTemplateChoice) => void;
  embeddedSoTemplate: SOTemplate | null;
  soTemplateLoading: boolean;
  soTemplateError: string | null;
  embeddedSalesTemplate: SOTemplate | null;
  salesTemplateLoading: boolean;
  salesTemplateError: string | null;
  exporting: boolean;
  message: { text: string; isError: boolean } | null;
  onDownloadSelected: () => void;
}

export const DownloadView: React.FC<DownloadViewProps> = ({
  selectedChoice,
  onSelectChoice,
  embeddedSoTemplate,
  soTemplateLoading,
  soTemplateError,
  embeddedSalesTemplate,
  salesTemplateLoading,
  salesTemplateError,
  exporting,
  message,
  onDownloadSelected,
}) => {
  const soFilename = 'Template SO DAILY.xlsm';
  const salesFilename = 'TEMPLATE SO SALLES.xlsm';

  const activeFilename =
    selectedChoice === 'so_daily' ? soFilename : salesFilename;

  const canDownloadCurrent =
    selectedChoice === 'so_daily'
      ? !!embeddedSoTemplate && !exporting
      : !!embeddedSalesTemplate && !exporting;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <section className="space-y-1 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
          Download Template
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Pilih template yang ingin diunduh. Kedua template langsung tersedia
          tanpa perlu unggah file, lengkap dengan rumus utuh, tombol SALIN, VBA
          3 pintu, cek masa berlaku, dan kunci password VBA.
        </p>
      </section>

      {/* Template Choice Cards */}
      <section aria-label="Pilih template">
        <div
          role="radiogroup"
          aria-label="Pilihan template download"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {/* Option 1: Template SO Daily */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedChoice === 'so_daily'}
            onClick={() => onSelectChoice('so_daily')}
            className={`text-left rounded-xl border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              selectedChoice === 'so_daily'
                ? 'border-teal-600 dark:border-teal-400 bg-teal-50/50 dark:bg-teal-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    selectedChoice === 'so_daily'
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Template SO Daily
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Template kosong 2 sheet (ESB &amp; Report), rumus utuh,
                    tombol SALIN + VBA 3 pintu + masa berlaku + kunci password VBA.
                  </p>
                </div>
              </div>
              <span
                className={`mt-1 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedChoice === 'so_daily'
                    ? 'border-teal-700 dark:border-teal-400'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {selectedChoice === 'so_daily' && (
                  <span className="w-2 h-2 rounded-full bg-teal-700 dark:bg-teal-400" />
                )}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {soFilename}
              </span>
              {soTemplateLoading ? (
                <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  Memuat…
                </span>
              ) : soTemplateError ? (
                <span className="text-red-600 dark:text-red-400 whitespace-nowrap shrink-0">
                  Gagal muat
                </span>
              ) : embeddedSoTemplate ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                  Siap · {embeddedSoTemplate.items.length} barang
                </span>
              ) : null}
            </div>
          </button>

          {/* Option 2: Template Salles */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedChoice === 'sales'}
            onClick={() => onSelectChoice('sales')}
            className={`text-left rounded-xl border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              selectedChoice === 'sales'
                ? 'border-teal-600 dark:border-teal-400 bg-teal-50/50 dark:bg-teal-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    selectedChoice === 'sales'
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ReceiptText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Template Salles
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Template 4 kolom (No, Nama Barang, Unit, Penjualan ESB),
                    tombol SALIN + VBA 3 pintu + masa berlaku + kunci password VBA.
                  </p>
                </div>
              </div>
              <span
                className={`mt-1 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedChoice === 'sales'
                    ? 'border-teal-700 dark:border-teal-400'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {selectedChoice === 'sales' && (
                  <span className="w-2 h-2 rounded-full bg-teal-700 dark:bg-teal-400" />
                )}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {salesFilename}
              </span>
              {salesTemplateLoading ? (
                <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  Memuat…
                </span>
              ) : salesTemplateError ? (
                <span className="text-red-600 dark:text-red-400 whitespace-nowrap shrink-0">
                  Gagal muat
                </span>
              ) : embeddedSalesTemplate ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                  Siap · {embeddedSalesTemplate.items.length} barang
                </span>
              ) : null}
            </div>
          </button>
        </div>
      </section>

      {/* Details & Download Action Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          <div className="pb-3 flex items-start justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">
              Nama File Unduhan
            </dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 text-right">
              {activeFilename}
            </dd>
          </div>
          <div className="py-3 flex items-start justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">
              Struktur &amp; Data
            </dt>
            <dd className="text-slate-900 dark:text-slate-100 text-right">
              {selectedChoice === 'so_daily'
                ? `2 sheet (HITUNG-HITUNGAN DARI ESB & REPORT) · 11 kolom · ${embeddedSoTemplate ? embeddedSoTemplate.items.length : 32} barang · Rumus utuh`
                : `4 kolom (No, Product Name, Unit, Penjualan ESB) · ${embeddedSalesTemplate ? embeddedSalesTemplate.items.length : 32} barang · Siap salin dari ESB`}
            </dd>
          </div>
          <div className="pt-3 flex items-start justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Makro &amp; Proteksi</span>
            </dt>
            <dd className="text-slate-900 dark:text-slate-100 text-right">
              Tombol SALIN · VBA 3 Pintu + Masa Berlaku · Kunci Password VBA
            </dd>
          </div>
        </dl>

        <div className="space-y-3 pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {message ? (
            <div
              className={`flex items-center gap-2 text-xs font-medium ${
                message.isError
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {!message.isError && (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          ) : (
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
              File akan langsung diunduh dalam format Excel Macro (.xlsm).
            </span>
          )}

          <button
            type="button"
            onClick={onDownloadSelected}
            disabled={!canDownloadCurrent}
            className="w-full sm:w-auto sm:min-w-[240px] h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 active:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>
              {exporting
                ? 'Menyiapkan File…'
                : selectedChoice === 'so_daily'
                  ? 'Download Template SO Daily'
                  : 'Download Template Salles'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};
