import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MessageSquare,
  Plus,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  isImageAttachment,
  uploadPortalFile,
  type UploadedAttachment,
} from '../lib/fileUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  normalizeApprovalStatus,
  normalizeTrack,
  type ApprovalStatus,
  type ProjectStage,
  type StudioProject,
  type Track,
  type UserProfile,
  type YearOfStudy,
} from '../types/pasamu';
import { ProjectPlate } from './ArchitecturalPlate';
import {
  AttachmentPreviewModal,
  AttachmentStrip,
  FileAttachmentField,
  type PreviewableAttachment,
} from './FileAttachmentField';
import { StudioDiscussionThread } from './StudioDiscussionThread';

interface StudioGalleryViewProps {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  projects: StudioProject[];
  pendingProjects: StudioProject[];
  loading: boolean;
  errorMsg: string | null;
  onProjectSubmitted: (newProject: StudioProject) => void;
  onApproveProject: (projectId: string, markWinner: boolean) => Promise<void>;
  onRejectProject: (projectId: string) => Promise<void>;
}

const YEARS: ('All' | YearOfStudy)[] = [
  'All',
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
];

const TRACKS: ('All' | Track)[] = ['All', ...ACADEMIC_TRACKS];

const STAGE_FILTERS: { id: 'All' | 'wip' | 'Final Showcase'; label: string }[] = [
  { id: 'All', label: 'All Stages' },
  { id: 'wip', label: 'Ongoing Work-in-Progress' },
  { id: 'Final Showcase', label: 'Final Showcase' },
];

const WIP_STAGES: ProjectStage[] = ['Concept', 'Work-in-Progress', 'Jury Ready'];

function normalizeTags(tags: string[] | string | null | undefined): string[] {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean);
  return String(tags)
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function StudioGalleryView({
  currentUser,
  onOpenAuth,
  projects,
  pendingProjects,
  loading,
  errorMsg,
  onProjectSubmitted,
  onApproveProject,
  onRejectProject,
}: StudioGalleryViewProps) {
  const isStaffReviewer =
    currentUser?.role === 'admin' || currentUser?.role === 'lecturer';

  const [selectedYear, setSelectedYear] = useState<'All' | YearOfStudy>('All');
  const [selectedTrack, setSelectedTrack] = useState<'All' | Track>('All');
  const [selectedStageFilter, setSelectedStageFilter] = useState<
    'All' | 'wip' | 'Final Showcase'
  >('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'published' | 'pending'>('published');

  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState<boolean>(false);

  const [formTitle, setFormTitle] = useState('');
  const [formStudent, setFormStudent] = useState('');
  const [formTrack, setFormTrack] = useState<Track>('Urban and Regional Planning');
  const [formYear, setFormYear] = useState<YearOfStudy>('4th Year');
  const [formCourseCode, setFormCourseCode] = useState('');
  const [formShowcaseType, setFormShowcaseType] = useState<'wip' | 'final'>('wip');
  const [formWipStage, setFormWipStage] = useState<ProjectStage>('Work-in-Progress');
  const [formTags, setFormTags] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formAttachment, setFormAttachment] = useState<UploadedAttachment | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isStaffReviewer && viewMode === 'pending') {
      setViewMode('published');
    }
  }, [isStaffReviewer, viewMode]);

  useEffect(() => {
    if (isSubmitOpen && currentUser) {
      if (!formStudent) setFormStudent(currentUser.full_name);
      setFormTrack(currentUser.track);
      if (currentUser.year_of_study) setFormYear(currentUser.year_of_study);
    }
  }, [isSubmitOpen, currentUser, formStudent]);

  const staffPendingProjects = useMemo(
    () =>
      pendingProjects.filter(
        (p) => normalizeApprovalStatus(p.approval_status, p.status) === 'pending'
      ),
    [pendingProjects]
  );

  const myOwnPendingProjects = useMemo(() => {
    if (!currentUser || isStaffReviewer) return [];
    return pendingProjects.filter(
      (p) =>
        p.author_id === currentUser.id &&
        normalizeApprovalStatus(p.approval_status, p.status) !== 'approved'
    );
  }, [pendingProjects, currentUser, isStaffReviewer]);

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...projects]
      .filter((p) => {
        const approval = normalizeApprovalStatus(p.approval_status, p.status);
        if (approval !== 'approved') return false;

        if (selectedYear !== 'All' && p.year_of_study !== selectedYear) {
          return false;
        }
        if (selectedTrack !== 'All' && normalizeTrack(p.track) !== selectedTrack) {
          return false;
        }
        const projectStage = p.stage ?? 'Final Showcase';
        if (
          selectedStageFilter === 'Final Showcase' &&
          projectStage !== 'Final Showcase'
        ) {
          return false;
        }
        if (selectedStageFilter === 'wip' && projectStage === 'Final Showcase') {
          return false;
        }
        if (query) {
          const tagsStr = normalizeTags(p.tags).join(' ').toLowerCase();
          const courseMatch = (p.course_code ?? '').toLowerCase().includes(query);
          const tagMatch = tagsStr.includes(query);
          const titleMatch = (p.title ?? '').toLowerCase().includes(query);
          const studentMatch = (p.student_name ?? '').toLowerCase().includes(query);
          if (!courseMatch && !tagMatch && !titleMatch && !studentMatch) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => Number(b.exhibition_winner) - Number(a.exhibition_winner));
  }, [projects, selectedYear, selectedTrack, selectedStageFilter, searchQuery]);

  async function handleProjectSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitFeedback(null);

    if (
      !formTitle.trim() ||
      !formStudent.trim() ||
      !formCourseCode.trim() ||
      !formDescription.trim()
    ) {
      setSubmitFeedback({
        type: 'error',
        message:
          'Please complete the project title, student name, course code, and architectural brief.',
      });
      return;
    }

    setSubmitting(true);
    const parsedTags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const chosenStage: ProjectStage =
      formShowcaseType === 'final' ? 'Final Showcase' : formWipStage;

    const approvalStatus: ApprovalStatus = isStaffReviewer ? 'approved' : 'pending';
    const legacyStatus = isStaffReviewer ? ('Approved' as const) : ('Pending' as const);

    try {
      let uploadedFileUrl: string | null = null;
      let uploadedFileName: string | null = null;
      let uploadedFileType: string | null = null;
      let uploadedFileSize: string | null = null;

      if (formAttachment) {
        const uploaded = await uploadPortalFile(formAttachment, 'studio');
        uploadedFileUrl = uploaded.file_url;
        uploadedFileName = uploaded.file_name;
        uploadedFileType = uploaded.file_type;
        uploadedFileSize = uploaded.file_size;
      }

      const isUploadedImg = isImageAttachment(
        uploadedFileType,
        uploadedFileName,
        uploadedFileUrl
      );
      const resolvedImageUrl =
        formImageUrl.trim() || (isUploadedImg ? uploadedFileUrl : null);

      const payload = {
        title: formTitle.trim(),
        student_name: formStudent.trim(),
        admission_number: currentUser?.admission_number ?? null,
        author_id: currentUser?.id ?? null,
        track: formTrack,
        year_of_study: formYear,
        course_code: formCourseCode.trim().toUpperCase(),
        stage: chosenStage,
        tags: parsedTags,
        description: formDescription.trim(),
        image_url: resolvedImageUrl,
        file_url: uploadedFileUrl ?? (formImageUrl.trim() || null),
        file_name: uploadedFileName,
        file_type: uploadedFileType,
        file_size: uploadedFileSize,
        exhibition_winner: false,
        status: legacyStatus,
        approval_status: approvalStatus,
      };

      let createdProject: StudioProject = {
        id: `proj-${approvalStatus}-${Date.now()}`,
        ...payload,
        created_at: new Date().toISOString(),
      };

      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('projects')
          .insert([payload])
          .select()
          .single();

        if (error) {
          const msg = error.message.toLowerCase();
          if (
            msg.includes('column') ||
            msg.includes('file_') ||
            msg.includes('approval_status')
          ) {
            const legacyPayload = {
              title: payload.title,
              student_name: payload.student_name,
              admission_number: payload.admission_number,
              author_id: payload.author_id,
              track: payload.track,
              year_of_study: payload.year_of_study,
              course_code: payload.course_code,
              stage: payload.stage,
              tags: payload.tags,
              description: payload.description,
              image_url: payload.image_url,
              exhibition_winner: payload.exhibition_winner,
              status: payload.status,
            };
            const { data: fallbackData, error: fallbackError } = await supabase
              .from('projects')
              .insert([legacyPayload])
              .select()
              .single();
            if (fallbackError) throw fallbackError;
            if (fallbackData) {
              createdProject = {
                ...(fallbackData as StudioProject),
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
          createdProject = data as StudioProject;
        }
      }

      onProjectSubmitted(createdProject);

      const confirmationText = isStaffReviewer
        ? `${chosenStage} board published directly to the Studio Gallery.`
        : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.';

      setBannerFeedback(confirmationText);
      setSubmitFeedback({
        type: 'success',
        message: confirmationText,
      });
      setFormTitle('');
      setFormCourseCode('');
      setFormTags('');
      setFormDescription('');
      setFormImageUrl('');
      setFormAttachment(null);
      setFileError(null);
    } catch (err) {
      setSubmitFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? `Submission failed: ${err.message}`
            : 'Unable to submit project to Supabase.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function renderAttachmentOnProject(project: StudioProject, compact = false) {
    const fileUrl = project.file_url || project.image_url;
    if (!fileUrl) return null;
    // If the project only has a standard seed image and no separate file_name/upload, keep card clean unless file_name or document exists
    const hasUploadedDocOrFile =
      Boolean(project.file_name) ||
      (Boolean(project.file_url) &&
        !isImageAttachment(project.file_type, project.file_name, project.file_url));

    if (!hasUploadedDocOrFile && viewMode !== 'pending') return null;

    return (
      <AttachmentStrip
        title={project.title}
        fileUrl={fileUrl}
        fileName={project.file_name || `${project.course_code} Project File`}
        fileType={project.file_type}
        fileSize={project.file_size}
        onPreview={setPreviewAttachment}
        compact={compact}
      />
    );
  }

  return (
    <section aria-labelledby="studio-gallery-heading" className="space-y-8">
      {/* Section Header + Submit Project Primary CTA */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            01. Curated Exhibition &amp; Studio Crits
          </p>
          <h2
            id="studio-gallery-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Studio &amp; Portfolio Gallery
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Approved studio jury boards, ongoing work-in-progress pin-ups, and spatial masterplans from Maseno cohorts. Click any plate to join the live Studio Critique &amp; Discussion thread.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubmitFeedback(null);
            setFileError(null);
            setIsSubmitOpen(true);
          }}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Submit Project</span>
        </button>
      </div>

      {/* Admin / Lecturer Pending Approvals Pill & Banner */}
      {isStaffReviewer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#236A9F]/25 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('published')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'published'
                  ? 'bg-[#236A9F] text-white'
                  : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
              }`}
            >
              Published Gallery ({filteredProjects.length})
            </button>

            <button
              type="button"
              onClick={() => setViewMode('pending')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'pending'
                  ? 'bg-[#D2D43B] text-[#202323]'
                  : staffPendingProjects.length > 0
                    ? 'border border-[#D2D43B] bg-[#D2D43B]/20 text-[#202323] hover:bg-[#D2D43B]/35'
                    : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pending Approvals ({staffPendingProjects.length})</span>
            </button>
          </div>

          <p className="text-xs text-slate-600">
            Review student studio uploads and attached documents before public release.
          </p>
        </div>
      )}

      {bannerFeedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#58A75B]/45 bg-[#58A75B]/12 px-4 py-3 text-sm text-[#202323]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#58A75B]" aria-hidden="true" />
            <span>{bannerFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerFeedback(null)}
            aria-label="Dismiss notification"
            className="text-xs font-semibold text-slate-500 hover:text-[#202323]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Signed-in Submitter's Own Pending Submissions */}
      {myOwnPendingProjects.length > 0 && (
        <div className="rounded-xl border border-[#D2D43B] bg-[#D2D43B]/12 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#202323]">
            <Clock className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <span>Your Pending / Private Submissions ({myOwnPendingProjects.length})</span>
          </div>
          <div className="space-y-2.5">
            {myOwnPendingProjects.map((item) => {
              const status = normalizeApprovalStatus(item.approval_status, item.status);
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
                  {(item.file_url || item.image_url) && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAttachment({
                          title: item.title,
                          fileUrl: (item.file_url || item.image_url)!,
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

      {errorMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-sm text-[#202323]"
        >
          {errorMsg}
        </div>
      )}

      {/* Pending Approvals Queue View for Admin & Lecturer */}
      {isStaffReviewer && viewMode === 'pending' ? (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#202323]">
              Studio Gallery — Pending Approvals ({staffPendingProjects.length})
            </h3>
            <p className="text-xs text-slate-600">
              Inspect attached project boards or documents and approve entries to publish them to the public gallery.
            </p>
          </div>

          {staffPendingProjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#58A75B]" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No pending studio submissions
              </p>
              <p className="mt-1 text-sm text-slate-600">
                All student project submissions have been reviewed.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {staffPendingProjects.map((project) => {
                const isBusy = busyApprovalId === project.id;
                const attachmentUrl = project.file_url || project.image_url;

                return (
                  <article
                    key={project.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323] uppercase">
                            Pending Approval
                          </span>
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
                            fileName={
                              project.file_name || `${project.course_code} Submission`
                            }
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
                            setBusyApprovalId(project.id);
                            await onApproveProject(project.id, false);
                            setBusyApprovalId(null);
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
                            setBusyApprovalId(project.id);
                            await onApproveProject(project.id, true);
                            setBusyApprovalId(null);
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
                            setBusyApprovalId(project.id);
                            await onRejectProject(project.id);
                            setBusyApprovalId(null);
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
        <>
          {/* Filter Toolbar: White surface with subtle sky-blue/slate border */}
          <div className="rounded-xl border border-[#398FC9]/25 bg-white p-4 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F5F2] p-1">
                  {TRACKS.map((track) => {
                    const active = selectedTrack === track;
                    return (
                      <button
                        key={track}
                        type="button"
                        onClick={() => setSelectedTrack(track)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                          active
                            ? 'bg-[#398FC9] text-white shadow-xs'
                            : 'text-[#202323] hover:bg-white'
                        }`}
                      >
                        {track === 'All' ? 'All Tracks' : track}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F5F2] p-1">
                  {STAGE_FILTERS.map((sf) => {
                    const active = selectedStageFilter === sf.id;
                    return (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setSelectedStageFilter(sf.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                          active
                            ? 'bg-[#236A9F] text-white shadow-xs'
                            : 'text-[#202323] hover:bg-white'
                        }`}
                      >
                        {sf.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative w-full lg:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search course code or tag..."
                  aria-label="Search projects by course code or tag"
                  className="h-10 w-full rounded-md border border-slate-200 bg-[#F4F5F2] pl-9 pr-3 text-sm text-[#202323] placeholder:text-slate-400 focus:border-[#398FC9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter by year of study"
              >
                {YEARS.map((year) => {
                  const active = selectedYear === year;
                  return (
                    <button
                      key={year}
                      type="button"
                      onClick={() => setSelectedYear(year)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                        active
                          ? 'bg-[#398FC9] text-white'
                          : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
                      }`}
                    >
                      {year === 'All' ? 'All Years' : year}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {filteredProjects.length}{' '}
                {filteredProjects.length === 1 ? 'project' : 'projects'} shown
              </span>
            </div>
          </div>

          {/* Loading / Empty / Grid States */}
          {loading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white animate-pulse"
                >
                  <div className="aspect-[4/3] bg-slate-100" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-1/3 bg-slate-100 rounded" />
                    <div className="h-5 w-4/5 bg-slate-100 rounded" />
                    <div className="h-4 w-full bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <p className="font-display text-lg font-semibold text-[#202323]">
                No approved studio projects match your filters
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Try clearing the search term or switching back to all years, tracks, and stages.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedYear('All');
                  setSelectedTrack('All');
                  setSelectedStageFilter('All');
                  setSearchQuery('');
                }}
                className="mt-4 inline-flex items-center rounded-md border border-[#398FC9] bg-white px-4 py-2 text-xs font-semibold text-[#398FC9] hover:bg-[#398FC9]/10"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => {
                const tags = normalizeTags(project.tags);
                const stageLabel = project.stage ?? 'Final Showcase';
                const hasDocAttachment =
                  Boolean(project.file_url) &&
                  !isImageAttachment(
                    project.file_type,
                    project.file_name,
                    project.file_url
                  );

                return (
                  <article
                    key={project.id}
                    className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow duration-200 hover:shadow-md ${
                      project.exhibition_winner
                        ? 'border-[#D2D43B]'
                        : 'border-slate-200 hover:border-[#398FC9]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProject(project)}
                      className="relative block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#398FC9]"
                    >
                      <ProjectPlate
                        src={project.image_url}
                        alt={`${project.title} — ${project.track} studio project by ${project.student_name}`}
                        courseCode={project.course_code}
                        track={project.track}
                        className="aspect-[4/3] w-full"
                      />

                      {project.exhibition_winner && (
                        <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-sm bg-[#D2D43B] px-2.5 py-1 text-xs font-bold text-[#202323] shadow-sm">
                          <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="whitespace-nowrap">Exhibition Winner</span>
                        </div>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                          <span className="font-mono font-semibold text-[#236A9F] tabular-nums">
                            {project.course_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{project.track}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{project.year_of_study}</span>
                        </div>

                        <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-[#202323]">
                          <button
                            type="button"
                            onClick={() => setActiveProject(project)}
                            className="text-left hover:text-[#398FC9] transition-colors focus-visible:outline-none focus-visible:underline"
                          >
                            {project.title}
                          </button>
                        </h3>

                        <p className="mt-2 line-clamp-2 text-sm text-[#202323]/80 leading-relaxed">
                          {project.description}
                        </p>

                        {hasDocAttachment && (
                          <div className="mt-3">
                            {renderAttachmentOnProject(project, true)}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#202323] truncate">
                            {project.student_name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveProject(project)}
                            className="inline-flex items-center gap-1 font-semibold text-[#398FC9] hover:text-[#236A9F] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:underline"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Inspect Plate &amp; Critique</span>
                          </button>
                        </div>
                        <p className="mt-1.5 truncate text-xs text-slate-500">
                          <span className="font-semibold text-[#58A75B]">
                            {stageLabel}
                          </span>
                          {tags.length > 0 ? ` · ${tags.join(' · ')}` : ''}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Inspect Plate Modal with Interactive Studio Critique & Discussion Drawer */}
      {activeProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveProject(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-mono font-semibold text-[#236A9F] tabular-nums">
                  {activeProject.course_code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.track}</span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.year_of_study}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#58A75B]">
                  {activeProject.stage ?? 'Final Showcase'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                aria-label="Close project detail"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ProjectPlate
              src={activeProject.image_url}
              alt={activeProject.title}
              courseCode={activeProject.course_code}
              track={activeProject.track}
              className="aspect-[16/9] w-full border-b border-slate-200"
            />

            <div className="p-6 space-y-6">
              <div className="space-y-3">
                {activeProject.exhibition_winner && (
                  <div className="inline-flex items-center gap-1.5 rounded-sm bg-[#D2D43B] px-2.5 py-1 text-xs font-bold text-[#202323]">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Exhibition Winner</span>
                  </div>
                )}

                <h3
                  id="project-modal-title"
                  className="font-display text-2xl font-bold text-[#202323]"
                >
                  {activeProject.title}
                </h3>

                <p className="text-sm text-[#202323]/85 leading-relaxed">
                  {activeProject.description}
                </p>

                {(activeProject.file_url || activeProject.image_url) && (
                  <AttachmentStrip
                    title={activeProject.title}
                    fileUrl={activeProject.file_url || activeProject.image_url}
                    fileName={
                      activeProject.file_name ||
                      `${activeProject.course_code} Project File`
                    }
                    fileType={activeProject.file_type}
                    fileSize={activeProject.file_size}
                    onPreview={setPreviewAttachment}
                  />
                )}

                <dl className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-slate-500">Student Author</dt>
                    <dd className="mt-0.5 font-semibold text-[#202323]">
                      {activeProject.student_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Stage &amp; Cohort</dt>
                    <dd className="mt-0.5 font-semibold text-[#202323]">
                      {activeProject.stage ?? 'Final Showcase'} ·{' '}
                      {activeProject.year_of_study}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Studio Tags</dt>
                    <dd className="mt-0.5 text-[#202323]/80">
                      {normalizeTags(activeProject.tags).join(' · ') || 'Studio Jury'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-[#398FC9]/25 bg-[#F4F5F2] p-5">
                <StudioDiscussionThread
                  targetType="project"
                  targetId={activeProject.id}
                  currentUser={currentUser}
                  onOpenAuth={onOpenAuth}
                  title="Studio Critique & Discussion"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit Project Modal */}
      {isSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          onClick={() => setIsSubmitOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="submit-project-title"
                  className="font-display text-lg font-bold text-[#202323]"
                >
                  Submit Studio Project
                </h3>
                <p className="text-xs text-slate-600">
                  Upload studio boards, drawings, or project reports for review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSubmitOpen(false)}
                aria-label="Close submission modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleProjectSubmit} className="p-6 space-y-4">
              {!currentUser && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#398FC9]/30 bg-[#F4F5F2] px-3.5 py-2.5 text-xs text-[#202323]">
                  <span>
                    Sign in to link this submission to your profile and track its approval status.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSubmitOpen(false);
                      onOpenAuth();
                    }}
                    className="font-semibold text-[#398FC9] hover:underline whitespace-nowrap"
                  >
                    Portal Sign In
                  </button>
                </div>
              )}

              {(submitFeedback || fileError) && (
                <div
                  role="alert"
                  className={`rounded-md border px-4 py-3 text-sm ${
                    fileError || submitFeedback?.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-[#58A75B]/40 bg-[#58A75B]/12 text-[#202323]'
                  }`}
                >
                  {fileError || submitFeedback?.message}
                </div>
              )}

              <div className="space-y-2 rounded-lg border border-slate-200 bg-[#F4F5F2] p-3.5">
                <span className="block text-xs font-semibold text-[#202323]">
                  Submission Stage
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormShowcaseType('wip')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      formShowcaseType === 'wip'
                        ? 'bg-[#236A9F] text-white'
                        : 'border border-slate-200 bg-white text-[#202323] hover:bg-slate-50'
                    }`}
                  >
                    Ongoing Work-in-Progress
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormShowcaseType('final')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      formShowcaseType === 'final'
                        ? 'bg-[#236A9F] text-white'
                        : 'border border-slate-200 bg-white text-[#202323] hover:bg-slate-50'
                    }`}
                  >
                    Final Showcase Board
                  </button>
                </div>

                {formShowcaseType === 'wip' && (
                  <div className="pt-2">
                    <span className="block text-[11px] font-medium text-slate-600">
                      Select Work-in-Progress Milestone
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {WIP_STAGES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setFormWipStage(st)}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            formWipStage === st
                              ? 'bg-[#398FC9] text-white'
                              : 'border border-slate-200 bg-white text-[#202323] hover:bg-slate-50'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="proj-title"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Project Title
                </label>
                <input
                  id="proj-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Kisumu Lakeside Ecological Transit Hub"
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proj-student"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Student Name
                  </label>
                  <input
                    id="proj-student"
                    type="text"
                    required
                    value={formStudent}
                    onChange={(e) => setFormStudent(e.target.value)}
                    placeholder="Full Name"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="proj-course"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Course Code
                  </label>
                  <input
                    id="proj-course"
                    type="text"
                    required
                    value={formCourseCode}
                    onChange={(e) => setFormCourseCode(e.target.value)}
                    placeholder="e.g. URP 402, GIS 301, or DMG 304"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proj-track"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Academic Track
                  </label>
                  <select
                    id="proj-track"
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

                <div>
                  <label
                    htmlFor="proj-year"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Year of Study
                  </label>
                  <select
                    id="proj-year"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value as YearOfStudy)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="proj-tags"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Tags (comma-separated)
                </label>
                <input
                  id="proj-tags"
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="Timber Tectonics, GIS, Passive Cooling"
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <FileAttachmentField
                id="proj-file-upload"
                label="Upload Project Board Photo or Document"
                attachment={formAttachment}
                onChange={setFormAttachment}
                onError={setFileError}
              />

              <div>
                <label
                  htmlFor="proj-image"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  External Board / Render Image URL (optional)
                </label>
                <input
                  id="proj-image"
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-desc"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Architectural / Spatial Brief
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Describe your concept, massing iteration, or planning intervention..."
                  className="mt-1 w-full rounded-md border border-slate-300 p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsSubmitOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#202323] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#236A9F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1b527c] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                >
                  {submitting
                    ? 'Submitting...'
                    : isStaffReviewer
                      ? 'Publish Project'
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
