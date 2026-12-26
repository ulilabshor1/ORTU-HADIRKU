import React, { useState } from 'react';
import { APP_MASCOT_LOGO_DEFAULT, SCHOOL_LOGO_DEFAULT } from '../../context/DataContext';

export const BrandLogoImg: React.FC<{
  src?: string;
  fallbackType: 'school' | 'mascot';
  alt: string;
  className?: string;
}> = ({ src, fallbackType, alt, className = 'w-full h-full object-contain' }) => {
  const [hasError, setHasError] = useState(false);
  const resolvedSrc =
    src || (fallbackType === 'school' ? SCHOOL_LOGO_DEFAULT : APP_MASCOT_LOGO_DEFAULT);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full rounded-xl bg-emerald-900 text-white flex items-center justify-center font-display font-bold text-xs tracking-tight"
      >
        {fallbackType === 'school' ? 'SDN4' : 'BIO'}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
