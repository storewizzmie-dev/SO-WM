import React, { memo, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  FileSpreadsheet,
  LayoutGrid,
  Link2,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ESBData,
  ESBMatchResult,
  ItemInputs,
  SOItem,
  SOStateMap,
  SOTemplate,
  StationImportResult,
  calcItem,
  fmt,
  itemKey,
  norm,
} from '../lib/soEngine';
import { FileDropCard } from './FileDropCard';

type FilterMode = 'all' | 'filled' | 'variance';
type DesktopViewMode = 'table' | 'cards';

interface StokOpnameViewProps {
  soDate: string;
  onDateChange: (val: string) => void;
  statusUrl: string;
  onStatusUrlChange: (val: string) => void;
  template: SOTemplate | null;
  templateStatus: string;
  templateError: boolean;
  templateLoading: boolean;
  onUploadTemplate: (file: File) => void;
  esb: ESBData | null;
  esbStatus: string;
  esbError: boolean;
  esbLoading: boolean;
  esbMatch: ESBMatchResult;
  onUploadESB: (file: File) => void;
  stationStatus: string;
  stationError: boolean;
  stationLoading: boolean;
  stationResult: StationImportResult | null;
  onUploadStation: (file: File) => void;
  pasteResult: StationImportResult | null;
  pasteError: string | null;
  onPasteStationText: (text: string) => void;
  soState: SOStateMap;
  onUpdateField: (key: string, field: keyof ItemInputs, value: string) => void;
  onClearAll: () => void;
}

const sanitizeNumericExpr = (raw: string) =>
  raw.replace(/[^0-9.,+\-*/()×\s]/g, '');

interface ItemRowProps {
  it: SOItem;
  k: string;
  inputs: ItemInputs;
  esbAutoVal: number | undefined;
  soState: SOStateMap;
  esbK: Record<string, number>;
  onUpdateField: (key: string, field: keyof ItemInputs, value: string) => void;
}

const SOTableRow = memo<ItemRowProps>(
  ({ it, k, inputs, esbAutoVal, soState, esbK, onUpdateField }) => {
    const c = calcItem(it, soState, esbK);
    const jPlaceholder = fmt(c.j.v) === '–' ? '0' : fmt(c.j.v);
    const kPlaceholder = esbAutoVal == null ? '0' : fmt(esbAutoVal);
    const diffState =
      Math.abs(c.n) < 0.005 ? 'neutral' : c.n > 0 ? 'plus' : 'minus';

    const handleChange =
      (field: keyof ItemInputs) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        onUpdateField(k, field, sanitizeNumericExpr(e.target.value));
      };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur();
      }
    };

    const inputCls =
      'w-full min-w-[76px] px-2 py-1.5 text-right font-mono tabular-nums text-[13px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15 dark:focus:ring-teal-400/20 transition-colors';

    return (
      <tr className="group border-b border-slate-100 dark:border-slate-800/80 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/80 py-2.5 pl-3 pr-2 align-middle text-center font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap w-11">
          {it.no}
        </td>
        <td className="sticky left-11 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/80 py-2.5 pl-2 pr-3 align-middle min-w-[200px] max-w-[260px] border-r border-slate-100 dark:border-slate-800">
          <div className="font-medium text-sm text-slate-900 dark:text-slate-100 leading-snug">
            {it.name}
          </div>
          {c.j.src && (
            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
              sisa kemarin {c.j.src}
            </div>
          )}
        </td>
        <td className="py-2.5 px-2.5 align-middle font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
          {it.code || '–'}
        </td>
        <td className="py-2.5 px-2.5 align-middle text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
          {it.category || '–'}
        </td>
        <td className="py-2.5 px-2.5 align-middle text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
          {it.subCategory || '–'}
        </td>
        <td className="py-2.5 px-2.5 align-middle text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
          {it.unit || '–'}
        </td>
        <td className="py-2 px-1.5 align-middle">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={inputs.g || ''}
            onChange={handleChange('g')}
            onKeyDown={handleKeyDown}
            aria-label={`Gudang ${it.name}`}
            className={inputCls}
          />
        </td>
        <td className="py-2 px-1.5 align-middle">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={inputs.h || ''}
            onChange={handleChange('h')}
            onKeyDown={handleKeyDown}
            aria-label={`Station ${it.name}`}
            className={inputCls}
          />
        </td>
        <td className="py-2.5 px-2.5 align-middle text-right font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
          {fmt(c.q)}
        </td>
        <td className="py-2 px-1.5 align-middle">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder={jPlaceholder}
            value={inputs.j || ''}
            onChange={handleChange('j')}
            onKeyDown={handleKeyDown}
            aria-label={`Sisa kemarin ${it.name}`}
            className={inputCls}
          />
        </td>
        <td className="py-2 px-1.5 align-middle">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder={kPlaceholder}
            value={inputs.k || ''}
            onChange={handleChange('k')}
            onKeyDown={handleKeyDown}
            aria-label={`Penjualan ESB ${it.name}`}
            className={inputCls}
          />
        </td>
        <td className="py-2 px-1.5 align-middle">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={inputs.l || ''}
            onChange={handleChange('l')}
            onKeyDown={handleKeyDown}
            aria-label={`Produk In belum ${it.name}`}
            className={inputCls}
          />
        </td>
        <td className="py-2.5 px-2.5 align-middle text-right font-mono tabular-nums text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
          {fmt(c.m)}
        </td>
        <td
          className={`py-2.5 pl-2.5 pr-4 align-middle text-right font-mono tabular-nums text-sm font-semibold whitespace-nowrap ${
            diffState === 'plus'
              ? 'text-emerald-700 dark:text-emerald-400'
              : diffState === 'minus'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {diffState === 'plus' && c.n > 0 ? `+${fmt(c.n)}` : fmt(c.n)}
        </td>
      </tr>
    );
  }
);

const SOCard = memo<ItemRowProps>(
  ({ it, k, inputs, esbAutoVal, soState, esbK, onUpdateField }) => {
    const c = calcItem(it, soState, esbK);
    const jPlaceholder = fmt(c.j.v) === '–' ? '0' : fmt(c.j.v);
    const kPlaceholder = esbAutoVal == null ? '0' : fmt(esbAutoVal);
    const diffState =
      Math.abs(c.n) < 0.005 ? 'neutral' : c.n > 0 ? 'plus' : 'minus';

    const handleChange =
      (field: keyof ItemInputs) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        onUpdateField(k, field, sanitizeNumericExpr(e.target.value));
      };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur();
      }
    };

    const fields: {
      key: keyof ItemInputs;
      label: string;
      placeholder?: string;
    }[] = [
      { key: 'g', label: 'Gudang' },
      { key: 'h', label: 'Station' },
      { key: 'l', label: 'Produk In belum' },
      { key: 'k', label: 'Penjualan ESB', placeholder: kPlaceholder },
      { key: 'j', label: 'Sisa kemarin', placeholder: jPlaceholder },
    ];

    return (
      <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500 mr-1.5">
                #{it.no}
              </span>
              {it.name}
            </h3>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {it.code && <span className="font-mono">{it.code}</span>}
              {it.category && (
                <>
                  {it.code && <span aria-hidden="true">·</span>}
                  <span>{it.category}</span>
                </>
              )}
              {it.subCategory && it.subCategory !== it.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{it.subCategory}</span>
                </>
              )}
              {it.unit && (
                <>
                  {(it.code || it.category) && <span aria-hidden="true">·</span>}
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {it.unit}
                  </span>
                </>
              )}
              {c.j.src && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400">
                    sisa kemarin {c.j.src}
                  </span>
                </>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Selisih
            </div>
            <div
              className={`font-mono tabular-nums text-sm font-bold ${
                diffState === 'plus'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : diffState === 'minus'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {diffState === 'plus' && c.n > 0 ? `+${fmt(c.n)}` : fmt(c.n)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-3.5">
          {fields.map((f) => (
            <label
              key={f.key}
              className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400"
            >
              <span className="truncate font-medium">{f.label}</span>
              <input
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                placeholder={f.placeholder}
                value={inputs[f.key] || ''}
                onChange={handleChange(f.key)}
                onKeyDown={handleKeyDown}
                className="w-full h-11 sm:h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15 dark:focus:ring-teal-400/20 transition-colors"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-2 pt-3 mt-3.5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Opname</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {fmt(c.q)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Penj. ESB</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {fmt(c.k == null ? null : c.k)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Stok ESB</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {fmt(c.m)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Selisih</div>
            <div
              className={`font-mono tabular-nums text-sm font-semibold mt-0.5 ${
                diffState === 'plus'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : diffState === 'minus'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {diffState === 'plus' && c.n > 0 ? `+${fmt(c.n)}` : fmt(c.n)}
            </div>
          </div>
        </div>
      </article>
    );
  }
);

export const StokOpnameView: React.FC<StokOpnameViewProps> = ({
  soDate,
  onDateChange,
  statusUrl,
  onStatusUrlChange,
  template,
  templateStatus,
  templateError,
  templateLoading,
  onUploadTemplate,
  esb,
  esbStatus,
  esbError,
  esbLoading,
  esbMatch,
  onUploadESB,
  stationStatus,
  stationError,
  stationLoading,
  stationResult,
  onUploadStation,
  pasteResult,
  pasteError,
  onPasteStationText,
  soState,
  onUpdateField,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [desktopView, setDesktopView] = useState<DesktopViewMode>('table');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [esbReportOpen, setEsbReportOpen] = useState(true);
  const [stationReportOpen, setStationReportOpen] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const clearTimerRef = useRef<number | null>(null);
  const quickTplInputRef = useRef<HTMLInputElement>(null);

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => {
        setConfirmClear(false);
      }, 4000);
      return;
    }
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    setConfirmClear(false);
    onClearAll();
  };

  const summary = useMemo(() => {
    if (!template) {
      return { total: 0, filled: 0, plus: 0, minus: 0 };
    }
    let filled = 0;
    let plus = 0;
    let minus = 0;
    for (const it of template.items) {
      const c = calcItem(it, soState, esbMatch.K);
      if (c.has) filled++;
      if (c.n >= 0.005) plus++;
      else if (c.n <= -0.005) minus++;
    }
    return { total: template.items.length, filled, plus, minus };
  }, [template, soState, esbMatch.K]);

  const filteredItems = useMemo(() => {
    if (!template) return [];
    const q = norm(search);
    return template.items.filter((it) => {
      if (
        q &&
        !norm(
          `${it.no} ${it.name} ${it.code} ${it.category} ${it.subCategory} ${it.unit}`
        ).includes(q)
      )
        return false;
      if (filter === 'all') return true;
      const c = calcItem(it, soState, esbMatch.K);
      if (filter === 'filled') return c.has;
      if (filter === 'variance') return Math.abs(c.n) >= 0.005;
      return true;
    });
  }, [template, search, filter, soState, esbMatch.K]);

  return (
    <div className="space-y-6">
      {/* Page Title, Date Selector & status.txt URL */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              Stok Opname Harian
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Unggah template, isi Gudang dan Station, tarik penjualan ESB, lalu
              unduh Excel dengan rumus yang sama.
            </p>
          </div>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 sm:w-52 shrink-0">
            <span>Tanggal (untuk nama file)</span>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={soDate}
                onChange={(e) => {
                  if (e.target.value) onDateChange(e.target.value);
                }}
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-sm focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15 dark:focus:ring-teal-400/20"
              />
            </div>
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Alamat status.txt (cek masa berlaku tombol SALIN)</span>
          <div className="relative">
            <Link2 className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={statusUrl}
              onChange={(e) => onStatusUrlChange(e.target.value)}
              placeholder="https://akun.github.io/repo/status.txt"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs sm:text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15 dark:focus:ring-teal-400/20"
            />
          </div>
        </label>
      </section>

      {/* 3-Step Upload Row */}
      <section aria-label="Unggah file sumber">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <FileDropCard
            step="1"
            title="Template (SO_DAILY)"
            accept=".xlsx,.xlsm"
            status={templateStatus}
            isLoaded={!!template}
            isError={templateError}
            isLoading={templateLoading}
            onFileSelect={onUploadTemplate}
          />
          <FileDropCard
            step="2"
            title="Penjualan ESB"
            accept=".xlsx,.xls"
            status={esbStatus}
            isLoaded={!!esb}
            isError={esbError}
            isLoading={esbLoading}
            onFileSelect={onUploadESB}
          />
          <FileDropCard
            step="3"
            title="Data Station (opsional)"
            accept=".xlsx,.xls"
            status={stationStatus}
            isLoaded={!!stationResult && !stationError}
            isError={stationError}
            isLoading={stationLoading}
            disabled={!template}
            disabledHint={
              !template && !stationError
                ? 'Unggah template SO_DAILY terlebih dahulu.'
                : undefined
            }
            onFileSelect={onUploadStation}
          />
        </div>

        {/* ESB & Station Diagnostics */}
        {((esb && template) || stationResult) && (
          <div className="mt-3.5 space-y-2.5">
            {esb && template && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setEsbReportOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-colors"
                >
                  <span className="leading-relaxed">
                    Penjualan terisi untuk{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {Object.keys(esbMatch.K).length}
                    </strong>{' '}
                    baris ·{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {esbMatch.missing.length}
                    </strong>{' '}
                    barang tidak ditemukan di file ESB ·{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {esbMatch.fuzzy.length}
                    </strong>{' '}
                    dicocokkan dengan nama mirip
                  </span>
                  {esbReportOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {esbReportOpen &&
                  (esbMatch.fuzzy.length > 0 || esbMatch.missing.length > 0) && (
                    <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                      {esbMatch.fuzzy.length > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Cocok mirip (cek):
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-[11px]">
                            {esbMatch.fuzzy.map(([a, b], idx) => (
                              <div key={idx} className="truncate">
                                {a} ← {b}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {esbMatch.missing.length > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Tidak ada penjualan:
                          </div>
                          <p className="leading-relaxed">
                            {esbMatch.missing.join(', ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}

            {stationResult && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setStationReportOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-colors"
                >
                  <span className="leading-relaxed">
                    Station:{' '}
                    <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {stationResult.filled}
                    </strong>{' '}
                    terisi ·{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {stationResult.skipped}
                    </strong>{' '}
                    dilewati (kosong atau “-”) ·{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {stationResult.notFound.length}
                    </strong>{' '}
                    tidak ditemukan di template
                  </span>
                  {stationReportOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {stationReportOpen &&
                  (stationResult.fuzzy.length > 0 ||
                    stationResult.notFound.length > 0) && (
                    <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                      {stationResult.fuzzy.length > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Cocok mirip (cek):
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-[11px]">
                            {stationResult.fuzzy.map(([a, b], idx) => (
                              <div key={idx} className="truncate">
                                {a} → {b}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {stationResult.notFound.length > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Tidak ditemukan:
                          </div>
                          <p className="leading-relaxed">
                            {stationResult.notFound.join(', ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Empty State before template uploaded */}
      {!template ? (
        <section className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-8 sm:p-12 text-center">
          <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto mb-4">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Mulai dengan mengunggah template SO_DAILY
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
            Daftar barang, satuan, rumus gudang & station, serta sisa kemarin
            akan terbaca otomatis dari sheet{' '}
            <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
              HITUNG-HITUNGAN DARI ESB
            </span>
            .
          </p>
          <input
            ref={quickTplInputRef}
            type="file"
            accept=".xlsx,.xlsm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onUploadTemplate(f);
            }}
          />
          <button
            type="button"
            onClick={() => quickTplInputRef.current?.click()}
            className="mt-5 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
          >
            Unggah Template SO_DAILY
          </button>
        </section>
      ) : (
        <>
          {/* Summary Metric Strip (Single-Elevation Hairline Grid) */}
          <section
            aria-label="Ringkasan opname"
            className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800"
          >
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Total Barang
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-50 mt-1">
                {summary.total}
              </div>
            </div>
            <div className="p-4 border-l lg:border-l-0 border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Sudah Diisi
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1">
                {summary.filled}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Selisih Plus
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {summary.plus}
              </div>
            </div>
            <div className="p-4 border-l lg:border-l-0 border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Selisih Minus
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                {summary.minus}
              </div>
            </div>
          </section>

          {/* Collapsible Paste Text to Station Tool */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <ClipboardPaste className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <span>Tempel teks ke Station</span>
              </span>
              {pasteOpen ? (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {pasteOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <textarea
                  rows={6}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Nama barang 20.100"
                  className="w-full mt-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 font-mono text-xs leading-relaxed placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPasteStationText(pasteText)}
                    className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
                  >
                    Salin ke Station
                  </button>
                  {pasteText && (
                    <button
                      type="button"
                      onClick={() => setPasteText('')}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap"
                    >
                      Bersihkan teks
                    </button>
                  )}
                </div>

                {pasteError && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                    {pasteError}
                  </p>
                )}

                {pasteResult && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                    <div className="font-medium text-emerald-700 dark:text-emerald-400">
                      Station: {pasteResult.filled} terisi, {pasteResult.skipped}{' '}
                      dilewati (kosong atau “-”), {pasteResult.notFound.length}{' '}
                      baris tidak dikenali
                    </div>
                    {pasteResult.fuzzy.length > 0 && (
                      <div className="text-slate-600 dark:text-slate-400">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                          Cocok mirip (cek)
                        </div>
                        <div className="space-y-0.5 font-mono text-[11px]">
                          {pasteResult.fuzzy.map(([a, b], idx) => (
                            <div key={idx}>
                              {a} → {b}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {pasteResult.notFound.length > 0 && (
                      <div className="text-slate-600 dark:text-slate-400">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                          Tidak ditemukan
                        </div>
                        <div className="space-y-0.5 font-mono text-[11px]">
                          {pasteResult.notFound.map((line, idx) => (
                            <div key={idx}>{line}</div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Search, Filter Tabs, Layout Switcher & Clear Action */}
          <section className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari barang…"
                className="w-full h-10 pl-10 pr-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter barang"
                className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
              >
                {(
                  [
                    ['all', 'Semua'],
                    ['filled', 'Diisi'],
                    ['variance', 'Ada Selisih'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filter === id}
                    onClick={() => setFilter(id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      filter === id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setDesktopView('table')}
                  title="Tampilan Tabel"
                  aria-label="Tampilan Tabel"
                  className={`p-1.5 rounded-md transition-colors ${
                    desktopView === 'table'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Table2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopView('cards')}
                  title="Tampilan Kartu"
                  aria-label="Tampilan Kartu"
                  className={`p-1.5 rounded-md transition-colors ${
                    desktopView === 'cards'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearClick}
                className={`inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  confirmClear
                    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-600'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-red-300 hover:text-red-700 dark:hover:border-red-800 dark:hover:text-red-400'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {confirmClear
                    ? 'Yakin? Klik lagi untuk menghapus'
                    : 'Hapus semua isian'}
                </span>
              </button>
            </div>
          </section>

          {/* Items Count Meta */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Menampilkan{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {filteredItems.length}
              </strong>{' '}
              dari{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {template.items.length}
              </strong>{' '}
              barang
            </span>
            <span className="hidden sm:inline">
              Mendukung rumus hitung langsung (contoh: 10+5 atau 2*12)
            </span>
          </div>

          {/* Empty Filter Match */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Tidak ada barang yang cocok dengan pencarian atau filter ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="mt-3 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                Tampilkan semua barang
              </button>
            </div>
          ) : (
            <>
              {/* Full 14-Column Spreadsheet Table */}
              {desktopView === 'table' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-400">
                        <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-900 py-3 pl-3 pr-2 text-center w-11 whitespace-nowrap">
                          No
                        </th>
                        <th className="sticky left-11 z-20 bg-slate-50 dark:bg-slate-900 py-3 pl-2 pr-3 min-w-[200px] border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          Product Name
                        </th>
                        <th className="py-3 px-2.5 whitespace-nowrap">
                          Product Code
                        </th>
                        <th className="py-3 px-2.5 whitespace-nowrap">
                          Category
                        </th>
                        <th className="py-3 px-2.5 whitespace-nowrap">
                          Sub Category
                        </th>
                        <th className="py-3 px-2.5 whitespace-nowrap">Unit</th>
                        <th className="py-3 px-2 text-right w-24 whitespace-nowrap">
                          Gudang
                        </th>
                        <th className="py-3 px-2 text-right w-24 whitespace-nowrap">
                          Station
                        </th>
                        <th className="py-3 px-2.5 text-right w-24 whitespace-nowrap">
                          Opname Qty
                        </th>
                        <th className="py-3 px-2 text-right w-24 whitespace-nowrap">
                          Sisa Kemaren
                        </th>
                        <th className="py-3 px-2 text-right w-24 whitespace-nowrap">
                          Penjualan ESB
                        </th>
                        <th className="py-3 px-2 text-right w-28 whitespace-nowrap">
                          Produk In Belum
                        </th>
                        <th className="py-3 px-2.5 text-right w-24 whitespace-nowrap">
                          Stok ESB
                        </th>
                        <th className="py-3 pl-2.5 pr-4 text-right w-24 whitespace-nowrap">
                          Selisih
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredItems.map((it) => {
                        const k = itemKey(it);
                        return (
                          <SOTableRow
                            key={`${it.row}-${k}`}
                            it={it}
                            k={k}
                            inputs={soState[k] || {}}
                            esbAutoVal={esbMatch.K[k]}
                            soState={soState}
                            esbK={esbMatch.K}
                            onUpdateField={onUpdateField}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Card View when selected */}
              {desktopView === 'cards' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {filteredItems.map((it) => {
                    const k = itemKey(it);
                    return (
                      <SOCard
                        key={`${it.row}-${k}`}
                        it={it}
                        k={k}
                        inputs={soState[k] || {}}
                        esbAutoVal={esbMatch.K[k]}
                        soState={soState}
                        esbK={esbMatch.K}
                        onUpdateField={onUpdateField}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};
