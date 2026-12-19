import React, { useState } from 'react';

export const BRAND_LOGO_SRC = '/assets/aistudio/Logo_CorteStudio_com_C_coral_e_play_bdc49a8d.png';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-auto',
  md: 'h-10 sm:h-11 w-auto',
  lg: 'h-12 sm:h-14 w-auto',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className={`inline-flex items-center font-display text-lg font-extrabold tracking-tight ${className}`}>
        <span className="text-slate-900 dark:text-white">Corte</span>
        <span className="text-[#FF4F38]">Studio</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-xl transition-colors dark:bg-white dark:px-2.5 dark:py-1 ${className}`}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt="CorteStudio"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} object-contain select-none mix-blend-multiply dark:mix-blend-normal`}
      />
    </span>
  );
};
