import React, {useEffect, useState} from 'react';
import {resolveMediaUrl} from '../lib/storeService';
import {sanitizeImageSrc} from '../lib/security';

interface SmartImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallback?: React.ReactNode;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  fallback = null,
  onError,
  ...rest
}) => {
  const [resolved, setResolved] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    const cleanInput = sanitizeImageSrc(src);
    if (!cleanInput) {
      setResolved('');
      if (src) setFailed(true);
      return;
    }
    if (
      !cleanInput.startsWith('ngmedia://') &&
      !cleanInput.startsWith('ngproof://') &&
      !cleanInput.startsWith('ngcmedia://')
    ) {
      setResolved(cleanInput);
      return;
    }
    resolveMediaUrl(cleanInput)
      .then((url) => {
        if (!cancelled) {
          const safeUrl = sanitizeImageSrc(url);
          if (safeUrl) setResolved(safeUrl);
          else setFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!src || failed || !resolved) {
    return <>{fallback}</>;
  }

  return (
    <img
      loading="lazy"
      decoding="async"
      {...rest}
      src={resolved}
      onError={(e) => {
        setFailed(true);
        if (onError) onError(e);
      }}
    />
  );
};
