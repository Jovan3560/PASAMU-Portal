import React, { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import type { PortalView, UserProfile } from '../types/pasamu';
import { PasamuEmblem } from './PasamuEmblem';

interface HeaderProps {
  activeView: PortalView;
  onNavigate: (view: PortalView) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  currentUser: UserProfile | null;
}

const NAV_ITEMS: { id: PortalView; label: string }[] = [
  { id: 'studio', label: 'Studio' },
  { id: 'updates', label: 'Updates' },
  { id: 'vault', label: 'Vault' },
  { id: 'events', label: 'Events' },
  { id: 'leadership', label: 'Leadership' },
];

export function Header({
  activeView,
  onNavigate,
  onOpenAuth,
  onSignOut,
  currentUser,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (view: PortalView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#1b527c] bg-[#236A9F] text-white shadow-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Circular Emblem + Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('studio');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-3 font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] rounded-sm"
        >
          <PasamuEmblem
            className="w-10 h-10 rounded-full bg-white p-0.5 object-contain shadow-sm"
            alt="PASAMU Official Emblem"
          />
          <span>PASAMU</span>
        </a>

        {/* Zone 2: 5 Concise Single-Line Text Navigation Links */}
        <nav
          aria-label="Primary portal navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-white/85"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] rounded-sm ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[1px] h-0.5 bg-white"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Portal Sign In OR Logged-in User Pill + Sign Out */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-2.5 shrink-0">
              <span className="max-w-[150px] truncate text-xs font-semibold text-white">
                {currentUser.full_name}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${
                  currentUser.role === 'lecturer'
                    ? 'bg-[#D2D43B] text-[#202323]'
                    : 'bg-[#58A75B] text-white'
                }`}
              >
                {currentUser.role === 'lecturer' ? 'LECTURER' : 'STUDENT'}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center justify-center rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#236A9F] transition-colors duration-150 hover:bg-[#F4F5F2] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D2D43B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#236A9F]"
            >
              Portal Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/30 text-white hover:bg-white/10 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/15 bg-[#1b527c] px-4 py-3 md:hidden">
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
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="h-1.5 w-4 bg-[#D2D43B]" aria-hidden="true" />
                  )}
                </button>
              );
            })}

            {currentUser ? (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-white/20 bg-white/10 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {currentUser.full_name}
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      currentUser.role === 'lecturer'
                        ? 'bg-[#D2D43B] text-[#202323]'
                        : 'bg-[#58A75B] text-white'
                    }`}
                  >
                    {currentUser.role === 'lecturer' ? 'LECTURER' : 'STUDENT'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSignOut();
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-md bg-white px-4 text-sm font-semibold text-[#236A9F] hover:bg-[#F4F5F2]"
              >
                Portal Sign In
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
