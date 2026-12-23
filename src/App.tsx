import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  FileDown,
  Loader2,
  Moon,
  Sun,
  Trash,
} from 'lucide-react';
import {
  DownloadTemplateChoice,
  DownloadView,
} from './components/DownloadView';
import { StokOpnameView } from './components/StokOpnameView';
import { WasteView } from './components/WasteView';
import {
  ESBData,
  ItemInputs,
  SOStateMap,
  SOTemplate,
  StationImportResult,
  calcItem,
  downloadBlob,
  loadEmbeddedSOTemplate,
  loadEmbeddedSalesTemplate,
  makeBlankTemplateFile,
  makeSOFile,
  makeSalesTemplateFile,
  matchESB,
  parseESBFile,
  parseSOTemplate,
  parseStationFile,
  parseStationText,
  ymd,
} from './lib/soEngine';
import {
  WasteStateMap,
  WasteTemplate,
  buildWasteFilename,
  loadEmbeddedWasteTemplate,
  makeWasteFile,
  shrinkImage,
} from './lib/wasteEngine';

type ActiveModule = 'so' | 'waste' | 'download';

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('so');
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('so_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    window.localStorage.setItem('so_theme', dark ? 'dark' : 'light');
  }, [dark]);

  // --- Stok Opname State ---
  const [soDate, setSoDate] = useState<string>(() => ymd(new Date()));
  const [statusUrl, setStatusUrl] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem('so_su') ||
        (/^https?:/.test(window.location.protocol)
          ? new URL('status.txt', window.location.href).href
          : '')
      );
    } catch {
      return '';
    }
  });
  const [template, setTemplate] = useState<SOTemplate | null>(null);
  const [templateStatus, setTemplateStatus] = useState('Belum ada file.');
  const [templateError, setTemplateError] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);

  const [esb, setEsb] = useState<ESBData | null>(null);
  const [esbStatus, setEsbStatus] = useState('Belum ada file.');
  const [esbError, setEsbError] = useState(false);
  const [esbLoading, setEsbLoading] = useState(false);

  const [stationStatus, setStationStatus] = useState('Belum ada file.');
  const [stationError, setStationError] = useState(false);
  const [stationLoading, setStationLoading] = useState(false);
  const [stationResult, setStationResult] =
    useState<StationImportResult | null>(null);

  const [pasteResult, setPasteResult] = useState<StationImportResult | null>(
    null
  );
  const [pasteError, setPasteError] = useState<string | null>(null);

  const [soState, setSoState] = useState<SOStateMap>({});
  const [soExporting, setSoExporting] = useState(false);
  const [soMsg, setSoMsg] = useState<{ text: string; isError: boolean } | null>(
    null
  );

  // --- Waste State ---
  const [wasteDate, setWasteDate] = useState<string>(() => ymd(new Date()));
  const [wasteTemplate, setWasteTemplate] = useState<WasteTemplate | null>(
    null
  );
  const [wasteLoading, setWasteLoading] = useState(true);
  const [wasteError, setWasteError] = useState<string | null>(null);
  const [wasteState, setWasteState] = useState<WasteStateMap>({});
  const [wasteExporting, setWasteExporting] = useState(false);
  const [wasteMsg, setWasteMsg] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // --- Download Template State ---
  const [downloadChoice, setDownloadChoice] =
    useState<DownloadTemplateChoice>('so_daily');
  const [embeddedSoTemplate, setEmbeddedSoTemplate] =
    useState<SOTemplate | null>(null);
  const [soTplLoading, setSoTplLoading] = useState(true);
  const [soTplError, setSoTplError] = useState<string | null>(null);
  const [embeddedSalesTemplate, setEmbeddedSalesTemplate] =
    useState<SOTemplate | null>(null);
  const [salesTplLoading, setSalesTplLoading] = useState(true);
  const [salesTplError, setSalesTplError] = useState<string | null>(null);
  const [downloadExporting, setDownloadExporting] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // Auto-load embedded Waste, SO Daily, & SO Salles templates on mount
  useEffect(() => {
    let active = true;
    loadEmbeddedWasteTemplate()
      .then((tpl) => {
        if (!active) return;
        setWasteTemplate(tpl);
        setWasteError(null);
      })
      .catch((err) => {
        if (!active) return;
        setWasteError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setWasteLoading(false);
      });

    loadEmbeddedSOTemplate()
      .then((tpl) => {
        if (!active) return;
        setEmbeddedSoTemplate(tpl);
        setSoTplError(null);
        setTemplate((prev) => prev ?? tpl);
        setTemplateStatus((prev) =>
          prev === 'Belum ada file.'
            ? `${tpl.name} — ${tpl.items.length} barang (bawaan)`
            : prev
        );
      })
      .catch((err) => {
        if (!active) return;
        setSoTplError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setSoTplLoading(false);
      });

    loadEmbeddedSalesTemplate()
      .then((tpl) => {
        if (!active) return;
        setEmbeddedSalesTemplate(tpl);
        setSalesTplError(null);
      })
      .catch((err) => {
        if (!active) return;
        setSalesTplError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setSalesTplLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const esbMatch = useMemo(() => matchESB(template, esb), [template, esb]);

  // --- Stok Opname Handlers ---
  const handleUploadTemplate = useCallback(async (file: File) => {
    setTemplateLoading(true);
    setTemplateError(false);
    setTemplateStatus('Membaca…');
    try {
      const { template: tpl, initialState } = await parseSOTemplate(file);
      setTemplate(tpl);
      setSoState(initialState);
      setTemplateStatus(`${file.name} — ${tpl.items.length} barang`);
      setTemplateError(false);
      setStationResult(null);
      setPasteResult(null);
      setSoMsg(null);
    } catch (e) {
      setTemplate(null);
      setTemplateError(true);
      setTemplateStatus(
        'Gagal: ' + (e instanceof Error ? e.message : String(e))
      );
    } finally {
      setTemplateLoading(false);
    }
  }, []);

  const handleUploadESB = useCallback(async (file: File) => {
    setEsbLoading(true);
    setEsbError(false);
    setEsbStatus('Membaca…');
    try {
      const data = await parseESBFile(file);
      setEsb(data);
      setEsbStatus(`${file.name} — ${data.names.size} nama barang`);
      setEsbError(false);
    } catch (e) {
      setEsb(null);
      setEsbError(true);
      setEsbStatus('Gagal: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setEsbLoading(false);
    }
  }, []);

  const handleUploadStation = useCallback(
    async (file: File) => {
      if (!template) {
        setStationError(true);
        setStationStatus('Upload template dulu (langkah 1).');
        return;
      }
      setStationLoading(true);
      setStationError(false);
      setStationStatus('Membaca…');
      try {
        const res = await parseStationFile(file, template);
        setStationResult(res);
        setStationStatus(`${file.name} — ${res.filled} barang disalin ke Station`);
        setStationError(false);
        setSoState((prev) => {
          const next = { ...prev };
          for (const [k, val] of Object.entries(res.updates)) {
            next[k] = { ...(next[k] || {}), h: val };
          }
          return next;
        });
      } catch (e) {
        setStationError(true);
        setStationStatus(
          'Gagal: ' + (e instanceof Error ? e.message : String(e))
        );
      } finally {
        setStationLoading(false);
      }
    },
    [template]
  );

  const handlePasteStationText = useCallback(
    (text: string) => {
      if (!template) {
        setPasteError('Upload template dulu (langkah 1).');
        return;
      }
      setPasteError(null);
      const res = parseStationText(text, template);
      setPasteResult(res);
      setSoState((prev) => {
        const next = { ...prev };
        for (const [k, val] of Object.entries(res.updates)) {
          next[k] = { ...(next[k] || {}), h: val };
        }
        return next;
      });
    },
    [template]
  );

  const handleUpdateSOField = useCallback(
    (key: string, field: keyof ItemInputs, value: string) => {
      setSoState((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), [field]: value },
      }));
    },
    []
  );

  const handleClearSO = useCallback(() => {
    if (!template) return;
    setSoState({});
    setSoMsg({ text: 'Semua isian dihapus.', isError: false });
  }, [template]);

  const handleStatusUrlChange = useCallback((val: string) => {
    setStatusUrl(val);
    try {
      window.localStorage.setItem('so_su', val.trim());
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleDownloadSO = useCallback(async () => {
    if (!template || soExporting) return;
    if (!/^https?:\/\/\S+$/.test(statusUrl.trim())) {
      setSoMsg({
        text: 'Isi alamat status.txt dulu (kolom di atas).',
        isError: true,
      });
      return;
    }
    setSoExporting(true);
    setSoMsg({ text: 'Menyiapkan file…', isError: false });
    try {
      const blob = await makeSOFile(
        template,
        soState,
        esbMatch.K,
        statusUrl.trim()
      );
      const fn = 'SO_DAILY_' + soDate.split('-').reverse().join('-') + '.xlsm';
      downloadBlob(fn, blob);
      setSoMsg({ text: 'Tersimpan: ' + fn, isError: false });
    } catch (e) {
      setSoMsg({
        text: 'Gagal: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setSoExporting(false);
    }
  }, [template, soExporting, statusUrl, soState, esbMatch.K, soDate]);

  // --- Waste Handlers ---
  const handleUpdateWasteQty = useCallback((idx: number, val: string) => {
    setWasteState((prev) => {
      const cur = prev[idx] || { q: '', k: '', p: [] };
      return { ...prev, [idx]: { ...cur, q: val } };
    });
  }, []);

  const handleUpdateWasteKet = useCallback((idx: number, val: string) => {
    setWasteState((prev) => {
      const cur = prev[idx] || { q: '', k: '', p: [] };
      return { ...prev, [idx]: { ...cur, k: val } };
    });
  }, []);

  const handleAddWastePhoto = useCallback(async (idx: number, file: File) => {
    try {
      const photo = await shrinkImage(file);
      setWasteState((prev) => {
        const cur = prev[idx] || { q: '', k: '', p: [] };
        if (cur.p.length >= 2) return prev;
        return { ...prev, [idx]: { ...cur, p: [...cur.p, photo] } };
      });
    } catch {
      setWasteMsg({ text: 'Foto gagal dibaca.', isError: true });
    }
  }, []);

  const handleRemoveWastePhoto = useCallback(
    (idx: number, photoIdx: number) => {
      setWasteState((prev) => {
        const cur = prev[idx];
        if (!cur) return prev;
        return {
          ...prev,
          [idx]: { ...cur, p: cur.p.filter((_, i) => i !== photoIdx) },
        };
      });
    },
    []
  );

  const handleDownloadWaste = useCallback(async () => {
    if (!wasteTemplate || wasteExporting) return;
    setWasteExporting(true);
    setWasteMsg({ text: 'Menyiapkan file…', isError: false });
    try {
      const blob = await makeWasteFile(wasteTemplate, wasteState);
      const fn = buildWasteFilename(
        wasteTemplate.name,
        wasteDate || ymd(new Date())
      );
      downloadBlob(fn, blob);
      setWasteMsg({ text: 'Tersimpan: ' + fn, isError: false });
    } catch (e) {
      setWasteMsg({
        text: 'Gagal: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setWasteExporting(false);
    }
  }, [wasteTemplate, wasteExporting, wasteState, wasteDate]);

  // --- Download Template Handler ---
  const handleDownloadSelectedTemplate = useCallback(async () => {
    if (downloadExporting) return;
    const isSoDaily = downloadChoice === 'so_daily';
    const targetTemplate = isSoDaily
      ? embeddedSoTemplate
      : embeddedSalesTemplate;
    if (!targetTemplate) return;

    if (!/^https?:\/\/\S+$/.test(statusUrl.trim())) {
      setDownloadMsg({
        text: 'Isi alamat status.txt dulu (kolom di atas).',
        isError: true,
      });
      return;
    }

    setDownloadExporting(true);
    setDownloadMsg({
      text: isSoDaily
        ? 'Menyiapkan Template SO Daily…'
        : 'Menyiapkan Template Salles…',
      isError: false,
    });
    try {
      const blob = isSoDaily
        ? await makeBlankTemplateFile(targetTemplate, statusUrl.trim())
        : await makeSalesTemplateFile(targetTemplate, statusUrl.trim());
      const dateSuffix = soDate.split('-').reverse().join('-');
      const fn = isSoDaily
        ? `Template SO DAILY_${dateSuffix}.xlsm`
        : `TEMPLATE SO SALLES_${dateSuffix}.xlsm`;
      downloadBlob(fn, blob);
      setDownloadMsg({ text: 'Tersimpan: ' + fn, isError: false });
    } catch (e) {
      setDownloadMsg({
        text: 'Gagal: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setDownloadExporting(false);
    }
  }, [
    downloadChoice,
    downloadExporting,
    embeddedSoTemplate,
    embeddedSalesTemplate,
    statusUrl,
    soDate,
  ]);

  // --- Sidebar Live Counts ---
  const soFilledCount = useMemo(() => {
    if (!template) return 0;
    let count = 0;
    for (const it of template.items) {
      if (calcItem(it, soState, esbMatch.K).has) count++;
    }
    return count;
  }, [template, soState, esbMatch.K]);

  const wasteFilledCount = useMemo(() => {
    if (!wasteTemplate) return 0;
    let count = 0;
    wasteTemplate.items.forEach((_, idx) => {
      const s = wasteState[idx];
      if (s && (s.q || s.k || s.p.length > 0)) count++;
    });
    return count;
  }, [wasteTemplate, wasteState]);

  const downloadChoiceReady =
    downloadChoice === 'so_daily'
      ? !!embeddedSoTemplate
      : !!embeddedSalesTemplate;
  const activeMsg =
    activeModule === 'so'
      ? soMsg
      : activeModule === 'waste'
        ? wasteMsg
        : downloadMsg;
  const canDownload =
    activeModule === 'so'
      ? !!template && !soExporting
      : activeModule === 'waste'
        ? !!wasteTemplate && !wasteExporting
        : downloadChoiceReady && !downloadExporting;
  const isExporting =
    activeModule === 'so'
      ? soExporting
      : activeModule === 'waste'
        ? wasteExporting
        : downloadExporting;
  const handlePrimaryDownload =
    activeModule === 'so'
      ? handleDownloadSO
      : activeModule === 'waste'
        ? handleDownloadWaste
        : handleDownloadSelectedTemplate;
  const downloadLabel =
    activeModule === 'so'
      ? 'Unduh Excel'
      : activeModule === 'waste'
        ? 'Unduh Excel Waste'
        : downloadChoice === 'so_daily'
          ? 'Download Template SO Daily'
          : 'Download Template Salles';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-100 dark:border-slate-800">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Stok Opname
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Menu utama">
          <button
            type="button"
            onClick={() => setActiveModule('so')}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeModule === 'so'
                ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Stok Opname</span>
            </span>
            {template && (
              <span className="font-mono tabular-nums text-xs opacity-80">
                {soFilledCount}/{template.items.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('waste')}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeModule === 'waste'
                ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Trash className="w-4 h-4 shrink-0" />
              <span>Waste</span>
            </span>
            {wasteTemplate && (
              <span className="font-mono tabular-nums text-xs opacity-80">
                {wasteFilledCount}/{wasteTemplate.items.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('download')}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeModule === 'download'
                ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Download</span>
            </span>
          </button>
        </nav>

        {/* Sidebar Footer: Active File Summary + Theme Toggle */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="px-2 text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <div className="font-medium text-slate-700 dark:text-slate-300">
              {activeModule === 'so'
                ? 'Format Ekspor'
                : activeModule === 'waste'
                  ? 'Template Waste'
                  : 'Template Kosong'}
            </div>
            <div className="font-mono text-[11px] truncate">
              {activeModule === 'so'
                ? `SO_DAILY_${soDate.split('-').reverse().join('-')}.xlsm`
                : activeModule === 'waste'
                  ? wasteTemplate
                    ? buildWasteFilename(wasteTemplate.name, wasteDate)
                    : 'Memuat…'
                  : downloadChoice === 'so_daily'
                    ? `Template SO DAILY_${soDate.split('-').reverse().join('-')}.xlsm`
                    : `TEMPLATE SO SALLES_${soDate.split('-').reverse().join('-')}.xlsm`}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <span>{dark ? 'Mode Gelap' : 'Mode Terang'}</span>
            {dark ? (
              <Moon className="w-3.5 h-3.5 text-teal-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-600" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Bar (Desktop: Breadcrumb + Download CTA; Mobile: Compact Brand + Tab Switcher + Theme) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          {/* Desktop Breadcrumb */}
          <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>Operasional</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeModule === 'so'
                ? 'Stok Opname Harian'
                : activeModule === 'waste'
                  ? 'Waste'
                  : 'Download Template'}
            </span>
          </div>

          {/* Mobile Brand + Segmented Navigation */}
          <div className="flex lg:hidden items-center justify-between w-full gap-2">
            <span className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              Stok Opname
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                role="tablist"
                aria-label="Pilih modul"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeModule === 'so'}
                  onClick={() => setActiveModule('so')}
                  className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    activeModule === 'so'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Opname
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeModule === 'waste'}
                  onClick={() => setActiveModule('waste')}
                  className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    activeModule === 'waste'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Waste
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeModule === 'download'}
                  onClick={() => setActiveModule('download')}
                  className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    activeModule === 'download'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Download
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
              >
                {dark ? (
                  <Moon className="w-4 h-4 text-teal-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-600" />
                )}
              </button>
            </div>
          </div>

          {/* Desktop Right Action Zone */}
          <div className="hidden lg:flex items-center gap-4 shrink-0">
            {activeMsg && (
              <span
                className={`text-xs font-medium max-w-xs truncate ${
                  activeMsg.isError
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {activeMsg.text}
              </span>
            )}
            <button
              type="button"
              onClick={handlePrimaryDownload}
              disabled={!canDownload}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isExporting ? 'Menyiapkan…' : downloadLabel}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
          {activeModule === 'so' ? (
            <StokOpnameView
              soDate={soDate}
              onDateChange={setSoDate}
              statusUrl={statusUrl}
              onStatusUrlChange={handleStatusUrlChange}
              template={template}
              templateStatus={templateStatus}
              templateError={templateError}
              templateLoading={templateLoading}
              onUploadTemplate={handleUploadTemplate}
              esb={esb}
              esbStatus={esbStatus}
              esbError={esbError}
              esbLoading={esbLoading}
              esbMatch={esbMatch}
              onUploadESB={handleUploadESB}
              stationStatus={stationStatus}
              stationError={stationError}
              stationLoading={stationLoading}
              stationResult={stationResult}
              onUploadStation={handleUploadStation}
              pasteResult={pasteResult}
              pasteError={pasteError}
              onPasteStationText={handlePasteStationText}
              soState={soState}
              onUpdateField={handleUpdateSOField}
              onClearAll={handleClearSO}
            />
          ) : activeModule === 'waste' ? (
            <WasteView
              wasteDate={wasteDate}
              onDateChange={setWasteDate}
              wasteTemplate={wasteTemplate}
              wasteLoading={wasteLoading}
              wasteError={wasteError}
              wasteState={wasteState}
              onUpdateQty={handleUpdateWasteQty}
              onUpdateKet={handleUpdateWasteKet}
              onAddPhoto={handleAddWastePhoto}
              onRemovePhoto={handleRemoveWastePhoto}
            />
          ) : (
            <DownloadView
              selectedChoice={downloadChoice}
              onSelectChoice={(c) => {
                setDownloadChoice(c);
                setDownloadMsg(null);
              }}
              soDate={soDate}
              onDateChange={setSoDate}
              statusUrl={statusUrl}
              onStatusUrlChange={handleStatusUrlChange}
              embeddedSoTemplate={embeddedSoTemplate}
              soTemplateLoading={soTplLoading}
              soTemplateError={soTplError}
              embeddedSalesTemplate={embeddedSalesTemplate}
              salesTemplateLoading={salesTplLoading}
              salesTemplateError={salesTplError}
              exporting={downloadExporting}
              message={downloadMsg}
              onDownloadSelected={handleDownloadSelectedTemplate}
            />
          )}
        </main>

        {/* Mobile Compact Bottom Download Bar (shown when ready to export) */}
        {(activeModule === 'waste'
          ? !!wasteTemplate
          : activeModule === 'so'
            ? !!template
            : downloadChoiceReady) && (
          <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryDownload}
                disabled={!canDownload}
                className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold rounded-lg bg-teal-700 text-white active:bg-teal-800 dark:bg-teal-600 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>{isExporting ? 'Menyiapkan…' : downloadLabel}</span>
              </button>
            </div>
            {activeMsg && (
              <p
                className={`text-[11px] font-medium mt-1 truncate ${
                  activeMsg.isError
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {activeMsg.text}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
