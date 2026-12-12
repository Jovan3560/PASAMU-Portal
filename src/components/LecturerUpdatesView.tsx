import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Plus,
  XCircle,
} from 'lucide-react';
import { SEED_LECTURER_UPDATES } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  type LecturerUpdate,
  type StudioProject,
  type Track,
  type UpdateCategory,
  type UserProfile,
} from '../types/pasamu';
import { StudioDiscussionThread } from './StudioDiscussionThread';

interface LecturerUpdatesViewProps {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  pendingProjects: StudioProject[];
  onApproveProject: (projectId: string, markWinner: boolean) => Promise<void>;
  onRejectProject: (projectId: string) => Promise<void>;
}

const UPDATES_STORAGE_KEY = 'pasamu_lecturer_updates_v1';

const UPDATE_CATEGORIES: ('All' | UpdateCategory)[] = [
  'All',
  'Studio Critique Milestone',
  'Departmental Research',
  'Field Studio Announcement',
];

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LecturerUpdatesView({
  currentUser,
  onOpenAuth,
  pendingProjects,
  onApproveProject,
  onRejectProject,
}: LecturerUpdatesViewProps) {
  const isLecturer = currentUser?.role === 'lecturer';

  const [activeSubTab, setActiveSubTab] = useState<'feed' | 'review'>('feed');
  const [updates, setUpdates] = useState<LecturerUpdate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | UpdateCategory>('All');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({
    'upd-01': true,
  });

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<UpdateCategory>('Studio Critique Milestone');
  const [formCourseCode, setFormCourseCode] = useState('');
  const [formTrack, setFormTrack] = useState<Track>(
    currentUser?.track ?? 'Urban and Regional Planning'
  );
  const [formContent, setFormContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState<string | null>(null);

  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLecturer && activeSubTab === 'review') {
      setActiveSubTab('feed');
    }
  }, [isLecturer, activeSubTab]);

  useEffect(() => {
    let cancelled = false;

    async function loadUpdates() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          try {
            const raw = localStorage.getItem(UPDATES_STORAGE_KEY);
            const saved = raw ? (JSON.parse(raw) as LecturerUpdate[]) : SEED_LECTURER_UPDATES;
            setUpdates(saved);
          } catch {
            setUpdates(SEED_LECTURER_UPDATES);
          }
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('lecturer_updates')
          .select('*, profiles(full_name, role, academic_title, track)')
          .order('created_at', { ascending: false });

        if (error) throw error;

        if (!cancelled) {
          setUpdates((data as unknown as LecturerUpdate[]) ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load lecturer_updates (${err.message}). Showing departmental studio brief archive.`
              : 'Could not reach lecturer_updates table. Showing departmental studio brief archive.'
          );
          setUpdates(SEED_LECTURER_UPDATES);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadUpdates();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredUpdates = useMemo(() => {
    if (selectedCategory === 'All') return updates;
    return updates.filter((u) => u.category === selectedCategory);
  }, [updates, selectedCategory]);

  async function handlePostUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'lecturer') return;

    if (!formTitle.trim() || !formCourseCode.trim() || !formContent.trim()) return;

    setPosting(true);
    setPostFeedback(null);

    const payload = {
      author_id: currentUser.id,
      lecturer_name: currentUser.full_name,
      academic_title: currentUser.academic_title ?? 'Faculty · School of Planning & Architecture',
      title: formTitle.trim(),
      category: formCategory,
      course_code: formCourseCode.trim().toUpperCase(),
      track: formTrack,
      content: formContent.trim(),
    };

    try {
      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('lecturer_updates')
          .insert([payload])
          .select('*, profiles(full_name, role, academic_title, track)')
          .single();

        if (error) throw error;
        if (data) {
          setUpdates((prev) => [data as unknown as LecturerUpdate, ...prev]);
        }
      } else {
        const localUpdate: LecturerUpdate = {
          id: `upd-${Date.now()}`,
          ...payload,
          created_at: new Date().toISOString(),
        };
        setUpdates((prev) => {
          const next = [localUpdate, ...prev];
          try {
            localStorage.setItem(UPDATES_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }

      setFormTitle('');
      setFormCourseCode('');
      setFormContent('');
      setIsComposerOpen(false);
      setPostFeedback('Studio / Research update published to the departmental feed.');
    } catch (err) {
      setPostFeedback(
        err instanceof Error
          ? `Could not publish update: ${err.message}`
          : 'Unable to publish update.'
      );
    } finally {
      setPosting(false);
    }
  }

  function toggleThread(updateId: string) {
    setExpandedThreads((prev) => ({ ...prev, [updateId]: !prev[updateId] }));
  }

  return (
    <section aria-labelledby="lecturer-updates-heading" className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            02. Faculty Research &amp; Studio Notices
          </p>
          <h2
            id="lecturer-updates-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Lecturer Studio &amp; Research Updates
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Ongoing departmental research, studio critique milestones, field studio announcements, and faculty-moderated discussion threads.
          </p>
        </div>

        {isLecturer ? (
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('feed');
              setIsComposerOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>+ Post Studio / Research Update</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            {currentUser ? 'Lecturer tools require @maseno.ac.ke staff sign-in' : 'Lecturer Sign In'}
          </button>
        )}
      </div>

      {/* Lecturer Tab Switcher: Feed vs Review Queue */}
      {isLecturer && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
          <button
            type="button"
            onClick={() => setActiveSubTab('feed')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
              activeSubTab === 'feed'
                ? 'bg-[#398FC9] text-white'
                : 'bg-white border border-slate-200 text-[#202323] hover:bg-slate-50'
            }`}
          >
            Studio &amp; Research Feed ({updates.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('review')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
              activeSubTab === 'review'
                ? 'bg-[#236A9F] text-white'
                : 'bg-white border border-slate-200 text-[#202323] hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Lecturer Review Queue ({pendingProjects.length} Pending)</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-sm text-[#202323]"
        >
          {errorMsg}
        </div>
      )}

      {postFeedback && (
        <div
          role="status"
          className="rounded-lg border border-[#58A75B]/40 bg-[#58A75B]/12 px-4 py-3 text-sm text-[#202323]"
        >
          {postFeedback}
        </div>
      )}

      {/* Lecturer Composer Form */}
      {isLecturer && isComposerOpen && activeSubTab === 'feed' && (
        <form
          onSubmit={handlePostUpdate}
          className="rounded-xl border border-[#398FC9]/40 bg-white p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#202323]">
                Compose Studio / Research Update
              </h3>
              <p className="text-xs text-slate-600">
                Publishing as {currentUser.full_name} · {currentUser.academic_title ?? 'Faculty'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="text-xs font-semibold text-[#398FC9] hover:underline"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="upd-title"
                className="block text-xs font-semibold text-[#202323]"
              >
                Headline
              </label>
              <input
                id="upd-title"
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. ARC 304 Interim Crit Schedule & Pin-up Boards"
                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              />
            </div>

            <div>
              <label
                htmlFor="upd-course"
                className="block text-xs font-semibold text-[#202323]"
              >
                Course Code
              </label>
              <input
                id="upd-course"
                type="text"
                required
                value={formCourseCode}
                onChange={(e) => setFormCourseCode(e.target.value)}
                placeholder="e.g. ARC 401"
                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="upd-category"
                className="block text-xs font-semibold text-[#202323]"
              >
                Update Category
              </label>
              <select
                id="upd-category"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as UpdateCategory)}
                className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              >
                <option value="Studio Critique Milestone">Studio Critique Milestone</option>
                <option value="Departmental Research">Departmental Research</option>
                <option value="Field Studio Announcement">Field Studio Announcement</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="upd-track"
                className="block text-xs font-semibold text-[#202323]"
              >
                Department Track
              </label>
              <select
                id="upd-track"
                value={formTrack}
                onChange={(e) => setFormTrack(e.target.value as Track)}
                className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              >
                {ACADEMIC_TRACKS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="upd-content"
              className="block text-xs font-semibold text-[#202323]"
            >
              Announcement / Research Brief
            </label>
            <textarea
              id="upd-content"
              rows={3}
              required
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              placeholder="Share deliverables, critique criteria, fieldwork instructions, or research assistant calls..."
              className="mt-1 w-full rounded-md border border-slate-300 p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#202323] hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={posting}
              className="rounded-md bg-[#236A9F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1b527c] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
            >
              {posting ? 'Publishing...' : 'Publish Update'}
            </button>
          </div>
        </form>
      )}

      {/* Sub-view 1: Lecturer Review Queue */}
      {isLecturer && activeSubTab === 'review' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#202323]">
                Pending Student Submissions
              </h3>
              <p className="text-xs text-slate-600">
                Approve Work-in-Progress or Final Showcase boards to publish them directly into the Studio &amp; Portfolio Gallery.
              </p>
            </div>
          </div>

          {pendingProjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#58A75B]" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                Review queue is clear
              </p>
              <p className="mt-1 text-sm text-slate-600">
                All submitted student studio projects have been reviewed.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingProjects.map((project) => {
                const isBusy = busyProjectId === project.id;
                return (
                  <article
                    key={project.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="font-mono font-semibold text-[#236A9F] tabular-nums">
                            {project.course_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{project.track}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.year_of_study}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#58A75B]">
                            {project.stage ?? 'Work-in-Progress'}
                          </span>
                        </div>

                        <h4 className="font-display text-xl font-bold text-[#202323]">
                          {project.title}
                        </h4>

                        <p className="text-xs font-medium text-[#202323]/80">
                          Submitted by {project.student_name}
                          {project.admission_number ? ` · ${project.admission_number}` : ''}
                        </p>

                        <p className="max-w-3xl text-sm text-[#202323]/80 leading-relaxed">
                          {project.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyProjectId(project.id);
                            await onApproveProject(project.id, false);
                            setBusyProjectId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approve to Gallery</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyProjectId(project.id);
                            await onApproveProject(project.id, true);
                            setBusyProjectId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#D2D43B] px-4 py-2 text-xs font-bold text-[#202323] hover:bg-[#c1c32f] disabled:opacity-60 whitespace-nowrap"
                        >
                          <Award className="h-4 w-4" aria-hidden="true" />
                          <span>Approve as Winner</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyProjectId(project.id);
                            await onRejectProject(project.id);
                            setBusyProjectId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#202323] hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-60 whitespace-nowrap"
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Return</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Sub-view 2: Lecturer Studio & Research Updates Feed */
        <>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter updates by category"
          >
            {UPDATE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                    active
                      ? 'bg-[#398FC9] text-white'
                      : 'bg-white border border-slate-200 text-[#202323] hover:border-[#398FC9]/50'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : filteredUpdates.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="font-display text-lg font-semibold text-[#202323]">
                No lecturer updates in this category
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Select another update filter or check back for upcoming studio notices.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredUpdates.map((update) => {
                const lecturerName =
                  update.profiles?.full_name ?? update.lecturer_name;
                const lecturerTitle =
                  update.profiles?.academic_title ?? update.academic_title;
                const isOpen = Boolean(expandedThreads[update.id]);

                return (
                  <article
                    key={update.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#236A9F] tabular-nums">
                            {update.course_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323]">
                            {update.category}
                          </span>
                          {update.track && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{update.track}</span>
                            </>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatTimestamp(update.created_at)}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-bold text-[#202323] leading-snug">
                        {update.title}
                      </h3>

                      <p className="text-sm text-[#202323]/85 leading-relaxed">
                        {update.content}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                        <div className="text-xs">
                          <span className="font-semibold text-[#202323]">
                            {lecturerName}
                          </span>
                          {lecturerTitle && (
                            <span className="text-slate-600"> · {lecturerTitle}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleThread(update.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#398FC9]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#398FC9] hover:bg-[#398FC9]/10 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                        >
                          <span>
                            {isOpen ? 'Hide Studio Discussion' : 'Studio Critique & Discussion'}
                          </span>
                          {isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-200 bg-[#F4F5F2] p-6">
                        <StudioDiscussionThread
                          targetType="update"
                          targetId={update.id}
                          currentUser={currentUser}
                          onOpenAuth={onOpenAuth}
                          title="Faculty & Student Discussion Thread"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
