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

  const isPlanning = track === 'Urban and Regional Planning';
  const isGis = track === 'Geospatial Information Systems';

  return (
    <div
      className={`relative overflow-hidden bg-[#F4F5F2] flex items-center justify-center ${className}`}
      aria-label={alt}
    >
      {/* Spatial & planning drafting plate fallback / bespoke vector drawing */}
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
          <g stroke="#236A9F" strokeOpacity="0.4" strokeWidth="1.2">
            <path d="M 30 220 Q 120 150 200 185 T 370 110" />
            <path d="M 30 245 Q 130 180 215 210 T 370 140" />
            <path d="M 30 190 Q 115 115 190 155 T 370 80" />
            <circle cx="195" cy="175" r="48" stroke="#58A75B" strokeOpacity="0.65" strokeDasharray="4 4" />
            <circle cx="195" cy="175" r="7" fill="#D2D43B" fillOpacity="0.9" />
            <line x1="70" y1="60" x2="330" y2="240" strokeDasharray="3 3" />
          </g>
        ) : isGis ? (
          <g stroke="#236A9F" strokeOpacity="0.42" strokeWidth="1.2">
            <polygon points="80,210 155,95 255,125 320,215 195,245" fill="#398FC9" fillOpacity="0.08" />
            <line x1="155" y1="95" x2="195" y2="245" strokeDasharray="3 3" />
            <line x1="80" y1="210" x2="255" y2="125" stroke="#58A75B" strokeOpacity="0.6" />
            <circle cx="155" cy="95" r="4.5" fill="#236A9F" />
            <circle cx="255" cy="125" r="4.5" fill="#58A75B" />
            <circle cx="195" cy="245" r="4.5" fill="#D2D43B" />
            <circle cx="80" cy="210" r="4" fill="#398FC9" />
            <circle cx="320" cy="215" r="4" fill="#398FC9" />
          </g>
        ) : (
          <g stroke="#236A9F" strokeOpacity="0.4" strokeWidth="1.2">
            <circle cx="200" cy="150" r="32" stroke="#D2D43B" strokeWidth="2" />
            <circle cx="200" cy="150" r="64" stroke="#398FC9" strokeDasharray="5 4" />
            <circle cx="200" cy="150" r="96" stroke="#58A75B" strokeOpacity="0.55" strokeDasharray="3 3" />
            <line x1="80" y1="150" x2="320" y2="150" strokeOpacity="0.35" />
            <line x1="200" y1="40" x2="200" y2="260" strokeOpacity="0.35" />
            <circle cx="200" cy="150" r="6" fill="#236A9F" />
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

  const initials = (name ?? '')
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
