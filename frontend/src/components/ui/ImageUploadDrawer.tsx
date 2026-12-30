'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Upload, ArrowLeft, CheckCircle2, RefreshCw, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Drawer } from './Drawer';
import { SafeImage } from './SafeImage';
import { useToast } from './ToastProvider';
import { AvatarImageCropper, AvatarImageCropperRef } from '@/components/profile/drawers/AvatarImageCropper';

const ALLOWED_UPLOAD_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
]);

export function isAllowedUploadImageType(mimeType: string): boolean {
  return ALLOWED_UPLOAD_IMAGE_TYPES.has(String(mimeType || '').toLowerCase());
}

export interface ImageUploadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onCropComplete: (croppedFile: File) => Promise<void> | void;
  onRemove?: () => Promise<void> | void;
  removeLabel?: string;
  initialFile?: File | null;
  currentImage?: string | null;
  cropShape?: 'circle' | 'square' | 'flag';
  title?: string;
  subtitle?: string;
  cropTitle?: string;
  cropSubtitle?: string;
  zIndex?: string;
}

export function ImageUploadDrawer({
  isOpen,
  onClose,
  onCropComplete,
  onRemove,
  removeLabel,
  initialFile,
  currentImage,
  cropShape = 'square',
  title,
  subtitle,
  cropTitle,
  cropSubtitle,
  zIndex = 'z-[110]',
}: ImageUploadDrawerProps) {
  const tProfile = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const { showError } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cropperRef = useRef<AvatarImageCropperRef>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [applying, setApplying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const openKey = isOpen ? (initialFile ? 'open-file' : 'open') : 'closed';
  const [prevOpenKey, setPrevOpenKey] = useState(openKey);
  const [prevInitialFile, setPrevInitialFile] = useState<File | null | undefined>(initialFile);

  if (prevOpenKey !== openKey || prevInitialFile !== initialFile) {
    setPrevOpenKey(openKey);
    setPrevInitialFile(initialFile);
    if (!isOpen) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setDragActive(false);
      setApplying(false);
    } else if (initialFile) {
      setSelectedFile(initialFile);
      setPreviewUrl(null);
    }
  }

  useEffect(() => {
    if (!isOpen || !initialFile) return;
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled && typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(initialFile);
    return () => {
      cancelled = true;
      reader.abort();
    };
  }, [isOpen, initialFile]);

  useEffect(() => {
    if (!previewUrl || !previewUrl.startsWith('blob:')) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSelectFile = (file: File) => {
    if (!isAllowedUploadImageType(file.type)) {
      showError(tProfile('invalidFileType'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError(tProfile('fileTooLarge'));
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) validateAndSelectFile(e.dataTransfer.files[0]);
  };

  const handleBack = () => {
    if (isCropping) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setSelectedFile(null);
    } else {
      onClose();
    }
  };

  const handleApply = async () => {
    if (!selectedFile) return;
    setApplying(true);
    try {
      const croppedFile = cropperRef.current
        ? await cropperRef.current.getCroppedFile()
        : selectedFile;
      await onCropComplete(croppedFile);
      onClose();
    } catch (e: unknown) {
      if (e instanceof Error && e.message) {
        showError(e.message);
      }
    } finally {
      setApplying(false);
    }
  };

  const isCropping = Boolean(selectedFile && previewUrl);

  const drawerTitle = isCropping
    ? (cropTitle || tProfile('cropImage'))
    : (title || tProfile('updateAvatar'));

  const drawerSubtitle = isCropping
    ? (cropSubtitle || tProfile('cropImageDesc'))
    : (subtitle || tProfile('uploadAvatarDesc'));

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      {isCropping ? (
        <button
          type="button"
          onClick={handleBack}
          disabled={applying}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180 shrink-0" />
          <span>{tCommon('back')}</span>
        </button>
      ) : onRemove ? (
        <button
          type="button"
          onClick={async () => {
            setRemoving(true);
            try {
              await onRemove();
            } finally {
              setRemoving(false);
            }
          }}
          disabled={applying || removing || !currentImage}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
        >
          <RotateCcw className={`h-3.5 w-3.5 shrink-0 ${removing ? 'animate-spin' : ''}`} />
          <span>{removeLabel || tProfile('resetGravatar')}</span>
        </button>
      ) : null}

      <button
        type="button"
        onClick={handleApply}
        disabled={!isCropping || applying || removing}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] hover:bg-[#ff6939] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {applying ? (
          <>
            <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>{tCommon('saving')}</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{tCommon('save')}</span>
          </>
        )}
      </button>
    </div>
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={drawerTitle}
      subtitle={drawerSubtitle}
      footer={footer}
      zIndex={zIndex}
    >
      <div className="space-y-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) validateAndSelectFile(e.target.files[0]);
          }}
        />

        {isCropping && selectedFile && previewUrl ? (
          <AvatarImageCropper
            ref={cropperRef}
            imageSrc={previewUrl}
            originalFile={selectedFile}
            cropShape={cropShape}
            onChangeImage={() => fileInputRef.current?.click()}
            disabled={applying}
          />
        ) : (
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex flex-col items-center justify-center min-h-[320px] sm:min-h-[360px] py-12 sm:py-16 px-8 border-2 border-dashed rounded-2xl cursor-pointer transition-colors ${
              dragActive
                ? 'border-[#FF5722] bg-[#FF5722]/5'
                : 'border-foreground/[0.1] hover:border-foreground/[0.2] bg-surface-2'
            }`}
          >
            {currentImage ? (
              <div className="h-24 w-24 mb-4 rounded-xl overflow-hidden border border-foreground/10 bg-foreground/[0.02] flex items-center justify-center shadow-lg">
                <SafeImage
                  src={currentImage}
                  alt=""
                  className="h-full w-full object-contain"
                  fallback={<Upload className="h-8 w-8 text-fg-dim" />}
                />
              </div>
            ) : (
              <div className="mb-4 flex items-center justify-center text-fg-dim">
                <Upload className="h-7 w-7" />
              </div>
            )}
            <p className="text-base font-medium text-foreground text-center">{tProfile('dragDropImage')}</p>
            <p className="text-xs text-fg-dim mt-1 text-center">{tProfile('supportedFormats')}</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}

export default ImageUploadDrawer;

