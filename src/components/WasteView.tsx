import React, { memo, useMemo, useState } from 'react';
import { Calendar, Camera, Search, X } from 'lucide-react';
import { norm } from '../lib/soEngine';
import {
  WasteEntry,
  WasteItem,
  WasteStateMap,
  WasteTemplate,
} from '../lib/wasteEngine';

type WasteFilterMode = 'all' | 'filled' | 'photos';

interface WasteViewProps {
  wasteDate: string;
  onDateChange: (val: string) => void;
  wasteTemplate: WasteTemplate | null;
  wasteLoading: boolean;
  wasteError: string | null;
  wasteState: WasteStateMap;
  onUpdateQty: (idx: number, val: string) => void;
  onUpdateKet: (idx: number, val: string) => void;
  onAddPhoto: (idx: number, file: File) => Promise<void>;
  onRemovePhoto: (idx: number, photoIdx: number) => void;
}

interface WasteCardProps {
  item: WasteItem;
  index: number;
  entry: WasteEntry;
  onUpdateQty: (idx: number, val: string) => void;
  onUpdateKet: (idx: number, val: string) => void;
  onAddPhoto: (idx: number, file: File) => Promise<void>;
  onRemovePhoto: (idx: number, photoIdx: number) => void;
  onPreviewPhoto: (url: string, title: string) => void;
}

const WasteItemCard = memo<WasteCardProps>(
  ({
    item,
    index,
    entry,
    onUpdateQty,
    onUpdateKet,
    onAddPhoto,
    onRemovePhoto,
    onPreviewPhoto,
  }) => {
    const [uploading, setUploading] = useState(false);
    const isActive = !!(entry.q || entry.k || entry.p.length > 0);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur();
      }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      setUploading(true);
      try {
        await onAddPhoto(index, f);
      } finally {
        setUploading(false);
      }
    };

    return (
      <article
        className={`rounded-xl border p-4 transition-colors duration-150 ${
          isActive
            ? 'border-teal-600/50 dark:border-teal-500/50 bg-white dark:bg-slate-900'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {item.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {item.code && <span className="font-mono">{item.code}</span>}
              {item.code && item.unit && <span aria-hidden="true">·</span>}
              {item.unit && <span>{item.unit}</span>}
            </div>
          </div>
          {isActive && (
            <span className="text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
              Terisi
            </span>
          )}
        </div>

        <div className="grid grid-cols-12 gap-2.5 mt-3.5">
          <label className="col-span-4 sm:col-span-3 flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium">Qty</span>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              value={entry.q}
              onChange={(e) =>
                onUpdateQty(index, e.target.value.replace(/[^0-9.,]/g, ''))
              }
              onKeyDown={handleKeyDown}
              placeholder="0"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-sm placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15"
            />
          </label>
          <label className="col-span-8 sm:col-span-9 flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium">Keterangan</span>
            <input
              type="text"
              enterKeyHint="done"
              autoComplete="off"
              value={entry.k}
              onChange={(e) => onUpdateKet(index, e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Contoh: RUSAK / EXPIRED"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 text-sm uppercase placeholder:normal-case placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15"
            />
          </label>
        </div>

        {/* Photos Row */}
        <div className="flex flex-wrap items-center gap-3 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          {entry.p.map((photo, pIdx) => (
            <div key={pIdx} className="relative group">
              <button
                type="button"
                onClick={() => onPreviewPhoto(photo.url, item.name)}
                className="block w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                title="Lihat foto"
              >
                <img
                  src={photo.url}
                  alt={`Foto ${pIdx + 1} ${item.name}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
              <button
                type="button"
                onClick={() => onRemovePhoto(index, pIdx)}
                aria-label={`Hapus foto ${pIdx + 1} ${item.name}`}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shadow-sm hover:bg-red-600 dark:hover:bg-red-500 dark:hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {entry.p.length < 2 && (
            <label
              className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-dashed border-teal-600/60 dark:border-teal-500/60 text-teal-700 dark:text-teal-400 hover:bg-teal-50/70 dark:hover:bg-teal-950/40 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                uploading ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{uploading ? 'Memproses…' : 'Tambah Foto'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}

          <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto font-mono tabular-nums">
            {entry.p.length}/2 foto
          </span>
        </div>
      </article>
    );
  }
);

export const WasteView: React.FC<WasteViewProps> = ({
  wasteDate,
  onDateChange,
  wasteTemplate,
  wasteLoading,
  wasteError,
  wasteState,
  onUpdateQty,
  onUpdateKet,
  onAddPhoto,
  onRemovePhoto,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<WasteFilterMode>('all');
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(
    null
  );

  const stats = useMemo(() => {
    if (!wasteTemplate) return { total: 0, filled: 0, withPhoto: 0 };
    let filled = 0;
    let withPhoto = 0;
    wasteTemplate.items.forEach((_, idx) => {
      const s = wasteState[idx];
      if (s) {
        if (s.q || s.k) filled++;
        if (s.p.length > 0) withPhoto++;
      }
    });
    return { total: wasteTemplate.items.length, filled, withPhoto };
  }, [wasteTemplate, wasteState]);

  const filteredItems = useMemo(() => {
    if (!wasteTemplate) return [];
    const q = norm(search);
    return wasteTemplate.items
      .map((item, index) => ({ item, index }))
      .filter(({ item, index }) => {
        if (q && !norm(`${item.name} ${item.code} ${item.unit}`).includes(q)) {
          return false;
        }
        const entry = wasteState[index];
        if (filter === 'filled') {
          return !!(entry && (entry.q || entry.k));
        }
        if (filter === 'photos') {
          return !!(entry && entry.p.length > 0);
        }
        return true;
      });
  }, [wasteTemplate, search, filter, wasteState]);

  return (
    <div className="space-y-6">
      {/* Header + Date */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Waste
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Semua item sudah tersedia. Isi Qty, Keterangan, dan foto; sheet
            Lampiran terisi otomatis saat diunduh.
          </p>
        </div>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 sm:w-52 shrink-0">
          <span>Tanggal (untuk nama file)</span>
          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="date"
              value={wasteDate}
              onChange={(e) => {
                if (e.target.value) onDateChange(e.target.value);
              }}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-sm focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>
        </label>
      </section>

      {wasteLoading && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 animate-pulse"
            >
              <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3 w-1/4 bg-slate-100 dark:bg-slate-800/70 rounded mt-2" />
              <div className="grid grid-cols-12 gap-2.5 mt-5">
                <div className="col-span-3 h-10 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                <div className="col-span-9 h-10 bg-slate-100 dark:bg-slate-800 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      )}

      {wasteError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 text-sm text-red-600 dark:text-red-400">
          Gagal memuat daftar Waste: {wasteError}
        </div>
      )}

      {!wasteLoading && !wasteError && wasteTemplate && (
        <>
          {/* Summary Strip */}
          <section
            aria-label="Ringkasan Waste"
            className="grid grid-cols-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-x divide-slate-100 dark:divide-slate-800"
          >
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Total Item
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-50 mt-1">
                {stats.total}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Sudah Diisi
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1">
                {stats.filled}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Dengan Foto
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {stats.withPhoto}
              </div>
            </div>
          </section>

          {/* Search & Filter Controls */}
          <section className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama item…"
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

            <div
              role="tablist"
              aria-label="Filter item waste"
              className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start sm:self-auto"
            >
              {(
                [
                  ['all', 'Semua'],
                  ['filled', 'Diisi'],
                  ['photos', 'Dengan Foto'],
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
          </section>

          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {stats.total} item · {stats.filled} diisi · {stats.withPhoto} dengan
            foto
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Tidak ada item yang cocok dengan pencarian atau filter ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="mt-3 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                Tampilkan semua item
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredItems.map(({ item, index }) => (
                <WasteItemCard
                  key={`${item.row}-${index}`}
                  item={item}
                  index={index}
                  entry={wasteState[index] || { q: '', k: '', p: [] }}
                  onUpdateQty={onUpdateQty}
                  onUpdateKet={onUpdateKet}
                  onAddPhoto={onAddPhoto}
                  onRemovePhoto={onRemovePhoto}
                  onPreviewPhoto={(url, title) => setPreview({ url, title })}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Photo Preview Lightbox */}
      {preview && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau foto ${preview.title}`}
        >
          <div
            className="relative max-w-2xl w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {preview.title}
              </span>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Tutup pratinjau"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center max-h-[75vh]">
              <img
                src={preview.url}
                alt={preview.title}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
