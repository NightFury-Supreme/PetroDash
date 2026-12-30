'use client';

import React, { useState } from 'react';
import { Upload, Trash2, Loader2, Crop } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SafeImage, ImageUploadDrawer, isAllowedUploadImageType } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { useBillingConfig } from '@/hooks/billing';
import { resolveCdnUrl } from '@/utils/cdn';
import type { LocationFormData } from './types';

const INPUT_CLASS =
  'w-full h-[42px] rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60';

interface LocationFormBasicSectionProps {
  form: LocationFormData;
  setForm: React.Dispatch<React.SetStateAction<LocationFormData>>;
  flagPreview: string | null;
  setPendingFlagFile: (file: File | null) => void;
  setFlagPreview: (preview: string | null) => void;
  uploadingFlag: boolean;
  pendingFlagFile?: File | null;
}

export function LocationFormBasicSection({
  form,
  setForm,
  flagPreview,
  setPendingFlagFile,
  setFlagPreview,
  uploadingFlag,
  pendingFlagFile,
}: LocationFormBasicSectionProps) {
  const t = useTranslations('admin.locations');
  const tCommon = useTranslations('Common');
  const tProfile = useTranslations('Profile');
  const tErrorBackend = useTranslations('BackendErrors');
  const { isHourly } = useBillingConfig();
  const { showError } = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const revokePreviewBlob = (url: string | null | undefined) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  const handleFileSelection = (file: File | undefined | null) => {
    if (!file) return;
    if (!isAllowedUploadImageType(file.type)) {
      showError(tErrorBackend('ERR_UPLOAD_INVALID_IMAGE'));
      return;
    }
    setCropFile(file);
    setIsDrawerOpen(true);
  };

  const handleCropComplete = (croppedFile: File) => {
    revokePreviewBlob(flagPreview);
    setPendingFlagFile(croppedFile);
    setFlagPreview(URL.createObjectURL(croppedFile));
    setForm((f) => ({ ...f, flag: 'pending' }));
    setIsDrawerOpen(false);
    setCropFile(null);
  };

  const handleOpenDrawer = () => {
    setCropFile(pendingFlagFile || null);
    setIsDrawerOpen(true);
  };

  const handleRemoveFlag = () => {
    revokePreviewBlob(flagPreview);
    setPendingFlagFile(null);
    setFlagPreview(null);
    setForm((f) => ({ ...f, flag: '' }));
  };

  const currentFlagSrc =
    flagPreview ||
    (form.flag && form.flag !== 'pending'
      ? resolveCdnUrl(form.flag) || ''
      : '');

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">{t('form.basicInfo')}</h3>
        <p className="text-xs text-fg-dim">{t('form.basicInfoDesc')}</p>
      </div>
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-fg-secondary mb-1.5">
            {t('form.locationName')} <span className="text-[#FF5722]">*</span>
          </label>
          <input
            className={INPUT_CLASS}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder={t('form.locationNamePlaceholder')}
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-fg-secondary mb-1.5">
            {t('form.locationFlag')} <span className="text-[#FF5722]">*</span>
          </label>
          <div className="flex items-center gap-3">
            {currentFlagSrc && (
              <div className="relative w-11 h-11 bg-foreground/[0.02] border border-foreground/[0.06] rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center">
                <SafeImage
                  src={currentFlagSrc}
                  alt={t('form.locationFlag')}
                  className="w-full h-full object-contain"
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
                disabled={uploadingFlag}
                className={`flex items-center justify-between gap-2 min-w-0 w-full rounded-lg border px-3 sm:px-4 h-[42px] text-sm text-fg-dim transition-colors outline-none ${isDragging
                    ? 'bg-[#FF5722]/10 border-[#FF5722] text-[#FF5722]'
                    : 'bg-foreground/[0.02] border-foreground/[0.06] hover:bg-foreground/[0.04] hover:border-foreground/[0.1]'
                  }`}
              >
                <span className="truncate">
                  {uploadingFlag
                    ? tCommon('uploading')
                    : form.flag
                      ? t('form.changeFlag')
                      : t('form.uploadIcon')}
                </span>
                {uploadingFlag ? (
                  <Loader2 size={16} className="animate-spin text-fg-dim shrink-0" />
                ) : (
                  <Upload size={16} className="text-fg-dim shrink-0" />
                )}
              </button>
            </div>

            {form.flag && (
              <div className="flex items-center gap-2 shrink-0">
                {pendingFlagFile && (
                  <button
                    type="button"
                    onClick={handleOpenDrawer}
                    className="flex-shrink-0 flex items-center justify-center w-[42px] h-[42px] rounded-lg border border-foreground/[0.08] bg-foreground/[0.04] text-fg-dim hover:text-foreground hover:bg-foreground/[0.08] transition-colors"
                    title={tProfile('cropImage')}
                  >
                    <Crop size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRemoveFlag}
                  title={tCommon('remove')}
                  aria-label={tCommon('remove')}
                  className="flex-shrink-0 flex items-center justify-center w-[42px] h-[42px] rounded-lg border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-fg-subtle">{t('form.uploadHint')}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-fg-secondary mb-1.5">
            {t('form.nodeIp')} <span className="text-[#FF5722]">*</span>
          </label>
          <input
            className={INPUT_CLASS}
            value={form.latencyUrl}
            onChange={(e) => setForm((f) => ({ ...f, latencyUrl: e.target.value }))}
            placeholder={t('form.nodeIpPlaceholder')}
            required
          />
          <p className="mt-1 text-[10px] text-fg-subtle">{t('form.nodeIpHint')}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-fg-secondary mb-1.5">
            {t('form.serverLimit')}
          </label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={form.serverLimit}
            onChange={(e) => setForm((f) => ({ ...f, serverLimit: e.target.value }))}
            min="0"
            placeholder={t('form.serverLimitPlaceholder')}
          />
          <p className="mt-1 text-[10px] text-fg-subtle">{t('form.serverLimitHint')}</p>
        </div>

        {isHourly && (
          <div>
            <label className="block text-xs font-medium text-fg-secondary mb-1.5">
              {t('form.hourlyRate')}
            </label>
            <input
              type="number"
              className={INPUT_CLASS}
              value={form.hourlyRate}
              onChange={(e) => setForm((f) => ({ ...f, hourlyRate: e.target.value }))}
              min="0"
              step="0.01"
              placeholder={t('form.hourlyRatePlaceholder')}
            />
            <p className="mt-1 text-[10px] text-fg-subtle">{t('form.hourlyRateHint')}</p>
          </div>
        )}
      </div>

      <ImageUploadDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setCropFile(null);
        }}
        initialFile={cropFile}
        currentImage={currentFlagSrc}
        onCropComplete={handleCropComplete}
        cropShape="flag"
        title={t('form.locationFlag')}
        subtitle={t('form.uploadHint')}
        cropTitle={tProfile('cropImage')}
        cropSubtitle={tProfile('cropImageDesc')}
        zIndex="z-[110]"
      />
    </div>
  );
}

export default LocationFormBasicSection;
