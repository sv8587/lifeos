import React, { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Link2, Loader2, Upload } from 'lucide-react';
import type { VisionBoardImageRef } from '../../db/schema';
import { authFetch } from '../../lib/firebase';
import {
  CURATED_VISION_ASSETS,
  compressUploadedImageFile,
  resolveVisionImageSrc,
} from '../../lib/visionBoardAssets';
import { isValidImageSrc } from '../../lib/visionBoardDefaults';
import { ModalShell } from '../ui/LifePrimitives';

interface VisionImagePickerProps {
  open: boolean;
  title?: string;
  initialImage?: Pick<VisionBoardImageRef, 'src' | 'caption'> | null;
  mediaMap: Record<string, string>;
  onClose: () => void;
  onMediaAdded: (mediaId: string, dataUrl: string) => void;
  onSelect: (choice: { src: string; caption: string }) => void;
}

type PickerTab = 'curated' | 'upload' | 'url';

export const VisionImagePicker: React.FC<VisionImagePickerProps> = ({
  open,
  title = 'Choose editorial photograph',
  initialImage,
  mediaMap,
  onClose,
  onMediaAdded,
  onSelect,
}) => {
  const [tab, setTab] = useState<PickerTab>('curated');
  const [selectedSrc, setSelectedSrc] = useState<string>(initialImage?.src || '');
  const [caption, setCaption] = useState<string>(initialImage?.caption || '');
  const [urlDraft, setUrlDraft] = useState<string>(
    initialImage?.src && (initialImage.src.startsWith('https://') || initialImage.src.startsWith('http://'))
      ? initialImage.src
      : '',
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setSelectedSrc(initialImage?.src || '');
      setCaption(initialImage?.caption || '');
      setUrlDraft(
        initialImage?.src && (initialImage.src.startsWith('https://') || initialImage.src.startsWith('http://'))
          ? initialImage.src
          : '',
      );
      setError(null);
      setTab('curated');
    }
  }, [open, initialImage]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const compressed = await compressUploadedImageFile(file);
      const res = await authFetch('/api/vision-board/media', {
        method: 'POST',
        body: JSON.stringify(compressed),
      });
      const data = (await res.json().catch(() => ({}))) as {
        mediaId?: string;
        ref?: string;
        dataUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaId || !data.ref || !data.dataUrl) {
        throw new Error(data.error || 'Could not upload photograph.');
      }
      onMediaAdded(data.mediaId, data.dataUrl);
      setSelectedSrc(data.ref);
      if (!caption.trim()) {
        setCaption(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!isValidImageSrc(trimmed) || !(trimmed.startsWith('https://') || trimmed.startsWith('http://'))) {
      setError('Please enter a valid https:// image URL.');
      return;
    }
    setError(null);
    setSelectedSrc(trimmed);
  };

  const previewUrl = resolveVisionImageSrc(selectedSrc, mediaMap);

  const handleConfirm = () => {
    if (!selectedSrc || !isValidImageSrc(selectedSrc)) {
      setError('Choose a photo, upload an image, or apply a valid URL first.');
      return;
    }
    onSelect({ src: selectedSrc, caption: caption.trim() });
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Pick from the curated LifeOS collection, upload a private photo, or link an image URL."
      maxWidth="2xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--surface-sunken)] p-1 border border-[var(--border-subtle)] w-fit">
          {(
            [
              { id: 'curated', label: 'Curated Library', icon: ImageIcon },
              { id: 'upload', label: 'Upload Photo', icon: Upload },
              { id: 'url', label: 'Image URL', icon: Link2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--heading-color)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'curated' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[300px] overflow-y-auto pr-1">
            {CURATED_VISION_ASSETS.map((asset) => {
              const isSelected = selectedSrc === asset.key;
              return (
                <button
                  key={asset.key}
                  type="button"
                  onClick={() => {
                    setSelectedSrc(asset.key);
                    setError(null);
                    if (!caption.trim()) setCaption(asset.label);
                  }}
                  className={`group relative rounded-xl overflow-hidden text-left border transition-all ${
                    isSelected
                      ? 'border-[#651C2B] dark:border-[#E4CDAF] ring-2 ring-[#651C2B]/25 dark:ring-[#E4CDAF]/25'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--surface-sunken)]">
                    <img
                      src={asset.url}
                      alt={asset.label}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-2.5 py-2 bg-[var(--surface)]">
                    <p className="text-[11px] font-medium text-[var(--heading-color)] truncate">{asset.label}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">{asset.category}</p>
                  </div>
                  {isSelected && (
                    <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-[#3B101B] text-[#F7F0E8] flex items-center justify-center">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {tab === 'upload' && (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-sunken)]/60 p-8 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-full bg-[#651C2B]/10 dark:bg-[#E4CDAF]/15 flex items-center justify-center text-[#651C2B] dark:text-[#E4CDAF]">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            </div>
            <div className="space-y-1">
              <p className="font-display text-sm font-medium text-[var(--heading-color)]">
                Upload a private image to your Vision Board
              </p>
              <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                JPG, PNG, or WebP up to 8 MB. Saved privately to your authenticated account — never shared publicly.
              </p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleUploadFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="life-btn-primary disabled:opacity-50"
            >
              {uploading ? 'Uploading & optimizing...' : 'Select photograph'}
            </button>
          </div>
        )}

        {tab === 'url' && (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">External image URL (https://)</span>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#651C2B]"
                />
                <button type="button" onClick={handleApplyUrl} className="life-btn-secondary whitespace-nowrap">
                  Preview URL
                </button>
              </div>
            </label>
          </div>
        )}

        {previewUrl && (
          <div className="flex flex-col sm:flex-row gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/50 p-3">
            <div className="w-full sm:w-32 aspect-[4/3] rounded-lg overflow-hidden shrink-0 bg-[var(--surface)]">
              <img src={previewUrl} alt={caption || 'Preview'} className="w-full h-full object-cover" />
            </div>
            <label className="flex-1 space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Caption (optional)</span>
              <input
                type="text"
                maxLength={180}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a short intention for this image..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#651C2B]"
              />
            </label>
          </div>
        )}

        {error && (
          <p className="text-xs text-[#651C2B] dark:text-[#D7A6AD] bg-[#651C2B]/8 dark:bg-[#D7A6AD]/12 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={onClose} className="life-btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} className="life-btn-primary">
            Use photograph
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
