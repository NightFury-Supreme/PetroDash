'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Upload, Trash2, Loader2, Crop } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SafeImage, ImageUploadDrawer, isAllowedUploadImageType } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { useBillingConfig } from '@/hooks/billing';
import { resolveCdnUrl } from '@/utils/cdn';
import { CategorySelect } from './CategorySelect';
import type { EggFormState, EggCategory } from './types';

interface EggFormBasicSectionProps {
  form: EggFormState;
  setForm: React.Dispatch<React.SetStateAction<EggFormState>>;
  pendingIconFile: File | null;
  setPendingIconFile: (file: File | null) => void;
  iconPreview: string | null;
  setIconPreview: (preview: string | null) => void;
  uploadingIcon: boolean;
  preloadedCategories?: EggCategory[];
}

export function EggFormBasicSection({
  form,
  setForm,
  pendingIconFile,
  setPendingIconFile,
  iconPreview,
  setIconPreview,
  uploadingIcon,
  preloadedCategories,
}: EggFormBasicSectionProps) {
  const t = useTranslations('admin.eggs');
  const tProfile = useTranslations('Profile');
  const tErrorBackend = useTranslations('BackendErrors');
  const { isHourly } = useBillingConfig();
  const { showError } = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const handleFileSelectionRef = useRef<(file: File | undefined | null) => void>(() => {});

  const revokePreviewBlob = (url: string | null | undefined) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  const handleFileSelection = useCallback((file: File | undefined | null) => {
    if (!file) return;
    if (!isAllowedUploadImageType(file.type)) {
      showError(tErrorBackend('ERR_UPLOAD_INVALID_IMAGE'));
      return;
    }
    setCropFile(file);
    setIsDrawerOpen(true);
  }, [showError, tErrorBackend]);

  useEffect(() => {
    handleFileSelectionRef.current = handleFileSelection;
  }, [handleFileSelection]);

  const handleCropComplete = (croppedFile: File) => {
    revokePreviewBlob(iconPreview);
    setPendingIconFile(croppedFile);
    setIconPreview(URL.createObjectURL(croppedFile));
    setForm((f) => ({ ...f, icon: 'pending' }));
    setIsDrawerOpen(false);
    setCropFile(null);
  };

  const handleOpenDrawer = () => {
    setCropFile(pendingIconFile);
    setIsDrawerOpen(true);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files?.[0];
      if (file) handleFileSelectionRef.current(file);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleRemoveIcon = () => {
    revokePreviewBlob(iconPreview);
    setPendingIconFile(null);
    setIconPreview(null);
    setForm((f) => ({ ...f, icon: '' }));
  };

  const imageSrc =
    iconPreview ||
    (form.icon && form.icon !== 'pending'
      ? resolveCdnUrl(form.icon) || ''
      : '');

  return (
    <div className="animate-in fade-in duration-300">
      <section>
        <h2 className="text-base font-semibold text-foreground">{t('basicInfo')}</h2>
        <p className="mt-0.5 text-sm text-fg-dim">{t('basicInfoDesc')}</p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-fg-secondary">
              {t('eggName')} <span className="text-[#FF5722]">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={t('eggNamePlaceholder')}
              className="w-full h-[42px] rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-fg-secondary">
              {t('category')} <span className="text-[#FF5722]">*</span>
            </label>
            <CategorySelect
              value={form.category}
              onChange={(cat) => setForm((p) => ({ ...p, category: cat }))}
              initialCategories={preloadedCategories}
            />
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-fg-secondary">
              {t('descriptionLabel')} <span className="text-[#FF5722]">*</span>
            </label>
            <span className="text-xs text-fg-subtle">
              {form.description?.length || 0} / 150
            </span>
          </div>
          <textarea
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder={t('descriptionPlaceholder')}
            className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 min-h-[80px]"
            maxLength={150}
            required
          />
        </div>

        {isHourly && (
          <div className="mt-4">
            <label className="mb-2 block text-sm font-medium text-fg-secondary">
              {t('hourlyRate')}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.hourlyRate}
              onChange={(e) => setForm((f) => ({ ...f, hourlyRate: e.target.value }))}
              placeholder={t('hourlyRatePlaceholder')}
              className="w-full h-[42px] rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
            />
            <p className="mt-1.5 text-xs text-fg-subtle">{t('hourlyRateHint')}</p>
          </div>
        )}

        <div className="mt-4">
          <label className="mb-2 block text-sm font-medium text-fg-secondary">
            {t('eggIcon')} <span className="text-[#FF5722]">*</span>
          </label>
          <div className="flex items-center gap-3">
            {imageSrc && (
              <div className="relative w-11 h-11 bg-foreground/[0.02] border border-foreground/[0.06] rounded-lg overflow-hidden shrink-0 flex items-center justify-center">
                <SafeImage
                  src={imageSrc}
                  alt={t('eggIcon')}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div
              className="flex-1 min-w-0"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFileSelection(e.dataTransfer.files?.[0]);
              }}
            >
              <button
                type="button"
                onClick={handleOpenDrawer}
                disabled={uploadingIcon}
                className={`flex items-center justify-between w-full rounded-lg border px-4 h-[42px] text-sm text-fg-dim transition-colors outline-none ${
                  isDragging
                    ? 'bg-[#FF5722]/10 border-[#FF5722] text-[#FF5722]'
                    : 'bg-foreground/[0.02] border-foreground/[0.06] hover:bg-foreground/[0.04] hover:border-foreground/[0.1]'
                }`}
              >
                <span className="truncate">
                  {uploadingIcon
                    ? t('uploadingIcon')
                    : form.icon
                    ? t('changeIcon')
                    : t('uploadIcon')}
                </span>
                {uploadingIcon ? (
                  <Loader2 size={16} className="animate-spin text-fg-dim shrink-0" />
                ) : (
                  <Upload size={16} className="text-fg-dim shrink-0" />
                )}
              </button>
            </div>

            {form.icon && (
              <div className="flex items-center gap-2 shrink-0">
                {pendingIconFile && (
                  <button
                    type="button"
                    onClick={handleOpenDrawer}
                    className="flex items-center justify-center h-[42px] w-[42px] rounded-lg bg-foreground/[0.04] border border-foreground/[0.08] text-fg-dim hover:text-foreground hover:bg-foreground/[0.08] transition-colors"
                    title={tProfile('cropImage')}
                  >
                    <Crop size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRemoveIcon}
                  className="flex items-center justify-center h-[42px] w-[42px] rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                  title={t('removeIcon')}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>
          <p className="mt-2 text-xs text-fg-subtle">{t('iconHelp')}</p>
        </div>
      </section>

      <ImageUploadDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setCropFile(null);
        }}
        initialFile={cropFile}
        currentImage={imageSrc}
        onCropComplete={handleCropComplete}
        cropShape="square"
        title={t('eggIcon')}
        subtitle={t('iconHelp')}
        cropTitle={tProfile('cropImage')}
        cropSubtitle={tProfile('cropImageDesc')}
        zIndex="z-[110]"
      />
    </div>
  );
}

export default EggFormBasicSection;
