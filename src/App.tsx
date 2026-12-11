import React, { useEffect, useState } from 'react';
import { ArrowRight, IdCard } from 'lucide-react';
import { EventsFeedView } from './components/EventsFeedView';
import { Header } from './components/Header';
import { LeadershipDirectoryView } from './components/LeadershipDirectoryView';
import { MembershipModal } from './components/MembershipModal';
import { ResourceVaultView } from './components/ResourceVaultView';
import { SchemaInfoModal } from './components/SchemaInfoModal';
import { StudioGalleryView } from './components/StudioGalleryView';
import { HERO_STUDIO_IMAGE } from './data/seedData';
import { isSupabaseConfigured } from './lib/supabase';
import type { DigitalMember, PortalView } from './types/pasamu';

const MEMBER_STORAGE_KEY = 'pasamu_digital_member_v1';

const PORTAL_SECTIONS: {
  id: PortalView;
  index: string;
  title: string;
  summary: string;
}[] = [
  {
    id: 'studio',
    index: '01',
    title: 'Studio Gallery',
    summary: 'Approved jury boards & exhibition winners',
  },
  {
    id: 'vault',
    index: '02',
    title: 'Resource Vault',
    summary: 'PLUPA acts, CIDPs, GIS layers & past papers',
  },
  {
    id: 'events',
    index: '03',
    title: 'Events & Careers',
    summary: 'Field trips, packing lists & attachment calls',
  },
  {
    id: 'leadership',
    index: '04',
    title: 'Executive Council',
    summary: 'Student representatives & studio leads',
  },
];

export default function App() {
  const [activeView, setActiveView] = useState<PortalView>('studio');
  const [isMembershipOpen, setIsMembershipOpen] = useState(false);
  const [isSchemaOpen, setIsSchemaOpen] = useState(false);
  const [heroImageError, setHeroImageError] = useState(false);

  const [savedMember, setSavedMember] = useState<DigitalMember | null>(() => {
    try {
      const raw = localStorage.getItem(MEMBER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as DigitalMember) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const hash = window.location.hash.replace('#', '') as PortalView;
    if (hash === 'studio' || hash === 'vault' || hash === 'events' || hash === 'leadership') {
      setActiveView(hash);
    }
  }, []);

  function handleNavigate(view: PortalView) {
    setActiveView(view);
    window.history.replaceState(null, '', `#${view}`);
    const mainEl = document.getElementById('portal-workspace');
    if (mainEl) {
      mainEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleMemberRegistered(member: DigitalMember) {
    setSavedMember(member);
    try {
      localStorage.setItem(MEMBER_STORAGE_KEY, JSON.stringify(member));
    } catch {
      // ignore storage failure
    }
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenMembership={() => setIsMembershipOpen(true)}
        hasDigitalId={Boolean(savedMember)}
      />

      {/* Architectural Split Hero */}
      <section className="border-b border-slate-200 bg-white drafting-grid">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Institutional Typographic Hierarchy */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <div className="space-y-5">
                <p className="text-xs font-mono tracking-wider text-[#1b4332] uppercase">
                  Maseno University · School of Planning &amp; Architecture
                </p>

                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl leading-[1.12] text-balance">
                  Designing resilient East African spaces and settlements.
                </h1>

                <p className="max-w-xl text-base text-slate-600 leading-relaxed">
                  The official student portal for the Planning and Architecture Student Association of Maseno University. Explore approved studio portfolios, download statutory and GIS datasets, track field excursions, and issue your verified digital membership card.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setIsMembershipOpen(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#1b4332] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#143326] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706] focus-visible:ring-offset-2"
                >
                  <IdCard className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {savedMember
                      ? `Digital ID · ${savedMember.pasamu_id}`
                      : 'Register Digital Membership'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('vault')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:text-[#1b4332] whitespace-nowrap shrink-0"
                >
                  <span>Browse Spatial Vault</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Right Column: Matching-Height Studio Pavilion Photograph */}
            <div className="lg:col-span-6">
              <div className="h-full min-h-[260px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {!heroImageError ? (
                  <img
                    src={HERO_STUDIO_IMAGE}
                    alt="Maseno University timber and stone architecture studio pavilion overlooking green ridges at golden hour"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] items-center justify-center bg-[#1b4332] p-8 text-white">
                    <p className="font-display text-lg font-semibold">
                      PASAMU · Studio &amp; Spatial Planning Commons
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column Portal Index Strip Below Hero Split */}
          <div className="mt-10 grid grid-cols-1 gap-3 border-t border-slate-200 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {PORTAL_SECTIONS.map((sec) => {
              const isActive = activeView === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleNavigate(sec.id)}
                  className={`group flex flex-col justify-between rounded-lg border p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332] ${
                    isActive
                      ? 'border-[#1b4332] bg-[#1b4332] text-white'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        isActive ? 'text-amber-300' : 'text-[#d97706]'
                      }`}
                    >
                      {sec.index}
                    </span>
                    <ArrowRight
                      className={`h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 ${
                        isActive ? 'text-white/80' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-2">
                    <div className="font-display text-base font-bold">{sec.title}</div>
                    <p
                      className={`mt-0.5 text-xs ${
                        isActive ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      {sec.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Active Workspace View */}
      <main
        id="portal-workspace"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8 lg:py-12"
      >
        {!isSupabaseConfigured && (
          <div className="mb-8 flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Preview archive active — configure <span className="font-mono text-slate-800">VITE_SUPABASE_URL</span> and <span className="font-mono text-slate-800">VITE_SUPABASE_ANON_KEY</span> to sync live records.
            </span>
            <button
              type="button"
              onClick={() => setIsSchemaOpen(true)}
              className="font-medium text-[#1b4332] hover:underline whitespace-nowrap text-left sm:text-right"
            >
              View Supabase SQL Schema
            </button>
          </div>
        )}

        {activeView === 'studio' && <StudioGalleryView />}
        {activeView === 'vault' && <ResourceVaultView />}
        {activeView === 'events' && <EventsFeedView />}
        {activeView === 'leadership' && <LeadershipDirectoryView />}
      </main>

      {/* Clean Institutional Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-[#1b4332]">
              PASAMU — Maseno University
            </p>
            <p className="text-xs text-slate-500">
              Planning &amp; Architecture Student Association · Kisumu–Busia Highway, Maseno, Kenya
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => handleNavigate('studio')}
              className="hover:text-[#1b4332]"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('vault')}
              className="hover:text-[#1b4332]"
            >
              Vault
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('events')}
              className="hover:text-[#1b4332]"
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('leadership')}
              className="hover:text-[#1b4332]"
            >
              Leadership
            </button>
            <button
              type="button"
              onClick={() => setIsMembershipOpen(true)}
              className="text-[#1b4332] hover:underline"
            >
              Digital Membership
            </button>
            <button
              type="button"
              onClick={() => setIsSchemaOpen(true)}
              className="text-slate-500 hover:text-slate-800"
            >
              Supabase SQL
            </button>
          </div>
        </div>
      </footer>

      <MembershipModal
        isOpen={isMembershipOpen}
        onClose={() => setIsMembershipOpen(false)}
        savedMember={savedMember}
        onMemberRegistered={handleMemberRegistered}
      />

      <SchemaInfoModal
        isOpen={isSchemaOpen}
        onClose={() => setIsSchemaOpen(false)}
      />
    </div>
  );
}
