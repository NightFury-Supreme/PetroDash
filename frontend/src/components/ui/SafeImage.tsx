'use client';

import React, { useState } from 'react';
import { resolveCdnUrl } from '@/utils/cdn';

export interface SafeImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallback?: React.ReactNode;
}

export function SafeImage({
  src,
  alt = '',
  fallback = null,
  className = '',
  onError,
  ...props
}: SafeImageProps) {
  const cleanSrc = resolveCdnUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!cleanSrc || failedSrc === cleanSrc) {
    return <>{fallback}</>;
  }

  return (
    <img
      {...props}
      src={cleanSrc}
      alt={alt}
      className={className}
      onError={(e) => {
        setFailedSrc(cleanSrc);
        if (onError) onError(e);
      }}
    />
  );
}

export default SafeImage;
