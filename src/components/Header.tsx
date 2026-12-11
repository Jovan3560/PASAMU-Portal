import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PortalView } from '../types/pasamu';

interface HeaderProps {
  activeView: PortalView;
  onNavigate: (view: PortalView) => void;
  onOpenMembership: () => void;
  hasDigitalId: boolean;
}

const NAV_ITEMS: { id: PortalView; label: string }[] = [
  { id: 'studio', label: 'Studio' },
  { id: 'vault', label: 'Vault' },
  { id: 'events', label: 'Events' },
  { id: 'leadership', label: 'Leadership' },
];

export function Header({
  activeView,
  onNavigate,
  onOpenMembership,
  hasDigitalId,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (view: PortalView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('studio');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-xl font-bold tracking-tight text-[#1b4332] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332] rounded-sm"
        >
          PASAMU
        </a>

        {/* Zone 2: 4 Concise Single-Line Text Navigation Links */}
        <nav
          aria-label="Primary portal navigation"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332] rounded-sm ${
                  isActive
                    ? 'text-[#1b4332] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[1px] h-0.5 bg-[#d97706]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMembership}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-[#1b4332] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#143326] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706] focus-visible:ring-offset-2"
          >
            {hasDigitalId ? 'Digital ID' : 'Join PASAMU'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex min-h-[44px] items-center justify-between rounded-md px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-[#1b4332] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="h-1.5 w-4 bg-[#d97706]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenMembership();
              }}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-md bg-[#1b4332] px-4 text-sm font-medium text-white hover:bg-[#143326]"
            >
              {hasDigitalId ? 'View Digital ID' : 'Join PASAMU'}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
