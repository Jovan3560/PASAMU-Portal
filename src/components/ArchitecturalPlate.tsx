import React, { useState } from 'react';
import type { Track } from '../types/pasamu';

interface ProjectPlateProps {
  src?: string | null;
  alt: string;
  courseCode: string;
  track: Track;
  className?: string;
}

export function ProjectPlate({
  src,
  alt,
  courseCode,
  track,
  className = '',
}: ProjectPlateProps) {
  const [hasError, setHasError] = useState(false);

  if (src && !hasError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  const isPlanning = track === 'Urban & Regional Planning';

  return (
    <div
      className={`relative overflow-hidden bg-[#F4F5F2] flex items-center justify-center ${className}`}
      aria-label={alt}
    >
      {/* Architectural drafting plate fallback / bespoke vector drawing */}
      <svg
        viewBox="0 0 400 300"
        className="h-full w-full text-[#398FC9]/20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`grid-${courseCode.replace(/\s+/g, '')}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              stroke="currentColor"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect
          width="400"
          height="300"
          fill={`url(#grid-${courseCode.replace(/\s+/g, '')})`}
        />
        {isPlanning ? (
          <g stroke="#236A9F" strokeOpacity="0.38" strokeWidth="1.2">
            <path d="M 30 220 Q 120 150 200 185 T 370 110" />
            <path d="M 30 245 Q 130 180 215 210 T 370 140" />
            <path d="M 30 190 Q 115 115 190 155 T 370 80" />
            <circle cx="195" cy="175" r="48" stroke="#58A75B" strokeOpacity="0.6" strokeDasharray="4 4" />
            <circle cx="195" cy="175" r="7" fill="#D2D43B" fillOpacity="0.85" />
            <line x1="70" y1="60" x2="330" y2="240" strokeDasharray="3 3" />
          </g>
        ) : (
          <g stroke="#236A9F" strokeOpacity="0.38" strokeWidth="1.2">
            <rect x="85" y="75" width="230" height="150" />
            <line x1="85" y1="130" x2="315" y2="130" />
            <line x1="175" y1="75" x2="175" y2="225" />
            <line x1="255" y1="75" x2="255" y2="225" />
            <path d="M 175 130 A 45 45 0 0 1 220 175" stroke="#398FC9" strokeOpacity="0.7" />
            <line x1="175" y1="175" x2="220" y2="175" stroke="#398FC9" strokeOpacity="0.7" />
            <line x1="65" y1="245" x2="335" y2="245" strokeOpacity="0.25" />
          </g>
        )}
      </svg>
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-mono text-[#202323]">
        <span className="bg-white/95 px-2 py-0.5 border border-[#398FC9]/30 tabular-nums">
          {courseCode}
        </span>
        <span className="bg-white/95 px-2 py-0.5 border border-slate-200 text-slate-600">
          Studio Plate
        </span>
      </div>
    </div>
  );
}

interface LeaderAvatarProps {
  src?: string | null;
  name: string;
  role: string;
}

export function LeaderAvatar({ src, name, role }: LeaderAvatarProps) {
  const [hasError, setHasError] = useState(false);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  if (src && !hasError) {
    return (
      <div className="aspect-square w-24 h-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <img
          src={src}
          alt={`${name} — ${role}`}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="aspect-square w-24 h-24 shrink-0 rounded-lg border border-slate-200 bg-[#236A9F] text-white flex flex-col items-center justify-center relative overflow-hidden"
      aria-label={`${name} — ${role}`}
    >
      <svg
        viewBox="0 0 96 96"
        className="absolute inset-0 h-full w-full opacity-20"
        fill="none"
      >
        <circle cx="48" cy="48" r="34" stroke="white" strokeWidth="1" />
        <line x1="48" y1="6" x2="48" y2="90" stroke="white" strokeWidth="0.8" />
        <line x1="6" y1="48" x2="90" y2="48" stroke="white" strokeWidth="0.8" />
      </svg>
      <span className="relative text-xl font-display font-semibold tracking-tight text-white">
        {initials}
      </span>
      <span className="relative mt-0.5 h-0.5 w-5 bg-[#D2D43B]" aria-hidden="true" />
    </div>
  );
}
