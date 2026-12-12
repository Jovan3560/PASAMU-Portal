import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Plus,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { SEED_RESOURCES } from '../data/seedData';
import {
  getFileBadgeLabel,
  safeLocalStorageSet,
  uploadPortalFile,
  type UploadedAttachment,
} from '../lib/fileUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  normalizeApprovalStatus,
  type AcademicResource,
  type ApprovalStatus,
  type ResourceCategory,
  type Track,
  type UserProfile,
} from '../types/pasamu';
import {
  AttachmentPreviewModal,
  AttachmentStrip,
  FileAttachmentField,
  type PreviewableAttachment,
} from './FileAttachmentField';

interface ResourceVaultViewProps {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
}

const RESOURCES_STORAGE_KEY = 'pasamu_resources_v1';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORY_META: {
  id: 'All' | ResourceCategory;
  label: string;
  subtitle: string;
}[] = [
  { id: 'All', label: 'All Resources', subtitle: 'Complete Maseno academic repository' },
  { id: 'Legislation', label: 'Legislation', subtitle: 'Kenyan planning acts, BORAQS & building codes' },
  { id: 'CIDP', label: 'CIDP', subtitle: 'County Integrated Development Plans & spatial matrices' },
  { id: 'GIS_Data', label: 'GIS Data', subtitle: 'Shapefiles, DEM contours & GeoPackages (EPSG:32736)' },
  { id: 'Past_Paper', label: 'Past Papers', subtitle: 'Compiled Maseno University exam archives' },
  { id: 'Studio_Brief', label: 'Studio Briefs', subtitle: 'Semester design prompts & jury rubrics' },
  { id: 'Tutorial', label: 'Tutorials', subtitle: 'QGIS, Rhino, AutoCAD & parametric workflows' },
];

const UPLOAD_CATEGORIES: ResourceCategory[] = [
  'Legislation',
  'CIDP',
  'GIS_Data',
  'Past_Paper',
  'Studio_Brief',
  'Tutorial',
];

const CATEGORY_LABEL_MAP: Record<ResourceCategory, string> = {
  Legislation: 'Legislation',
  CIDP: 'CIDP',
  GIS_Data: 'GIS Data',
  Past_Paper: 'Past Paper',
  Studio_Brief: 'Studio Brief',
  Tutorial: 'Tutorial',
};

export function ResourceVaultView({
  currentUser,
  onOpenAuth,
}: ResourceVaultViewProps) {
  const isStaffReviewer =
    currentUser?.role === 'admin' || currentUser?.role === 'lecturer';

  const [resources, setResources] = useState<AcademicResource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | ResourceCategory>('All');
  const [selectedTrack, setSelectedTrack] = useState<'All' | Track>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'published' | 'pending'>('published');
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Upload Resource Modal State
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ResourceCategory>('Studio_Brief');
  const [formTrack, setFormTrack] = useState<Track>('Urban and Regional Planning');
  const [formCourseCode, setFormCourseCode] = useState('');
  const [formAcademicYear, setFormAcademicYear] = useState('2026');
  const [formDescription, setFormDescription] = useState('');
  const [formExternalUrl, setFormExternalUrl] = useState('');
  const [formSubmitterName, setFormSubmitterName] = useState('');
  const [formAttachment, setFormAttachment] = useState<UploadedAttachment | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isStaffReviewer && viewMode === 'pending') {
      setViewMode('published');
    }
  }, [isStaffReviewer, viewMode]);

  useEffect(() => {
    if (isUploadOpen && currentUser) {
      if (!formSubmitterName) setFormSubmitterName(currentUser.full_name);
      setFormTrack(currentUser.track);
    }
  }, [isUploadOpen, currentUser, formSubmitterName]);

  function resolveResourceTrack(res: AcademicResource): Track {
    if (
      res.track === 'Urban and Regional Planning' ||
      res.track === 'Geospatial Information Science' ||
      res.track === 'Disaster Management'
    ) {
      return res.track;
    }
    if (res.track === 'Geospatial Information Systems') {
      return 'Geospatial Information Science';
    }
    const code = (res.course_code ?? '').toUpperCase();
    if (res.category === 'GIS_Data' || code.includes('GIS')) {
      return 'Geospatial Information Science';
    }
    if (code.includes('DMG') || (res.title ?? '').toLowerCase().includes('disaster')) {
      return 'Disaster Management';
    }
    return 'Urban and Regional Planning';
  }

  useEffect(() => {
    let cancelled = false;

    function loadLocalFallback(): AcademicResource[] {
      try {
        const raw = localStorage.getItem(RESOURCES_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as AcademicResource[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore storage errors
      }
      return SEED_RESOURCES;
    }

    async function loadResources() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setResources(loadLocalFallback());
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('resources')
          .select('*')
          .order('category', { ascending: true })
          .order('course_code', { ascending: true });

        if (error) throw error;

        if (!cancelled) {
          const rows = (data as AcademicResource[]) ?? [];
          setResources(rows.length > 0 ? rows : loadLocalFallback());
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load resources from Supabase (${err.message}). Showing curated spatial vault.`
              : 'Could not reach Supabase resources table. Showing curated spatial vault.'
          );
          setResources(loadLocalFallback());
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadResources();
    return () => {
      cancelled = true;
    };
  }, []);

  const approvedResources = useMemo(
    () =>
      resources.filter(
        (res) => normalizeApprovalStatus(res.approval_status) === 'approved'
      ),
    [resources]
  );

  const pendingResources = useMemo(
    () =>
      resources.filter(
        (res) => normalizeApprovalStatus(res.approval_status) === 'pending'
      ),
    [resources]
  );

  const myOwnPendingResources = useMemo(() => {
    if (!currentUser || isStaffReviewer) return [];
    return resources.filter(
      (res) =>
        res.author_id === currentUser.id &&
        normalizeApprovalStatus(res.approval_status) !== 'approved'
    );
  }, [resources, currentUser, isStaffReviewer]);

  const filteredResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return approvedResources.filter((res) => {
      if (selectedCategory !== 'All' && res.category !== selectedCategory) {
        return false;
      }
      if (selectedTrack !== 'All' && resolveResourceTrack(res) !== selectedTrack) {
        return false;
      }
      if (query) {
        const matchCourse = (res.course_code ?? '').toLowerCase().includes(query);
        const matchTitle = (res.title ?? '').toLowerCase().includes(query);
        const matchDesc = (res.description ?? '').toLowerCase().includes(query);
        if (!matchCourse && !matchTitle && !matchDesc) {
          return false;
        }
      }
      return true;
    });
  }, [approvedResources, selectedCategory, selectedTrack, searchQuery]);

  const groupedResources = useMemo(() => {
    const groups = new Map<ResourceCategory, AcademicResource[]>();
    for (const item of filteredResources) {
      const existing = groups.get(item.category) ?? [];
      existing.push(item);
      groups.set(item.category, existing);
    }
    return Array.from(groups.entries());
  }, [filteredResources]);

  function handleDownload(resource: AcademicResource) {
    setDownloadedId(resource.id);
    setTimeout(() => {
      setDownloadedId((prev) => (prev === resource.id ? null : prev));
    }, 2000);

    const targetUrl = resource.file_url ?? '#';
    if (targetUrl.startsWith('#')) {
      const content = [
        'PASAMU — ACADEMIC & SPATIAL RESOURCE VAULT',
        'Maseno University School of Planning & Architecture',
        '--------------------------------------------------',
        `Title:         ${resource.title}`,
        `Category:      ${CATEGORY_LABEL_MAP[resource.category]}`,
        `Course Code:   ${resource.course_code}`,
        `Academic Year: ${resource.academic_year ?? '2026'}`,
        `Format:        ${resource.file_format ?? 'PDF'}`,
        '',
        'Summary:',
        resource.description ?? 'Academic studio resource archived by PASAMU.',
        '',
        'Note: Connect your Supabase storage file_url to distribute full binary assets.',
      ].join('\n');

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${resource.course_code.replace(/\s+/g, '-')}-${resource.category}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }

  async function handleUploadResource(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);

    const trimmedTitle = formTitle.trim();
    const trimmedCourse = formCourseCode.trim().toUpperCase();
    const trimmedExternalUrl = formExternalUrl.trim();
    const submitterName =
      formSubmitterName.trim() || currentUser?.full_name || 'Student Contributor';

    if (!trimmedTitle || !trimmedCourse) {
      setUploadError('Please provide the resource title and course code.');
      return;
    }

    if (!formAttachment && !trimmedExternalUrl) {
      setUploadError(
        'Please upload a document or photo, or provide an external resource URL.'
      );
      return;
    }

    setUploading(true);
    const approvalStatus: ApprovalStatus = isStaffReviewer ? 'approved' : 'pending';

    try {
      let resolvedUrl = trimmedExternalUrl;
      let resolvedFileName: string | null = null;
      let resolvedFileType: string | null = null;
      let resolvedFileFormat = 'LINK';
      let resolvedFileSize: string | null = null;

      if (formAttachment) {
        const uploaded = await uploadPortalFile(formAttachment, 'resources');
        resolvedUrl = uploaded.file_url;
        resolvedFileName = uploaded.file_name;
        resolvedFileType = uploaded.file_type;
        resolvedFileSize = uploaded.file_size;
        resolvedFileFormat = getFileBadgeLabel(uploaded.file_name, uploaded.file_type);
      }

      const payload = {
        title: trimmedTitle,
        category: formCategory,
        track: formTrack,
        course_code: trimmedCourse,
        description: formDescription.trim() || null,
        file_url: resolvedUrl,
        file_name: resolvedFileName,
        file_type: resolvedFileType,
        file_format: resolvedFileFormat,
        file_size: resolvedFileSize,
        academic_year: formAcademicYear.trim() || '2026',
        author_id: currentUser?.id ?? null,
        submitted_by: submitterName,
        approval_status: approvalStatus,
      };

      let savedResource: AcademicResource | null = null;

      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('resources')
          .insert([payload])
          .select()
          .single();

        if (error) {
          const msg = error.message.toLowerCase();
          if (
            msg.includes('column') ||
            msg.includes('file_name') ||
            msg.includes('file_type') ||
            msg.includes('approval_status') ||
            msg.includes('submitted_by')
          ) {
            const legacyPayload = {
              title: payload.title,
              category: payload.category,
              track: payload.track,
              course_code: payload.course_code,
              description: payload.description,
              file_url: payload.file_url,
              file_format: payload.file_format,
              file_size: payload.file_size,
              academic_year: payload.academic_year,
            };
            const { data: fallbackData, error: fallbackErr } = await supabase
              .from('resources')
              .insert([legacyPayload])
              .select()
              .single();
            if (fallbackErr) throw fallbackErr;
            if (fallbackData) {
              savedResource = {
                ...(fallbackData as AcademicResource),
                file_name: payload.file_name,
                file_type: payload.file_type,
                author_id: payload.author_id,
                submitted_by: payload.submitted_by,
                approval_status: approvalStatus,
              };
            }
          } else {
            throw error;
          }
        } else if (data) {
          savedResource = data as AcademicResource;
        }
      }

      const finalResource: AcademicResource = savedResource ?? {
        id: `res-${Date.now()}`,
        ...payload,
        created_at: new Date().toISOString(),
      };

      setResources((prev) => {
        const next = [finalResource, ...prev];
        if (!isSupabaseConfigured) safeLocalStorageSet(RESOURCES_STORAGE_KEY, next);
        return next;
      });

      setFormTitle('');
      setFormCourseCode('');
      setFormDescription('');
      setFormExternalUrl('');
      setFormAttachment(null);
      setIsUploadOpen(false);
      setBannerFeedback(
        isStaffReviewer
          ? 'Resource uploaded and published directly to the Academic Resource Vault.'
          : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
    } catch (err) {
      // Graceful local fallback if Supabase RLS blocks anon upload
      const fallbackResource: AcademicResource = {
        id: `res-${Date.now()}`,
        title: trimmedTitle,
        category: formCategory,
        track: formTrack,
        course_code: trimmedCourse,
        description: formDescription.trim() || null,
        file_url: formAttachment?.previewUrl || trimmedExternalUrl,
        file_name: formAttachment?.file_name ?? null,
        file_type: formAttachment?.file_type ?? null,
        file_format: formAttachment
          ? getFileBadgeLabel(formAttachment.file_name, formAttachment.file_type)
          : 'LINK',
        file_size: formAttachment?.file_size ?? null,
        academic_year: formAcademicYear.trim() || '2026',
        author_id: currentUser?.id ?? null,
        submitted_by: submitterName,
        approval_status: approvalStatus,
        created_at: new Date().toISOString(),
      };
      setResources((prev) => {
        const next = [fallbackResource, ...prev];
        safeLocalStorageSet(RESOURCES_STORAGE_KEY, next);
        return next;
      });
      setFormTitle('');
      setFormCourseCode('');
      setFormDescription('');
      setFormExternalUrl('');
      setFormAttachment(null);
      setIsUploadOpen(false);
      setBannerFeedback(
        isStaffReviewer
          ? `Uploaded locally (${err instanceof Error ? err.message : 'preview mode'}).`
          : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleResourceApproval(
    resourceId: string,
    nextStatus: 'approved' | 'rejected'
  ) {
    setBusyId(resourceId);
    try {
      if (supabase && isSupabaseConfigured && UUID_REGEX.test(resourceId)) {
        const { error } = await supabase
          .from('resources')
          .update({ approval_status: nextStatus })
          .eq('id', resourceId);
        if (error) throw error;
      }

      setResources((prev) => {
        const next = prev.map((r) =>
          r.id === resourceId ? { ...r, approval_status: nextStatus } : r
        );
        if (!isSupabaseConfigured) safeLocalStorageSet(RESOURCES_STORAGE_KEY, next);
        return next;
      });

      setBannerFeedback(
        nextStatus === 'approved'
          ? 'Resource approved and published to the Resource Vault.'
          : 'Resource submission rejected.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not update resource approval status: ${err.message}`
          : 'Could not update approval status.'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="resource-vault-heading" className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            03. Academic &amp; Spatial Repository
          </p>
          <h2
            id="resource-vault-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Academic &amp; Spatial Resource Vault
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Statutory planning legislation, Kisumu &amp; Lake Basin CIDPs, projected GIS datasets, studio briefs, past examination papers, and technical workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {filteredResources.length} indexed{' '}
            {filteredResources.length === 1 ? 'file' : 'files'}
          </span>

          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setIsUploadOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Upload Resource</span>
          </button>
        </div>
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
              Published Vault ({approvedResources.length})
            </button>

            <button
              type="button"
              onClick={() => setViewMode('pending')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'pending'
                  ? 'bg-[#D2D43B] text-[#202323]'
                  : pendingResources.length > 0
                    ? 'border border-[#D2D43B] bg-[#D2D43B]/20 text-[#202323] hover:bg-[#D2D43B]/35'
                    : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pending Approvals ({pendingResources.length})</span>
            </button>
          </div>

          <p className="text-xs text-slate-600">
            Verify student-uploaded documents and maps before adding them to the public repository.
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
            className="text-xs font-semibold text-slate-500 hover:text-[#202323]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Signed-in Submitter's Own Pending Resources */}
      {myOwnPendingResources.length > 0 && (
        <div className="rounded-xl border border-[#D2D43B] bg-[#D2D43B]/12 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#202323]">
            <Clock className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <span>Your Pending / Private Resource Uploads ({myOwnPendingResources.length})</span>
          </div>
          <div className="space-y-2.5">
            {myOwnPendingResources.map((item) => {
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

                  {item.file_url && !item.file_url.startsWith('#') && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAttachment({
                          title: item.title,
                          fileUrl: item.file_url,
                          fileName: item.file_name || `${item.course_code} Resource`,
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

      {/* Pending Approvals Queue View */}
      {isStaffReviewer && viewMode === 'pending' ? (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#202323]">
              Resource Vault — Pending Approvals ({pendingResources.length})
            </h3>
            <p className="text-xs text-slate-600">
              Review submitted files, datasets, and past papers before publishing them to the Resource Vault.
            </p>
          </div>

          {pendingResources.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#58A75B]" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No pending resource uploads
              </p>
              <p className="mt-1 text-sm text-slate-600">
                All uploaded documents and photos have been reviewed.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingResources.map((res) => {
                const isBusy = busyId === res.id;
                return (
                  <article
                    key={res.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323] uppercase">
                            Pending Approval
                          </span>
                          <span className="font-mono font-semibold text-[#236A9F]">
                            {res.course_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABEL_MAP[res.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{resolveResourceTrack(res)}</span>
                        </div>

                        <h4 className="font-display text-xl font-bold text-[#202323]">
                          {res.title}
                        </h4>

                        {res.submitted_by && (
                          <p className="text-xs font-medium text-[#202323]/80">
                            Submitted by {res.submitted_by}
                          </p>
                        )}

                        {res.description && (
                          <p className="max-w-3xl text-sm text-[#202323]/80 leading-relaxed">
                            {res.description}
                          </p>
                        )}

                        {res.file_url && !res.file_url.startsWith('#') && (
                          <AttachmentStrip
                            title={res.title}
                            fileUrl={res.file_url}
                            fileName={res.file_name || `${res.course_code} File`}
                            fileType={res.file_type}
                            fileSize={res.file_size}
                            onPreview={setPreviewAttachment}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResourceApproval(res.id, 'approved')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResourceApproval(res.id, 'rejected')}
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
          <div className="rounded-xl border border-[#398FC9]/25 bg-white p-4 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter resources by category"
              >
                {CATEGORY_META.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                        active
                          ? 'bg-[#398FC9] text-white'
                          : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-80">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by course code or title (e.g. URP 301)..."
                  aria-label="Search resources by course code or title"
                  className="h-10 w-full rounded-md border border-slate-200 bg-[#F4F5F2] pl-9 pr-3 text-sm text-[#202323] placeholder:text-slate-400 focus:border-[#398FC9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3"
              role="group"
              aria-label="Filter resources by academic track"
            >
              {(['All', ...ACADEMIC_TRACKS] as const).map((track) => {
                const active = selectedTrack === track;
                return (
                  <button
                    key={track}
                    type="button"
                    onClick={() => setSelectedTrack(track)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                      active
                        ? 'bg-[#236A9F] text-white'
                        : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
                    }`}
                  >
                    {track === 'All' ? 'All Tracks' : track}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded-xl border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : groupedResources.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <FolderOpen className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No matching academic resources found
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Try searching another course code or clearing the active category filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedTrack('All');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-md border border-[#398FC9] bg-white px-4 py-2 text-xs font-semibold text-[#398FC9] hover:bg-[#398FC9]/10"
              >
                Show all resources
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {groupedResources.map(([categoryKey, items]) => {
                const meta = CATEGORY_META.find((m) => m.id === categoryKey);
                return (
                  <div key={categoryKey} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#202323]">
                          {meta?.label ?? CATEGORY_LABEL_MAP[categoryKey]}
                        </h3>
                        {meta?.subtitle && (
                          <p className="text-xs text-slate-600">{meta.subtitle}</p>
                        )}
                      </div>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {items.length} {items.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {items.map((resource) => {
                        const isExternal = !resource.file_url.startsWith('#');
                        const justDownloaded = downloadedId === resource.id;

                        return (
                          <div
                            key={resource.id}
                            className="flex flex-col gap-4 p-5 transition-colors hover:bg-[#F4F5F2]/60 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                <span className="font-mono font-semibold text-[#236A9F] tabular-nums">
                                  {resource.course_code}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{resolveResourceTrack(resource)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{CATEGORY_LABEL_MAP[resource.category]}</span>
                                {resource.file_format && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">{resource.file_format}</span>
                                  </>
                                )}
                                {resource.file_size && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {resource.file_size}
                                    </span>
                                  </>
                                )}
                                {resource.academic_year && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      {resource.academic_year}
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="flex items-start gap-2.5">
                                <FileText
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#398FC9]"
                                  aria-hidden="true"
                                />
                                <h4 className="font-display text-base font-semibold text-[#202323]">
                                  {resource.title}
                                </h4>
                              </div>

                              {resource.description && (
                                <p className="pl-6 text-sm text-[#202323]/80 leading-relaxed">
                                  {resource.description}
                                </p>
                              )}
                            </div>

                            <div className="pl-6 sm:pl-0 flex flex-wrap items-center gap-2 shrink-0">
                              {isExternal && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewAttachment({
                                      title: resource.title,
                                      fileUrl: resource.file_url,
                                      fileName:
                                        resource.file_name || resource.title,
                                      fileType: resource.file_type,
                                      fileSize: resource.file_size,
                                    })
                                  }
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-[#236A9F]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#236A9F] hover:bg-[#236A9F]/10 whitespace-nowrap"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Preview</span>
                                </button>
                              )}

                              {isExternal ? (
                                <a
                                  href={resource.file_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={resource.file_name || undefined}
                                  onClick={() => handleDownload(resource)}
                                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{justDownloaded ? 'Opening...' : 'Download'}</span>
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDownload(resource)}
                                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {justDownloaded ? 'Downloaded' : 'Download'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Upload Resource Modal */}
      {isUploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-resource-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          onClick={() => setIsUploadOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="upload-resource-modal-title"
                  className="font-display text-lg font-bold text-[#202323]"
                >
                  Upload Academic Resource
                </h3>
                <p className="text-xs text-slate-600">
                  {isStaffReviewer
                    ? 'Publishing directly to the Academic & Spatial Resource Vault.'
                    : 'Upload past papers, studio briefs, GIS packs, or reference photos for Admin/Lecturer approval.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                aria-label="Close upload modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadResource} className="space-y-4 p-6">
              {!currentUser && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#398FC9]/30 bg-[#F4F5F2] px-3.5 py-2.5 text-xs text-[#202323]">
                  <span>
                    Sign in to track your uploaded resource through Admin/Lecturer review.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUploadOpen(false);
                      onOpenAuth();
                    }}
                    className="font-semibold text-[#398FC9] hover:underline whitespace-nowrap"
                  >
                    Portal Sign In
                  </button>
                </div>
              )}

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  {uploadError}
                </div>
              )}

              <div>
                <label
                  htmlFor="res-title"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Resource Title *
                </label>
                <input
                  id="res-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. URP 301 Kisumu Waterfront Spatial Analysis Pack"
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="res-category"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Resource Category *
                  </label>
                  <select
                    id="res-category"
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as ResourceCategory)
                    }
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    {UPLOAD_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABEL_MAP[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="res-track"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Academic Track *
                  </label>
                  <select
                    id="res-track"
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="res-course"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Course Code *
                  </label>
                  <input
                    id="res-course"
                    type="text"
                    required
                    value={formCourseCode}
                    onChange={(e) => setFormCourseCode(e.target.value)}
                    placeholder="e.g. URP 305"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="res-year"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Academic Year
                  </label>
                  <input
                    id="res-year"
                    type="text"
                    value={formAcademicYear}
                    onChange={(e) => setFormAcademicYear(e.target.value)}
                    placeholder="2026"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="res-submitter"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Uploaded By
                  </label>
                  <input
                    id="res-submitter"
                    type="text"
                    value={formSubmitterName}
                    onChange={(e) => setFormSubmitterName(e.target.value)}
                    placeholder="Your Full Name"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>
              </div>

              <FileAttachmentField
                id="res-file-upload"
                label="Upload Document or Reference Photo"
                attachment={formAttachment}
                onChange={setFormAttachment}
                onError={setUploadError}
              />

              <div>
                <label
                  htmlFor="res-external-url"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Or External Resource URL (optional if file is uploaded above)
                </label>
                <input
                  id="res-external-url"
                  type="url"
                  value={formExternalUrl}
                  onChange={(e) => setFormExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="res-desc"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Description / Notes (Optional)
                </label>
                <textarea
                  id="res-desc"
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Summarize the contents, projection CRS, or exam sitting covered..."
                  className="mt-1 w-full rounded-md border border-slate-300 p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#202323] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-md bg-[#236A9F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1b527c] disabled:opacity-60"
                >
                  {uploading
                    ? 'Uploading...'
                    : isStaffReviewer
                      ? 'Publish Resource'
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
