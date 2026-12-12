import React, { useEffect, useState } from 'react';
import { ArrowRight, IdCard } from 'lucide-react';
import { EventsFeedView } from './components/EventsFeedView';
import { Header } from './components/Header';
import { LeadershipDirectoryView } from './components/LeadershipDirectoryView';
import { LecturerUpdatesView } from './components/LecturerUpdatesView';
import { MembershipModal } from './components/MembershipModal';
import { OpportunitiesBoardView } from './components/OpportunitiesBoardView';
import { PasamuEmblem } from './components/PasamuEmblem';
import { PortalAuthModal } from './components/PortalAuthModal';
import { ResourceVaultView } from './components/ResourceVaultView';
import { SchemaInfoModal } from './components/SchemaInfoModal';
import { SpaFootballClubView } from './components/SpaFootballClubView';
import { StudioGalleryView } from './components/StudioGalleryView';
import {
  SEED_PENDING_PROJECTS,
  SEED_PROJECTS,
} from './data/seedData';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  normalizeTrack,
  type DigitalMember,
  type PortalView,
  type StudioProject,
  type UserProfile,
  type UserRole,
} from './types/pasamu';

const MEMBER_STORAGE_KEY = 'pasamu_digital_member_v1';
const AUTH_SESSION_STORAGE_KEY = 'pasamu_demo_session_profile_v1';
const LOCAL_PROJECTS_STORAGE_KEY = 'pasamu_projects_store_v1';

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
    summary: 'Approved boards, WIP pin-ups & crits',
  },
  {
    id: 'updates',
    index: '02',
    title: 'Faculty Updates',
    summary: 'Lecturer research, milestones & review queue',
  },
  {
    id: 'vault',
    index: '03',
    title: 'Resource Vault',
    summary: 'PLUPA acts, CIDPs, GIS layers & past papers',
  },
  {
    id: 'events',
    index: '04',
    title: 'Events & Careers',
    summary: 'Field trips, packing lists & attachment calls',
  },
  {
    id: 'leadership',
    index: '05',
    title: 'Executive Council',
    summary: 'Student representatives & studio leads',
  },
  {
    id: 'opportunities',
    index: '06',
    title: 'Postgraduate & Opportunities',
    summary: 'Jobs, internships & industrial attachments',
  },
  {
    id: 'sports',
    index: '07',
    title: 'SPA Football Club',
    summary: 'Match results, fixtures, standings & squad progress',
  },
];

export default function App() {
  const [activeView, setActiveView] = useState<PortalView>('studio');
  const [isMembershipOpen, setIsMembershipOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSchemaOpen, setIsSchemaOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (isSupabaseConfigured) return null;
    try {
      const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserProfile;
      return { ...parsed, track: normalizeTrack(parsed.track) };
    } catch {
      return null;
    }
  });

  const [savedMember, setSavedMember] = useState<DigitalMember | null>(() => {
    try {
      const raw = localStorage.getItem(MEMBER_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DigitalMember;
      return { ...parsed, track: normalizeTrack(parsed.track) };
    } catch {
      return null;
    }
  });

  const [approvedProjects, setApprovedProjects] = useState<StudioProject[]>([]);
  const [pendingProjects, setPendingProjects] = useState<StudioProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState<boolean>(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace('#', '') as PortalView;
    if (
      hash === 'studio' ||
      hash === 'updates' ||
      hash === 'vault' ||
      hash === 'events' ||
      hash === 'leadership' ||
      hash === 'opportunities' ||
      hash === 'sports'
    ) {
      setActiveView(hash);
    }
  }, []);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;

    let active = true;

    async function hydrateUserProfile(userId: string, email: string, meta: Record<string, unknown>) {
      if (!supabase) return;
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;

      if (data) {
        const profile = data as UserProfile;
        setCurrentUser({ ...profile, track: normalizeTrack(profile.track) });
      } else {
        setCurrentUser({
          id: userId,
          role: (meta.role as UserRole) ?? (email.endsWith('@maseno.ac.ke') ? 'lecturer' : 'student'),
          full_name: (meta.full_name as string) ?? email.split('@')[0],
          email,
          track: normalizeTrack((meta.track as string | undefined) ?? null),
          admission_number: (meta.admission_number as string | undefined) ?? null,
          year_of_study: (meta.year_of_study as UserProfile['year_of_study']) ?? null,
          staff_pf_number: (meta.staff_pf_number as string | undefined) ?? null,
          academic_title: (meta.academic_title as string | undefined) ?? null,
        });
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        hydrateUserProfile(
          data.session.user.id,
          data.session.user.email ?? '',
          (data.session.user.user_metadata ?? {}) as Record<string, unknown>
        );
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        hydrateUserProfile(
          session.user.id,
          session.user.email ?? '',
          (session.user.user_metadata ?? {}) as Record<string, unknown>
        );
      } else if (active) {
        setCurrentUser(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const isStaffReviewer =
      currentUser?.role === 'lecturer' || currentUser?.role === 'admin';

    async function loadProjects() {
      setProjectsLoading(true);
      setProjectsError(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          try {
            const raw = localStorage.getItem(LOCAL_PROJECTS_STORAGE_KEY);
            if (raw) {
              const all = (JSON.parse(raw) as StudioProject[]).map((p) => ({
                ...p,
                track: normalizeTrack(p.track),
              }));
              setApprovedProjects(
                all.filter(
                  (p) =>
                    (p.approval_status ?? p.status?.toLowerCase()) === 'approved'
                )
              );
              setPendingProjects(
                all.filter(
                  (p) =>
                    (p.approval_status ?? p.status?.toLowerCase()) !== 'approved'
                )
              );
            } else {
              setApprovedProjects(SEED_PROJECTS);
              setPendingProjects(SEED_PENDING_PROJECTS);
            }
          } catch {
            setApprovedProjects(SEED_PROJECTS);
            setPendingProjects(SEED_PENDING_PROJECTS);
          }
          setProjectsLoading(false);
        }
        return;
      }

      try {
        const { data: approvedData, error: approvedErr } = await supabase
          .from('projects')
          .select('*')
          .eq('status', 'Approved')
          .order('exhibition_winner', { ascending: false })
          .order('created_at', { ascending: false });

        if (approvedErr) throw approvedErr;

        if (!cancelled) {
          setApprovedProjects(
            ((approvedData as StudioProject[]) ?? []).map((p) => ({
              ...p,
              track: normalizeTrack(p.track),
            }))
          );
        }

        if (isStaffReviewer) {
          const { data: pendingData } = await supabase
            .from('projects')
            .select('*')
            .eq('status', 'Pending')
            .order('created_at', { ascending: false });
          if (!cancelled) {
            setPendingProjects(
              ((pendingData as StudioProject[]) ?? []).map((p) => ({
                ...p,
                track: normalizeTrack(p.track),
              }))
            );
          }
        } else if (currentUser?.id) {
          const { data: myPendingData } = await supabase
            .from('projects')
            .select('*')
            .eq('author_id', currentUser.id)
            .neq('status', 'Approved')
            .order('created_at', { ascending: false });
          if (!cancelled) {
            setPendingProjects(
              ((myPendingData as StudioProject[]) ?? []).map((p) => ({
                ...p,
                track: normalizeTrack(p.track),
              }))
            );
          }
        } else if (!cancelled) {
          setPendingProjects([]);
        }
      } catch (err) {
        if (!cancelled) {
          setProjectsError(
            err instanceof Error
              ? `Could not load projects from Supabase (${err.message}). Showing curated Maseno studio archive.`
              : 'Could not reach Supabase projects table. Showing curated Maseno studio archive.'
          );
          setApprovedProjects(SEED_PROJECTS);
          setPendingProjects(SEED_PENDING_PROJECTS);
        }
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    }

    loadProjects();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.role, currentUser?.id]);

  function persistLocalProjects(approved: StudioProject[], pending: StudioProject[]) {
    if (isSupabaseConfigured) return;
    try {
      localStorage.setItem(
        LOCAL_PROJECTS_STORAGE_KEY,
        JSON.stringify([...approved, ...pending])
      );
    } catch {
      // ignore storage errors
    }
  }

  function handleNavigate(view: PortalView) {
    setActiveView(view);
    window.history.replaceState(null, '', `#${view}`);
    const mainEl = document.getElementById('portal-workspace');
    if (mainEl) {
      mainEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleAuthenticated(profile: UserProfile) {
    setCurrentUser(profile);
    if (!isSupabaseConfigured) {
      try {
        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // ignore storage errors
      }
    }
  }

  async function handleSignOut() {
    if (supabase && isSupabaseConfigured) {
      await supabase.auth.signOut();
    } else {
      try {
        localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    setCurrentUser(null);
  }

  function handleProjectSubmitted(newProject: StudioProject) {
    const isApproved =
      newProject.approval_status === 'approved' || newProject.status === 'Approved';

    if (isApproved) {
      setApprovedProjects((prev) => {
        const nextApproved = [newProject, ...prev];
        persistLocalProjects(nextApproved, pendingProjects);
        return nextApproved;
      });
    } else {
      setPendingProjects((prev) => {
        const nextPending = [newProject, ...prev];
        persistLocalProjects(approvedProjects, nextPending);
        return nextPending;
      });
    }
  }

  async function handleApproveProject(projectId: string, markWinner: boolean) {
    const target = pendingProjects.find((p) => p.id === projectId);
    if (!target) return;

    if (supabase && isSupabaseConfigured) {
      const { error } = await supabase
        .from('projects')
        .update({
          status: 'Approved',
          approval_status: 'approved',
          exhibition_winner: markWinner,
        })
        .eq('id', projectId);

      if (error) {
        if (error.message.toLowerCase().includes('approval_status')) {
          const { error: legacyErr } = await supabase
            .from('projects')
            .update({ status: 'Approved', exhibition_winner: markWinner })
            .eq('id', projectId);
          if (legacyErr) {
            setProjectsError(`Approval failed: ${legacyErr.message}`);
            return;
          }
        } else {
          setProjectsError(`Approval failed: ${error.message}`);
          return;
        }
      }
    }

    const updatedProject: StudioProject = {
      ...target,
      status: 'Approved',
      approval_status: 'approved',
      exhibition_winner: markWinner,
    };

    const nextPending = pendingProjects.filter((p) => p.id !== projectId);
    const nextApproved = [updatedProject, ...approvedProjects];
    setPendingProjects(nextPending);
    setApprovedProjects(nextApproved);
    persistLocalProjects(nextApproved, nextPending);
  }

  async function handleRejectProject(projectId: string) {
    if (supabase && isSupabaseConfigured) {
      const { error } = await supabase
        .from('projects')
        .update({ status: 'Rejected', approval_status: 'rejected' })
        .eq('id', projectId);

      if (error) {
        if (error.message.toLowerCase().includes('approval_status')) {
          const { error: legacyErr } = await supabase
            .from('projects')
            .update({ status: 'Rejected' })
            .eq('id', projectId);
          if (legacyErr) {
            setProjectsError(`Could not update project status: ${legacyErr.message}`);
            return;
          }
        } else {
          setProjectsError(`Could not update project status: ${error.message}`);
          return;
        }
      }
    }

    const nextPending = pendingProjects.map((p) =>
      p.id === projectId
        ? { ...p, status: 'Rejected' as const, approval_status: 'rejected' as const }
        : p
    );
    setPendingProjects(nextPending);
    persistLocalProjects(approvedProjects, nextPending);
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
    <div id="top" className="min-h-screen flex flex-col bg-[#F4F5F2] text-[#202323]">
      <Header
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenAuth={() => setIsAuthOpen(true)}
        onSignOut={handleSignOut}
        currentUser={currentUser}
      />

      {/* Clean Institutional Hero */}
      <section className="border-b border-slate-200 bg-white drafting-grid">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="max-w-3xl space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/images_b9df20f1.jpg"
                alt="Maseno University Official Logo"
                className="w-10 h-10 shrink-0 rounded-full bg-white p-0.5 object-contain shadow-sm border border-[#398FC9]/25"
              />
              <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
                Maseno University · School of Planning &amp; Architecture
              </p>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-[#202323] sm:text-4xl lg:text-5xl leading-[1.12] text-balance">
              Designing resilient East African spaces and settlements.
            </h1>

            <p className="max-w-2xl text-base text-[#202323]/80 leading-relaxed">
              The official dual-role studio portal for the Planning and Architecture Student Association of Maseno University. Showcase studio work-in-progress, engage in faculty critiques, access spatial datasets, and issue your verified digital membership ID.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setIsMembershipOpen(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] focus-visible:ring-offset-2"
              >
                <IdCard className="h-4 w-4" aria-hidden="true" />
                <span>
                  {savedMember
                    ? `Digital ID · ${savedMember.pasamu_id}`
                    : 'Become a Member'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('updates')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#58A75B] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] focus-visible:ring-offset-2"
              >
                <span>Faculty Updates &amp; Crits</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Full-Width 3x2 Portal Index Grid Below Hero */}
          <div className="mt-8 grid grid-cols-1 gap-3 border-t border-slate-200 pt-6 sm:grid-cols-2 lg:grid-cols-3">
            {PORTAL_SECTIONS.map((sec) => {
              const isActive = activeView === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleNavigate(sec.id)}
                  className={`group flex flex-col justify-between rounded-lg border p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                    isActive
                      ? 'border-[#236A9F] bg-[#236A9F] text-white'
                      : 'border-slate-200 bg-white text-[#202323] hover:border-[#398FC9]/60 hover:bg-[#398FC9]/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        isActive ? 'text-[#D2D43B]' : 'text-[#398FC9]'
                      }`}
                    >
                      {sec.index}
                    </span>
                    <ArrowRight
                      className={`h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 ${
                        isActive ? 'text-white/85' : 'text-[#398FC9]'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-2">
                    <div
                      className={`font-display text-base font-bold ${
                        isActive ? 'text-white' : 'text-[#202323]'
                      }`}
                    >
                      {sec.title}
                    </div>
                    <p
                      className={`mt-0.5 text-xs ${
                        isActive ? 'text-white/85' : 'text-slate-600'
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

      {/* Main Active Workspace View on #F4F5F2 off-white canvas */}
      <main
        id="portal-workspace"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8 lg:py-12"
      >
        {!isSupabaseConfigured && (
          <div className="mb-8 flex flex-col gap-2 rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-xs text-[#202323] sm:flex-row sm:items-center sm:justify-between">
            <span>
              Preview archive active — configure <span className="font-mono font-semibold">VITE_SUPABASE_URL</span> and <span className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</span> to sync live Supabase Auth &amp; tables.
            </span>
            <button
              type="button"
              onClick={() => setIsSchemaOpen(true)}
              className="font-semibold text-[#236A9F] hover:text-[#398FC9] hover:underline whitespace-nowrap text-left sm:text-right"
            >
              View Supabase SQL Schema
            </button>
          </div>
        )}

        {activeView === 'studio' && (
          <StudioGalleryView
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthOpen(true)}
            projects={approvedProjects}
            pendingProjects={pendingProjects}
            loading={projectsLoading}
            errorMsg={projectsError}
            onProjectSubmitted={handleProjectSubmitted}
            onApproveProject={handleApproveProject}
            onRejectProject={handleRejectProject}
          />
        )}
        {activeView === 'updates' && (
          <LecturerUpdatesView
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthOpen(true)}
            pendingProjects={pendingProjects}
            onApproveProject={handleApproveProject}
            onRejectProject={handleRejectProject}
          />
        )}
        {activeView === 'vault' && (
          <ResourceVaultView
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}
        {activeView === 'events' && <EventsFeedView />}
        {activeView === 'leadership' && <LeadershipDirectoryView />}
        {activeView === 'opportunities' && (
          <OpportunitiesBoardView
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}
        {activeView === 'sports' && (
          <SpaFootballClubView
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}
      </main>

      {/* Clean Institutional Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-3.5">
            <PasamuEmblem
              className="w-11 h-11 rounded-full bg-white p-0.5 object-contain shadow-sm border border-slate-200"
              alt="PASAMU Official Emblem"
            />
            <div className="space-y-0.5">
              <p className="font-display text-base font-bold text-[#236A9F]">
                Planning and Architecture Students Association
              </p>
              <p className="text-xs text-slate-600">
                Email:{' '}
                <a
                  href="mailto:pasamu.msu@gmail.com"
                  className="font-medium text-[#236A9F] hover:text-[#398FC9] hover:underline"
                >
                  pasamu.msu@gmail.com
                </a>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-[#202323]">
            <button
              type="button"
              onClick={() => handleNavigate('studio')}
              className="hover:text-[#398FC9]"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('updates')}
              className="hover:text-[#398FC9]"
            >
              Updates
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('vault')}
              className="hover:text-[#398FC9]"
            >
              Vault
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('events')}
              className="hover:text-[#398FC9]"
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('leadership')}
              className="hover:text-[#398FC9]"
            >
              Leadership
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('opportunities')}
              className="hover:text-[#398FC9]"
            >
              Postgraduate &amp; Jobs
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('sports')}
              className="hover:text-[#398FC9]"
            >
              SPA Football Club
            </button>
            <button
              type="button"
              onClick={() => setIsMembershipOpen(true)}
              className="text-[#398FC9] hover:text-[#236A9F] hover:underline"
            >
              Membership
            </button>
          </div>
        </div>
      </footer>

      <PortalAuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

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
