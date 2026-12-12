import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import { SEED_LECTURER_UPDATES } from '../data/seedData';
import {
  safeLocalStorageSet,
  uploadPortalFile,
  type UploadedAttachment,
} from '../lib/fileUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  normalizeApprovalStatus,
  type ApprovalStatus,
  type LecturerUpdate,
  type StudioProject,
  type Track,
  type UpdateCategory,
  type UserProfile,
} from '../types/pasamu';
import {
  AttachmentPreviewModal,
  AttachmentStrip,
  FileAttachmentField,
  type PreviewableAttachment,
} from './FileAttachmentField';
import { StudioDiscussionThread } from './StudioDiscussionThread';

interface LecturerUpdatesViewProps {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  pendingProjects: StudioProject[];
  onApproveProject: (projectId: string, markWinner: boolean) => Promise<void>;
  onRejectProject: (projectId: string) => Promise<void>;
}

const UPDATES_STORAGE_KEY = 'pasamu_lecturer_updates_v1';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const isStaffReviewer =
    currentUser?.role === 'lecturer' || currentUser?.role === 'admin';

  const [activeSubTab, setActiveSubTab] = useState<'feed' | 'pending_updates' | 'project_review'>('feed');
  const [updates, setUpdates] = useState<LecturerUpdate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | UpdateCategory>('All');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({
    'upd-01': true,
  });

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [formAuthorName, setFormAuthorName] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<UpdateCategory>('Studio Critique Milestone');
  const [formCourseCode, setFormCourseCode] = useState('');
  const [formTrack, setFormTrack] = useState<Track>(
    currentUser?.track ?? 'Urban and Regional Planning'
  );
  const [formContent, setFormContent] = useState('');
  const [formAttachment, setFormAttachment] = useState<UploadedAttachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  useEffect(() => {
    if (!isStaffReviewer && activeSubTab !== 'feed') {
      setActiveSubTab('feed');
    }
  }, [isStaffReviewer, activeSubTab]);

  useEffect(() => {
    if (isComposerOpen && currentUser) {
      if (!formAuthorName) setFormAuthorName(currentUser.full_name);
      setFormTrack(currentUser.track);
    }
  }, [isComposerOpen, currentUser, formAuthorName]);

  useEffect(() => {
    let cancelled = false;

    async function loadUpdates() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          try {
            const raw = localStorage.getItem(UPDATES_STORAGE_KEY);
            const saved = raw
              ? (JSON.parse(raw) as LecturerUpdate[])
              : SEED_LECTURER_UPDATES;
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

  const approvedUpdates = useMemo(() => {
    return updates.filter(
      (u) => normalizeApprovalStatus(u.approval_status) === 'approved'
    );
  }, [updates]);

  const pendingUpdates = useMemo(() => {
    return updates.filter(
      (u) => normalizeApprovalStatus(u.approval_status) === 'pending'
    );
  }, [updates]);

  const myOwnPendingUpdates = useMemo(() => {
    if (!currentUser || isStaffReviewer) return [];
    return updates.filter(
      (u) =>
        u.author_id === currentUser.id &&
        normalizeApprovalStatus(u.approval_status) !== 'approved'
    );
  }, [updates, currentUser, isStaffReviewer]);

  const filteredUpdates = useMemo(() => {
    if (selectedCategory === 'All') return approvedUpdates;
    return approvedUpdates.filter((u) => u.category === selectedCategory);
  }, [approvedUpdates, selectedCategory]);

  const staffPendingProjects = useMemo(
    () =>
      pendingProjects.filter(
        (p) => normalizeApprovalStatus(p.approval_status, p.status) === 'pending'
      ),
    [pendingProjects]
  );

  async function handlePostUpdate(e: React.FormEvent) {
    e.preventDefault();
    setPostFeedback(null);
    setFileError(null);

    const submitterName =
      formAuthorName.trim() || currentUser?.full_name || 'Student Contributor';

    if (!formTitle.trim() || !formCourseCode.trim() || !formContent.trim()) {
      setFileError('Please complete the headline, course code, and brief content.');
      return;
    }

    setPosting(true);
    const approvalStatus: ApprovalStatus = isStaffReviewer ? 'approved' : 'pending';

    try {
      let uploadedFileUrl: string | null = null;
      let uploadedFileName: string | null = null;
      let uploadedFileType: string | null = null;
      let uploadedFileSize: string | null = null;

      if (formAttachment) {
        const uploaded = await uploadPortalFile(formAttachment, 'updates');
        uploadedFileUrl = uploaded.file_url;
        uploadedFileName = uploaded.file_name;
        uploadedFileType = uploaded.file_type;
        uploadedFileSize = uploaded.file_size;
      }

      const payload = {
        author_id: currentUser?.id ?? null,
        lecturer_name: submitterName,
        academic_title: isStaffReviewer
          ? currentUser?.academic_title ??
            'Faculty · School of Planning & Architecture'
          : currentUser?.year_of_study
            ? `Student Submission · ${currentUser.year_of_study}`
            : 'Student / Member Submission',
        title: formTitle.trim(),
        category: formCategory,
        course_code: formCourseCode.trim().toUpperCase(),
        track: formTrack,
        content: formContent.trim(),
        file_url: uploadedFileUrl,
        file_name: uploadedFileName,
        file_type: uploadedFileType,
        file_size: uploadedFileSize,
        approval_status: approvalStatus,
      };

      let savedUpdate: LecturerUpdate | null = null;

      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('lecturer_updates')
          .insert([payload])
          .select('*, profiles(full_name, role, academic_title, track)')
          .single();

        if (error) {
          const msg = error.message.toLowerCase();
          if (
            msg.includes('column') ||
            msg.includes('file_') ||
            msg.includes('approval_status')
          ) {
            const legacyPayload = {
              author_id: payload.author_id,
              lecturer_name: payload.lecturer_name,
              academic_title: payload.academic_title,
              title: payload.title,
              category: payload.category,
              course_code: payload.course_code,
              track: payload.track,
              content: payload.content,
            };
            const { data: fallbackData, error: fallbackErr } = await supabase
              .from('lecturer_updates')
              .insert([legacyPayload])
              .select('*, profiles(full_name, role, academic_title, track)')
              .single();
            if (fallbackErr) throw fallbackErr;
            if (fallbackData) {
              savedUpdate = {
                ...(fallbackData as unknown as LecturerUpdate),
                file_url: payload.file_url,
                file_name: payload.file_name,
                file_type: payload.file_type,
                file_size: payload.file_size,
                approval_status: approvalStatus,
              };
            }
          } else {
            throw error;
          }
        } else if (data) {
          savedUpdate = data as unknown as LecturerUpdate;
        }
      }

      const finalUpdate: LecturerUpdate = savedUpdate ?? {
        id: `upd-${Date.now()}`,
        ...payload,
        created_at: new Date().toISOString(),
      };

      setUpdates((prev) => {
        const next = [finalUpdate, ...prev];
        if (!isSupabaseConfigured) safeLocalStorageSet(UPDATES_STORAGE_KEY, next);
        return next;
      });

      setFormTitle('');
      setFormCourseCode('');
      setFormContent('');
      setFormAttachment(null);
      setIsComposerOpen(false);
      setPostFeedback(
        isStaffReviewer
          ? 'Studio / Research update published to the departmental feed.'
          : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
    } catch (err) {
      // Graceful local fallback if RLS prevents anon insert on Supabase
      const localUpdate: LecturerUpdate = {
        id: `upd-${Date.now()}`,
        author_id: currentUser?.id ?? null,
        lecturer_name: submitterName,
        academic_title: isStaffReviewer
          ? currentUser?.academic_title ?? 'Faculty'
          : 'Student Submission',
        title: formTitle.trim(),
        category: formCategory,
        course_code: formCourseCode.trim().toUpperCase(),
        track: formTrack,
        content: formContent.trim(),
        file_url: formAttachment?.previewUrl ?? null,
        file_name: formAttachment?.file_name ?? null,
        file_type: formAttachment?.file_type ?? null,
        file_size: formAttachment?.file_size ?? null,
        approval_status: approvalStatus,
        created_at: new Date().toISOString(),
      };
      setUpdates((prev) => {
        const next = [localUpdate, ...prev];
        safeLocalStorageSet(UPDATES_STORAGE_KEY, next);
        return next;
      });
      setFormTitle('');
      setFormCourseCode('');
      setFormContent('');
      setFormAttachment(null);
      setIsComposerOpen(false);
      setPostFeedback(
        isStaffReviewer
          ? `Published locally (${err instanceof Error ? err.message : 'preview mode'}).`
          : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
    } finally {
      setPosting(false);
    }
  }

  async function handleUpdateApproval(
    updateId: string,
    nextStatus: 'approved' | 'rejected'
  ) {
    setBusyId(updateId);
    try {
      if (supabase && isSupabaseConfigured && UUID_REGEX.test(updateId)) {
        const { error } = await supabase
          .from('lecturer_updates')
          .update({ approval_status: nextStatus })
          .eq('id', updateId);
        if (error) throw error;
      }

      setUpdates((prev) => {
        const next = prev.map((u) =>
          u.id === updateId ? { ...u, approval_status: nextStatus } : u
        );
        if (!isSupabaseConfigured) safeLocalStorageSet(UPDATES_STORAGE_KEY, next);
        return next;
      });

      setPostFeedback(
        nextStatus === 'approved'
          ? 'Update approved and published to the Faculty Updates feed.'
          : 'Submission rejected and removed from the pending queue.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not update status: ${err.message}`
          : 'Could not update approval status.'
      );
    } finally {
      setBusyId(null);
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

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setFileError(null);
              setIsComposerOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Post Update</span>
          </button>

          {!isStaffReviewer && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
            >
              {currentUser ? 'Lecturer / Admin Sign In' : 'Lecturer Sign In'}
            </button>
          )}
        </div>
      </div>

      {/* Admin / Lecturer Approval Tabs */}
      {isStaffReviewer && (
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
            Studio &amp; Research Feed ({approvedUpdates.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('pending_updates')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
              activeSubTab === 'pending_updates'
                ? 'bg-[#D2D43B] text-[#202323]'
                : pendingUpdates.length > 0
                  ? 'border border-[#D2D43B] bg-[#D2D43B]/20 text-[#202323] hover:bg-[#D2D43B]/35'
                  : 'bg-white border border-slate-200 text-[#202323] hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Pending Approvals ({pendingUpdates.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('project_review')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
              activeSubTab === 'project_review'
                ? 'bg-[#236A9F] text-white'
                : 'bg-white border border-slate-200 text-[#202323] hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Studio Project Queue ({staffPendingProjects.length})</span>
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
          className="flex items-center justify-between gap-3 rounded-lg border border-[#58A75B]/40 bg-[#58A75B]/12 px-4 py-3 text-sm text-[#202323]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#58A75B]" aria-hidden="true" />
            <span>{postFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setPostFeedback(null)}
            className="text-xs font-semibold text-slate-500 hover:text-[#202323]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Signed-in Submitter's Own Pending Updates */}
      {myOwnPendingUpdates.length > 0 && (
        <div className="rounded-xl border border-[#D2D43B] bg-[#D2D43B]/12 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#202323]">
            <Clock className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <span>Your Pending / Private Update Submissions ({myOwnPendingUpdates.length})</span>
          </div>
          <div className="space-y-2.5">
            {myOwnPendingUpdates.map((item) => {
              const status = normalizeApprovalStatus(item.approval_status);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#236A9F]">
                        {item.course_code}
                      </span>
                      <span
                        className={`rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase ${
                          status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-[#D2D43B] text-[#202323]'
                        }`}
                      >
                        {status === 'rejected' ? 'Rejected' : 'Pending Approval'}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold text-[#202323]">
                      {item.title}
                    </p>
                  </div>
                  {item.file_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAttachment({
                          title: item.title,
                          fileUrl: item.file_url!,
                          fileName: item.file_name || `${item.course_code} Attachment`,
                          fileType: item.file_type,
                          fileSize: item.file_size,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#236A9F]/30 bg-[#F4F5F2] px-3 py-1.5 text-xs font-semibold text-[#236A9F] hover:bg-[#236A9F] hover:text-white shrink-0"
                    >
                      <span>Preview / Download Attached File</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-view 1: Pending Approvals for Faculty Updates */}
      {isStaffReviewer && activeSubTab === 'pending_updates' ? (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#202323]">
              Faculty Updates — Pending Approvals ({pendingUpdates.length})
            </h3>
            <p className="text-xs text-slate-600">
              Review submitted notices and attached documents/photos before publishing them to the public feed.
            </p>
          </div>

          {pendingUpdates.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#58A75B]" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No pending updates awaiting approval
              </p>
              <p className="mt-1 text-sm text-slate-600">
                All submitted updates and attachments have been reviewed.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingUpdates.map((upd) => {
                const isBusy = busyId === upd.id;
                return (
                  <article
                    key={upd.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323] uppercase">
                            Pending Approval
                          </span>
                          <span className="font-mono font-semibold text-[#236A9F]">
                            {upd.course_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{upd.category}</span>
                          {upd.track && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{upd.track}</span>
                            </>
                          )}
                        </div>

                        <h4 className="font-display text-xl font-bold text-[#202323]">
                          {upd.title}
                        </h4>

                        <p className="text-xs font-medium text-[#202323]/80">
                          Submitted by {upd.lecturer_name}
                          {upd.academic_title ? ` · ${upd.academic_title}` : ''}
                        </p>

                        <p className="max-w-3xl text-sm text-[#202323]/80 leading-relaxed">
                          {upd.content}
                        </p>

                        {upd.file_url && (
                          <AttachmentStrip
                            title={upd.title}
                            fileUrl={upd.file_url}
                            fileName={upd.file_name || `${upd.course_code} Attachment`}
                            fileType={upd.file_type}
                            fileSize={upd.file_size}
                            onPreview={setPreviewAttachment}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateApproval(upd.id, 'approved')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateApproval(upd.id, 'rejected')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#202323] hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-60 whitespace-nowrap"
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : isStaffReviewer && activeSubTab === 'project_review' ? (
        /* Sub-view 2: Studio Project Queue */
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#202323]">
              Pending Student Studio Submissions
            </h3>
            <p className="text-xs text-slate-600">
              Approve Work-in-Progress or Final Showcase boards to publish them directly into the Studio &amp; Portfolio Gallery.
            </p>
          </div>

          {staffPendingProjects.length === 0 ? (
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
              {staffPendingProjects.map((project) => {
                const isBusy = busyId === project.id;
                const attachmentUrl = project.file_url || project.image_url;
                return (
                  <article
                    key={project.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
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

                        {attachmentUrl && (
                          <AttachmentStrip
                            title={project.title}
                            fileUrl={attachmentUrl}
                            fileName={project.file_name || `${project.course_code} Submission`}
                            fileType={project.file_type}
                            fileSize={project.file_size}
                            onPreview={setPreviewAttachment}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(project.id);
                            await onApproveProject(project.id, false);
                            setBusyId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(project.id);
                            await onApproveProject(project.id, true);
                            setBusyId(null);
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
                            setBusyId(project.id);
                            await onRejectProject(project.id);
                            setBusyId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#202323] hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-60 whitespace-nowrap"
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Reject</span>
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
        /* Sub-view 3: Published Faculty Updates Feed */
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

                      {update.file_url && (
                        <AttachmentStrip
                          title={update.title}
                          fileUrl={update.file_url}
                          fileName={
                            update.file_name || `${update.course_code} Attachment`
                          }
                          fileType={update.file_type}
                          fileSize={update.file_size}
                          onPreview={setPreviewAttachment}
                        />
                      )}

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
                            {isOpen
                              ? 'Hide Studio Discussion'
                              : 'Studio Critique & Discussion'}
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

      {/* Post Update Modal */}
      {isComposerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-update-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          onClick={() => setIsComposerOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="post-update-modal-title"
                  className="font-display text-lg font-bold text-[#202323]"
                >
                  Post Studio / Research Update
                </h3>
                <p className="text-xs text-slate-600">
                  {isStaffReviewer
                    ? `Publishing directly as ${currentUser?.full_name}`
                    : 'Student submissions with documents or photos go to Admin/Lecturer review first.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                aria-label="Close update modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePostUpdate} className="space-y-4 p-6">
              {fileError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  {fileError}
                </div>
              )}

              {!isStaffReviewer && (
                <div>
                  <label
                    htmlFor="upd-author-name"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Your Name
                  </label>
                  <input
                    id="upd-author-name"
                    type="text"
                    required
                    value={formAuthorName}
                    onChange={(e) => setFormAuthorName(e.target.value)}
                    placeholder="e.g. Faith Chebet Korir"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>
              )}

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
                    onChange={(e) =>
                      setFormCategory(e.target.value as UpdateCategory)
                    }
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    <option value="Studio Critique Milestone">
                      Studio Critique Milestone
                    </option>
                    <option value="Departmental Research">
                      Departmental Research
                    </option>
                    <option value="Field Studio Announcement">
                      Field Studio Announcement
                    </option>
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

              <FileAttachmentField
                id="upd-file-upload"
                label="Attach Rubric, Notice Document, or Field Photo (Optional)"
                attachment={formAttachment}
                onChange={setFormAttachment}
                onError={setFileError}
              />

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

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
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
                  {posting
                    ? 'Submitting...'
                    : isStaffReviewer
                      ? 'Publish Update'
                      : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </section>
  );
}
