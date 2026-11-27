import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';

interface PosterUploaderProps {
  currentUrl?: string;
  onFileSelected: (file: File | null) => void;
  uploadProgress?: number;
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export const PosterUploader: React.FC<PosterUploaderProps> = ({
  currentUrl,
  onFileSelected,
  uploadProgress = 0,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(currentUrl || '');
  const [dragActive, setDragActive] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error('Poster image must be 5 MB or smaller.');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);
    onFileSelected(file);
  };

  const clearSelection = () => {
    setPreviewUrl('');
    onFileSelected(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
        Event Poster (JPG, PNG, WEBP · max 5 MB)
      </label>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`relative rounded-xl border-2 border-dashed p-5 transition-colors ${
          dragActive
            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="sr-only"
          id="event-poster-input"
        />

        {previewUrl ? (
          <div className="relative overflow-hidden rounded-lg aspect-[16/9] max-h-64 bg-slate-900">
            <img
              src={previewUrl}
              alt="Event poster preview"
              className="h-full w-full object-cover"
            />
            <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-lg bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Remove poster"
                className="rounded-lg bg-slate-900/80 p-1.5 text-white hover:bg-rose-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="h-11 w-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Drag and drop an event poster here
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Optimized automatically to 1200px width via Cloudinary
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Choose File
            </button>
          </div>
        )}

        {uploadProgress > 0 && uploadProgress < 100 && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums mb-1">
              <span>Uploading poster…</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
