import React, { useRef, useState } from 'react';
import { Check, FileSpreadsheet, Upload, AlertCircle } from 'lucide-react';

interface FileDropCardProps {
  step: string;
  title: string;
  accept: string;
  status: string;
  isLoaded: boolean;
  isError: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  onFileSelect: (file: File) => void;
}

export const FileDropCard: React.FC<FileDropCardProps> = ({
  step,
  title,
  accept,
  status,
  isLoaded,
  isError,
  isLoading = false,
  disabled = false,
  disabledHint,
  onFileSelect,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) onFileSelect(f);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const f = e.dataTransfer.files?.[0];
    if (f) onFileSelect(f);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative rounded-xl border transition-colors duration-150 p-4 flex flex-col justify-between gap-3 ${
        dragging
          ? 'border-teal-600 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/30'
          : isLoaded
            ? 'border-teal-600/40 bg-white dark:border-teal-500/40 dark:bg-slate-900'
            : isError
              ? 'border-red-300 bg-white dark:border-red-800 dark:bg-slate-900'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Langkah {step}
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
            {title}
          </h3>
        </div>
        <div
          className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
            isLoaded
              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400'
              : isError
                ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          }`}
          aria-hidden="true"
        >
          {isLoaded ? (
            <Check className="w-4 h-4" />
          ) : isError ? (
            <AlertCircle className="w-4 h-4" />
          ) : (
            <FileSpreadsheet className="w-4 h-4" />
          )}
        </div>
      </div>

      <p
        className={`text-xs leading-relaxed break-words ${
          isError
            ? 'text-red-600 dark:text-red-400 font-medium'
            : isLoaded
              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
              : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {isLoading ? 'Membaca file…' : disabled && disabledHint ? disabledHint : status}
      </p>

      <div>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleChange}
          className="hidden"
          aria-label={`Unggah ${title}`}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading}
          className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 ${
            isLoaded
              ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
              : 'border-slate-300 bg-white text-slate-800 hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-teal-400 dark:hover:text-teal-300'
          }`}
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span>{isLoaded ? 'Ganti File' : 'Pilih atau Tarik File'}</span>
        </button>
      </div>
    </div>
  );
};
