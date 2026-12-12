import React, { useEffect, useRef, useState } from 'react';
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
  { id: 'opportunities', label: 'Postgraduate & Jobs' },
  { id: 'sports', label: 'SPA Football Club' },
];

export function Header({
  activeView,
  onNavigate,
  onOpenAuth,
  onSignOut,
  currentUser,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleNavClick = (view: PortalView) => {
    onNavigate(view);
    setMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#1b527c] bg-[#236A9F] text-white shadow-xs">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:gap-6 lg:px-8">
        {/* Zone 1: Circular Emblem + Brand Name */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('studio');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex min-w-0 items-center gap-3 font-display text-xs sm:text-sm lg:text-base font-bold leading-snug tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] rounded-sm"
        >
          <PasamuEmblem
            className="w-10 h-10 rounded-full bg-white p-0.5 object-contain shadow-sm"
            alt="PASAMU Official Emblem"
          />
          <span className="max-w-[240px] sm:max-w-[400px] lg:max-w-none">
            Planning and Architecture Student Association of Maseno University - (PASAMU)
          </span>
        </a>

        {/* Zone 2: Portal Sign In / User Status + Three-Bar Dropdown Menu on the Right */}
        <div ref={dropdownRef} className="relative flex items-center gap-3 shrink-0">
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-2.5 shrink-0">
              <span className="max-w-[150px] truncate text-xs font-semibold text-white">
                {currentUser.full_name}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${
                  currentUser.role === 'lecturer' ||
                  currentUser.role === 'admin' ||
                  currentUser.role === 'sports_manager'
                    ? 'bg-[#D2D43B] text-[#202323]'
                    : 'bg-[#58A75B] text-white'
                }`}
              >
                {currentUser.role === 'admin'
                  ? 'ADMIN'
                  : currentUser.role === 'sports_manager'
                    ? 'SPORTS MANAGER'
                    : currentUser.role === 'lecturer'
                      ? 'LECTURER'
                      : 'STUDENT'}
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
            <>
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:inline-flex items-center justify-center rounded-md border border-white/35 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D2D43B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#236A9F]"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:inline-flex items-center justify-center rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#236A9F] transition-colors duration-150 hover:bg-[#F4F5F2] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D2D43B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#236A9F]"
              >
                Sign In
              </button>
            </>
          )}

          {/* Three-Bar Dropdown Menu Trigger */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/35 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D2D43B]"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Dropdown Navigation Menu */}
          {menuOpen && (
            <nav
              aria-label="Primary portal navigation"
              role="menu"
              className="absolute right-0 top-full mt-2 w-64 origin-top-right rounded-xl border border-slate-200 bg-white p-2 text-[#202323] shadow-xl z-50"
            >
              <div className="px-3 py-1.5 text-[11px] font-mono font-semibold tracking-wider text-[#236A9F] uppercase border-b border-slate-100 mb-1">
                Portal Navigation
              </div>

              <div className="flex flex-col gap-0.5">
                {NAV_ITEMS.map((item) => {
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavClick(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                        isActive
                          ? 'bg-[#398FC9]/12 text-[#236A9F] font-semibold'
                          : 'text-[#202323] font-medium hover:bg-[#F4F5F2]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive && (
                        <span
                          className="h-2 w-2 rounded-full bg-[#D2D43B] ring-1 ring-[#236A9F]/30"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Mobile Auth Fallback inside Dropdown for narrow screens */}
              <div className="mt-2 border-t border-slate-100 pt-2 sm:hidden">
                {currentUser ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F4F5F2] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#202323]">
                        {currentUser.full_name}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          currentUser.role === 'lecturer' ||
                          currentUser.role === 'admin' ||
                          currentUser.role === 'sports_manager'
                            ? 'bg-[#D2D43B] text-[#202323]'
                            : 'bg-[#58A75B] text-white'
                        }`}
                      >
                        {currentUser.role === 'admin'
                          ? 'ADMIN'
                          : currentUser.role === 'sports_manager'
                            ? 'SPORTS MANAGER'
                            : currentUser.role === 'lecturer'
                              ? 'LECTURER'
                              : 'STUDENT'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#202323] hover:bg-slate-50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAuth();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[#236A9F]/30 bg-white px-3 text-sm font-semibold text-[#236A9F] hover:bg-[#F4F5F2]"
                    >
                      Log In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAuth();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[#236A9F] px-3 text-sm font-semibold text-white hover:bg-[#1b527c]"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
}
