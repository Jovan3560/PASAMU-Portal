import React, { useState } from 'react';

export const PASAMU_LOGO_URL =
  'https://jamprkfwktudycjvdvsw.supabase.co/storage/v1/object/public/portal-images/pasamu%20logo.png';

interface PasamuEmblemProps {
  className?: string;
  alt?: string;
  variant?: 'badge' | 'watermark';
}

export function PasamuEmblem({
  className = 'w-10 h-10 rounded-full bg-white p-0.5 object-contain shadow-sm',
  alt = 'PASAMU Official Emblem',
  variant = 'badge',
}: PasamuEmblemProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    if (variant === 'watermark') {
      return (
        <div
          aria-hidden="true"
          className={`flex items-center justify-center rounded-full border-2 border-white/30 text-white/30 ${className}`}
        >
          <svg
            viewBox="0 0 64 64"
            className="h-3/4 w-3/4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <circle cx="32" cy="32" r="27" />
            <circle cx="32" cy="32" r="21" strokeDasharray="3 3" />
            <path d="M32 13L18 47M32 13L46 47M22 37H42" strokeLinecap="round" />
          </svg>
        </div>
      );
    }

    return (
      <span
        role="img"
        aria-label={alt}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-[#398FC9]/25 ${className}`}
      >
        <svg
          viewBox="0 0 40 40"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="20" cy="20" r="18" fill="#F4F5F2" stroke="#236A9F" strokeWidth="1.8" />
          <circle cx="20" cy="20" r="14" stroke="#398FC9" strokeWidth="1" strokeDasharray="2.5 2.5" />
          <path
            d="M20 8L11.5 29M20 8L28.5 29"
            stroke="#236A9F"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M14 23H26" stroke="#58A75B" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="20" cy="8" r="2" fill="#D2D43B" stroke="#236A9F" strokeWidth="1" />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={PASAMU_LOGO_URL}
      alt={variant === 'watermark' ? '' : alt}
      aria-hidden={variant === 'watermark' ? true : undefined}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`shrink-0 ${className}`}
    />
  );
}
