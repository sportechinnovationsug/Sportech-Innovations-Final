import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Link,
  Camera,
  Trash2,
  Star,
  Plus,
  AlertCircle,
  Layers,
} from 'lucide-react';
import { readAndCompressImage } from '../../utils/fileUpload';
import { isSafeMediaUrl } from '../../utils/fileSecurity';

interface ShopProductImageManagerProps {
  primaryImage: string;
  images: string[];
  sport?: string;
  onChangePrimary: (url: string) => void;
  onChangeImages: (images: string[]) => void;
}

export const ShopProductImageManager: React.FC<ShopProductImageManagerProps> = ({
  primaryImage,
  images = [],
  onChangePrimary,
  onChangeImages,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'url' | 'camera'>('upload');
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const currentImages =
    images.length > 0 ? images : primaryImage ? [primaryImage] : [];

  const appendImages = (newUrls: string[]) => {
    const combined = [...currentImages];
    for (const url of newUrls) {
      if (url && !combined.includes(url)) {
        combined.push(url);
      }
    }

    onChangeImages(combined);
    if (!primaryImage || !combined.includes(primaryImage)) {
      onChangePrimary(combined[0] || '');
    }
  };

  const compressImageFile = async (file: File): Promise<string> => {
    try {
      const compressed = await readAndCompressImage(file, 800, 0.75);
      return compressed.dataUrl;
    } catch (err) {
      setUrlError(
        err instanceof Error
          ? err.message
          : 'Uploaded file rejected: please upload a valid PNG, JPEG, or WebP image.'
      );
      return '';
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUrlError(null);

    const fileArray = Array.from(files).slice(0, 10);
    const readPromises = fileArray.map((file) => compressImageFile(file));

    Promise.all(readPromises).then((results) => {
      const successful = results.filter(Boolean);
      if (successful.length > 0) {
        appendImages(successful);
      }
    });
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) return;

    if (!isSafeMediaUrl(trimmed)) {
      setUrlError('Please enter a secure HTTPS image URL (https://...) or site-relative path (/...).');
      return;
    }

    appendImages([trimmed]);
    setUrlInput('');
  };

  const handleRemoveImage = (indexToRemove: number) => {
    const targetUrl = currentImages[indexToRemove];
    const updated = currentImages.filter((_, idx) => idx !== indexToRemove);
    onChangeImages(updated);

    if (primaryImage === targetUrl) {
      onChangePrimary(updated[0] || '');
    }
  };

  const handleSetPrimary = (url: string) => {
    onChangePrimary(url);
    if (!currentImages.includes(url)) {
      onChangeImages([url, ...currentImages]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-200">
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
            Product Images &amp; Media Gallery
          </label>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Upload files, use local catalog photos, paste image URLs, or snap directly from camera.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-stone-100 px-2.5 py-1 rounded-full self-start sm:self-auto font-medium">
          <Layers className="w-3.5 h-3.5 text-[#245BFF]" />
          <span>
            {currentImages.length} {currentImages.length === 1 ? 'photo' : 'photos'} attached
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 p-1 bg-stone-100 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'upload'
              ? 'bg-white text-[#245BFF] shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/60'
          }`}
        >
          <UploadCloud className="w-4 h-4" />
          <span>Upload Files</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('url')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'url'
              ? 'bg-white text-[#245BFF] shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/60'
          }`}
        >
          <Link className="w-4 h-4" />
          <span>Image Path / URL</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('camera')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'camera'
              ? 'bg-white text-[#245BFF] shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/60'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>Camera Snapshot</span>
        </button>
      </div>

      {activeTab === 'upload' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
            isDragging
              ? 'border-[#245BFF] bg-[#EEF3FF]'
              : 'border-stone-300 hover:border-[#245BFF] bg-[#FAF8F5] hover:bg-white'
          }`}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center mb-2">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div className="text-xs font-bold text-slate-900">
            Click to choose image files or drag &amp; drop here
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Automatically compressed for fast loading &amp; Firestore storage
          </p>
        </div>
      )}

      {activeTab === 'url' && (
        <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddUrl(e as unknown as React.FormEvent);
                  }
                }}
                placeholder="https://example.com/product-image.jpg"
                className="w-full bg-white border border-stone-200 rounded-lg pl-9 pr-3 py-2 text-xs text-[#111111] focus:border-[#245BFF] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleAddUrl}
              className="btn-primary px-4 py-2 rounded-lg text-xs uppercase tracking-wider shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add URL</span>
            </button>
          </div>

          {urlError && (
            <div className="text-xs text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{urlError}</span>
            </div>
          )}
        </div>
      )}

      {activeTab === 'camera' && (
        <div className="p-6 rounded-2xl bg-[#FAF8F5] border border-stone-200 text-center space-y-3">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="w-12 h-12 mx-auto rounded-full bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
            <Camera className="w-6 h-6" />
          </div>
          <div className="text-xs font-bold text-slate-800">Snap Product with Device Camera</div>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
            Take a photo of physical equipment in the warehouse or showroom to attach it immediately.
          </p>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Open Camera &amp; Snap Photo</span>
          </button>
        </div>
      )}

      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700 uppercase tracking-wider">
            Current Gallery ({currentImages.length})
          </span>
          <span className="text-[11px] text-slate-400">
            Star indicates the Main Cover photo shown in store cards
          </span>
        </div>

        {currentImages.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-stone-300 text-center text-xs text-slate-400 bg-[#FAF8F5]">
            No images attached yet. Upload a photo, snap from camera, or paste an image URL above.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {currentImages.map((imgUrl, idx) => {
              const isCover = primaryImage === imgUrl;

              return (
                <div
                  key={idx}
                  className={`group relative rounded-xl border p-1.5 transition-all bg-white ${
                    isCover
                      ? 'border-[#245BFF] ring-2 ring-blue-100 shadow-xs'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-stone-100">
                    <img
                      src={imgUrl}
                      alt={`Product view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />

                    {isCover && (
                      <div className="absolute top-1.5 left-1.5 bg-[#245BFF] text-white text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        <span>Cover</span>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-2">
                      {!isCover && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(imgUrl)}
                          className="p-1.5 rounded-md bg-white text-slate-800 hover:text-[#245BFF] text-[10px] font-bold cursor-pointer"
                          title="Set as Main Cover Photo"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="p-1.5 rounded-md bg-red-600 text-white hover:bg-red-700 text-[10px] font-bold cursor-pointer"
                        title="Remove from product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 truncate font-mono">Photo {idx + 1}</span>
                    {isCover ? (
                      <span className="text-[#245BFF] font-bold">Main</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(imgUrl)}
                        className="text-slate-400 hover:text-[#245BFF] font-semibold cursor-pointer"
                      >
                        Set Main
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
