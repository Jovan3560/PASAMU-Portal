import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { SEED_OPPORTUNITIES } from '../data/seedData';
import {
  isImageAttachment,
  safeLocalStorageSet,
  uploadPortalFile,
  type UploadedAttachment,
} from '../lib/fileUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  OPPORTUNITY_TYPES,
  normalizeApprovalStatus,
  normalizeTrack,
  type ApprovalStatus,
  type OpportunityStatus,
  type OpportunityType,
  type PostgraduateOpportunity,
  type Track,
  type UserProfile,
} from '../types/pasamu';
import {
  AttachmentPreviewModal,
  AttachmentStrip,
  FileAttachmentField,
  type PreviewableAttachment,
} from './FileAttachmentField';

interface OpportunitiesBoardViewProps {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
}

const OPPORTUNITIES_STORAGE_KEY = 'pasamu_opportunities_v1';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatDeadline(isoDate?: string | null): {
  formatted: string;
  daysLeft: number | null;
} {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    return { formatted: 'Open / Rolling', daysLeft: null };
  }
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  const formatted = target.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return { formatted, daysLeft: diffDays };
}

function getTypeBadgeStyle(opportunityType: string): string {
  switch (opportunityType) {
    case 'Postgraduate Fellowships':
      return 'bg-[#D2D43B] text-[#202323]';
    case 'Jobs':
      return 'bg-[#236A9F] text-white';
    case 'Internships':
      return 'bg-[#398FC9]/15 text-[#236A9F] border border-[#398FC9]/30';
    case 'Industrial Attachments':
      return 'bg-[#58A75B]/15 text-[#2c6b2f] border border-[#58A75B]/35';
    default:
      return 'bg-slate-100 text-[#202323]';
  }
}

interface OpportunityFormState {
  title: string;
  opportunity_type: OpportunityType;
  organization: string;
  location: string;
  track: Track;
  deadline: string;
  eligibility: string;
  description: string;
  apply_url: string;
  contact_email: string;
  status: OpportunityStatus;
  posted_by: string;
}

function createEmptyFormState(defaultAuthor = ''): OpportunityFormState {
  const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    title: '',
    opportunity_type: 'Internships',
    organization: '',
    location: '',
    track: 'Urban and Regional Planning',
    deadline: defaultDeadline,
    eligibility: '',
    description: '',
    apply_url: '',
    contact_email: '',
    status: 'Open',
    posted_by: defaultAuthor,
  };
}

export function OpportunitiesBoardView({
  currentUser,
  onOpenAuth,
}: OpportunitiesBoardViewProps) {
  const isStaffReviewer =
    currentUser?.role === 'lecturer' || currentUser?.role === 'admin';

  const [opportunities, setOpportunities] = useState<PostgraduateOpportunity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);

  const [selectedType, setSelectedType] = useState<'All' | OpportunityType>('All');
  const [selectedTrack, setSelectedTrack] = useState<'All' | Track>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'published' | 'pending'>('published');

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingOpp, setEditingOpp] = useState<PostgraduateOpportunity | null>(
    null
  );
  const [formState, setFormState] = useState<OpportunityFormState>(() =>
    createEmptyFormState(currentUser?.full_name ?? '')
  );
  const [formAttachment, setFormAttachment] = useState<UploadedAttachment | null>(
    null
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  useEffect(() => {
    if (!isStaffReviewer && viewMode === 'pending') {
      setViewMode('published');
    }
  }, [isStaffReviewer, viewMode]);

  useEffect(() => {
    let cancelled = false;

    function loadLocalFallback(): PostgraduateOpportunity[] {
      try {
        const raw = localStorage.getItem(OPPORTUNITIES_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PostgraduateOpportunity[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {
        // ignore storage errors
      }
      return SEED_OPPORTUNITIES;
    }

    async function loadOpportunities() {
      setLoading(true);
      setNoticeMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setOpportunities(loadLocalFallback());
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('postgraduate_opportunities')
          .select('*')
          .order('deadline', { ascending: true });

        if (error) throw error;

        if (!cancelled) {
          const rows = (data as PostgraduateOpportunity[]) ?? [];
          setOpportunities(rows.length > 0 ? rows : loadLocalFallback());
        }
      } catch (err) {
        if (!cancelled) {
          setNoticeMsg(
            err instanceof Error
              ? `Could not load opportunities from Supabase (${err.message}). Showing curated spatial career board.`
              : 'Could not reach Supabase opportunities table. Showing curated spatial career board.'
          );
          setOpportunities(loadLocalFallback());
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOpportunities();
    return () => {
      cancelled = true;
    };
  }, []);

  const approvedOpportunities = useMemo(
    () =>
      opportunities.filter(
        (opp) => normalizeApprovalStatus(opp.approval_status) === 'approved'
      ),
    [opportunities]
  );

  const pendingOpportunities = useMemo(
    () =>
      opportunities.filter(
        (opp) => normalizeApprovalStatus(opp.approval_status) === 'pending'
      ),
    [opportunities]
  );

  const myOwnPendingOpportunities = useMemo(() => {
    if (!currentUser || isStaffReviewer) return [];
    return opportunities.filter(
      (opp) =>
        opp.author_id === currentUser.id &&
        normalizeApprovalStatus(opp.approval_status) !== 'approved'
    );
  }, [opportunities, currentUser, isStaffReviewer]);

  const filteredOpportunities = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...approvedOpportunities]
      .sort((a, b) => {
        const statusA = (a.status ?? 'Open') === 'Open' ? 0 : 1;
        const statusB = (b.status ?? 'Open') === 'Open' ? 0 : 1;
        if (statusA !== statusB) return statusA - statusB;
        return (a.deadline ?? '').localeCompare(b.deadline ?? '');
      })
      .filter((opp) => {
        const oppType = opp.opportunity_type ?? 'Jobs';
        const oppTrack = normalizeTrack(opp.track);

        if (selectedType !== 'All' && oppType !== selectedType) {
          return false;
        }
        if (selectedTrack !== 'All' && oppTrack !== selectedTrack) {
          return false;
        }
        if (query) {
          const haystack = [
            opp.title ?? '',
            opp.organization ?? '',
            opp.location ?? '',
            opp.eligibility ?? '',
            opp.description ?? '',
            oppTrack,
            oppType,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      });
  }, [approvedOpportunities, selectedType, selectedTrack, searchQuery]);

  function openCreateModal() {
    setEditingOpp(null);
    setFormState(createEmptyFormState(currentUser?.full_name ?? ''));
    setFormAttachment(null);
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(opp: PostgraduateOpportunity) {
    if (!isStaffReviewer) return;
    setEditingOpp(opp);
    const validType = OPPORTUNITY_TYPES.includes(
      opp.opportunity_type as OpportunityType
    )
      ? (opp.opportunity_type as OpportunityType)
      : 'Internships';
    const normalizedOppTrack = normalizeTrack(opp.track);
    const validTrack = ACADEMIC_TRACKS.includes(normalizedOppTrack)
      ? normalizedOppTrack
      : 'Urban and Regional Planning';
    const validStatus: OpportunityStatus =
      (opp.status ?? 'Open') === 'Closed' ? 'Closed' : 'Open';

    setFormState({
      title: opp.title ?? '',
      opportunity_type: validType,
      organization: opp.organization ?? '',
      location: opp.location ?? '',
      track: validTrack,
      deadline: (opp.deadline ?? '').slice(0, 10),
      eligibility: opp.eligibility ?? '',
      description: opp.description ?? '',
      apply_url: opp.apply_url ?? '',
      contact_email: opp.contact_email ?? '',
      status: validStatus,
      posted_by: opp.posted_by ?? currentUser?.full_name ?? '',
    });
    if (opp.file_url) {
      setFormAttachment({
        previewUrl: opp.file_url,
        file_name: opp.file_name || `${opp.title} Attachment`,
        file_type: opp.file_type || 'application/octet-stream',
        file_size: opp.file_size || '',
        isImage: isImageAttachment(opp.file_type, opp.file_name, opp.file_url),
      });
    } else {
      setFormAttachment(null);
    }
    setFormError(null);
    setIsModalOpen(true);
  }

  async function handleSaveOpportunity(e: React.FormEvent) {
    e.preventDefault();

    const trimmedTitle = formState.title.trim();
    const trimmedOrg = formState.organization.trim();
    const trimmedLocation = formState.location.trim();
    const trimmedEligibility = formState.eligibility.trim();
    const trimmedApplyUrl = formState.apply_url.trim();
    const trimmedEmail = formState.contact_email.trim();

    if (!trimmedTitle || !trimmedOrg || !trimmedLocation || !trimmedEligibility) {
      setFormError(
        'Please provide the opportunity title, organization, location, and eligibility requirements.'
      );
      return;
    }

    if (!formState.deadline) {
      setFormError('Please specify an application deadline.');
      return;
    }

    if (trimmedApplyUrl && !isSafeHttpUrl(trimmedApplyUrl)) {
      setFormError(
        'External call link must begin with https:// or http:// (or leave blank if applying by email or attaching a call circular).'
      );
      return;
    }

    if (!trimmedApplyUrl && !trimmedEmail && !formAttachment) {
      setFormError(
        'Provide an external application link, a contact email address, or upload an official call document/photo.'
      );
      return;
    }

    setSaving(true);
    setFormError(null);

    const approvalStatus: ApprovalStatus = editingOpp
      ? normalizeApprovalStatus(editingOpp.approval_status)
      : isStaffReviewer
        ? 'approved'
        : 'pending';

    try {
      let fileUrl: string | null = null;
      let fileName: string | null = null;
      let fileType: string | null = null;
      let fileSize: string | null = null;

      if (formAttachment) {
        if (formAttachment.file) {
          const uploaded = await uploadPortalFile(formAttachment, 'opportunities');
          fileUrl = uploaded.file_url;
          fileName = uploaded.file_name;
          fileType = uploaded.file_type;
          fileSize = uploaded.file_size;
        } else {
          fileUrl = formAttachment.previewUrl;
          fileName = formAttachment.file_name;
          fileType = formAttachment.file_type;
          fileSize = formAttachment.file_size;
        }
      }

      const payload = {
        title: trimmedTitle,
        opportunity_type: formState.opportunity_type,
        organization: trimmedOrg,
        location: trimmedLocation,
        track: formState.track,
        deadline: formState.deadline,
        eligibility: trimmedEligibility,
        description: formState.description.trim() || null,
        apply_url: trimmedApplyUrl || null,
        contact_email: trimmedEmail || null,
        file_url: fileUrl,
        file_name: fileName,
        file_type: fileType,
        file_size: fileSize,
        status: formState.status,
        approval_status: approvalStatus,
        posted_by:
          formState.posted_by.trim() ||
          currentUser?.full_name ||
          'PASAMU Contributor',
        author_id: currentUser?.id ?? null,
      };

      let savedRecord: PostgraduateOpportunity | null = null;

      if (supabase && isSupabaseConfigured) {
        if (editingOpp && UUID_REGEX.test(editingOpp.id)) {
          const { data, error } = await supabase
            .from('postgraduate_opportunities')
            .update({
              title: payload.title,
              opportunity_type: payload.opportunity_type,
              organization: payload.organization,
              location: payload.location,
              track: payload.track,
              deadline: payload.deadline,
              eligibility: payload.eligibility,
              description: payload.description,
              apply_url: payload.apply_url,
              contact_email: payload.contact_email,
              file_url: payload.file_url,
              file_name: payload.file_name,
              file_type: payload.file_type,
              file_size: payload.file_size,
              status: payload.status,
            })
            .eq('id', editingOpp.id)
            .select()
            .single();

          if (error) throw error;
          savedRecord = data as PostgraduateOpportunity;
        } else {
          const { data, error } = await supabase
            .from('postgraduate_opportunities')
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
                opportunity_type: payload.opportunity_type,
                organization: payload.organization,
                location: payload.location,
                track: payload.track,
                deadline: payload.deadline,
                eligibility: payload.eligibility,
                description: payload.description,
                apply_url: payload.apply_url,
                contact_email: payload.contact_email,
                status: payload.status,
                posted_by: payload.posted_by,
                author_id: payload.author_id,
              };
              const { data: fallbackData, error: fallbackErr } = await supabase
                .from('postgraduate_opportunities')
                .insert([legacyPayload])
                .select()
                .single();
              if (fallbackErr) throw fallbackErr;
              if (fallbackData) {
                savedRecord = {
                  ...(fallbackData as PostgraduateOpportunity),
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
            savedRecord = data as PostgraduateOpportunity;
          }
        }
      }

      const finalRecord: PostgraduateOpportunity = savedRecord ?? {
        id: editingOpp?.id ?? `opp-${Date.now()}`,
        ...payload,
        created_at: editingOpp?.created_at ?? new Date().toISOString(),
      };

      setOpportunities((prev) => {
        const next = editingOpp
          ? prev.map((item) => (item.id === editingOpp.id ? finalRecord : item))
          : [finalRecord, ...prev];
        if (!isSupabaseConfigured) {
          safeLocalStorageSet(OPPORTUNITIES_STORAGE_KEY, next);
        }
        return next;
      });

      setBannerFeedback(
        editingOpp
          ? 'Opportunity listing updated.'
          : isStaffReviewer
            ? 'Opportunity published to the Career & Attachment Board.'
            : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
      setIsModalOpen(false);
      setEditingOpp(null);
      setFormAttachment(null);
    } catch {
      const localRecord: PostgraduateOpportunity = {
        id: editingOpp?.id ?? `opp-${Date.now()}`,
        title: trimmedTitle,
        opportunity_type: formState.opportunity_type,
        organization: trimmedOrg,
        location: trimmedLocation,
        track: formState.track,
        deadline: formState.deadline,
        eligibility: trimmedEligibility,
        description: formState.description.trim() || null,
        apply_url: trimmedApplyUrl || null,
        contact_email: trimmedEmail || null,
        file_url: formAttachment?.previewUrl ?? null,
        file_name: formAttachment?.file_name ?? null,
        file_type: formAttachment?.file_type ?? null,
        file_size: formAttachment?.file_size ?? null,
        status: formState.status,
        approval_status: approvalStatus,
        posted_by:
          formState.posted_by.trim() ||
          currentUser?.full_name ||
          'PASAMU Contributor',
        author_id: currentUser?.id ?? null,
        created_at: editingOpp?.created_at ?? new Date().toISOString(),
      };

      setOpportunities((prev) => {
        const next = editingOpp
          ? prev.map((item) => (item.id === editingOpp.id ? localRecord : item))
          : [localRecord, ...prev];
        safeLocalStorageSet(OPPORTUNITIES_STORAGE_KEY, next);
        return next;
      });

      setBannerFeedback(
        isStaffReviewer
          ? 'Saved locally in preview storage.'
          : 'Submitted! Your document/photo is pending Admin/Lecturer approval before appearing publicly.'
      );
      setIsModalOpen(false);
      setEditingOpp(null);
      setFormAttachment(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleOpportunityApproval(
    oppId: string,
    nextStatus: 'approved' | 'rejected'
  ) {
    setBusyId(oppId);
    try {
      if (supabase && isSupabaseConfigured && UUID_REGEX.test(oppId)) {
        const { error } = await supabase
          .from('postgraduate_opportunities')
          .update({ approval_status: nextStatus })
          .eq('id', oppId);
        if (error) throw error;
      }

      setOpportunities((prev) => {
        const next = prev.map((item) =>
          item.id === oppId ? { ...item, approval_status: nextStatus } : item
        );
        if (!isSupabaseConfigured) {
          safeLocalStorageSet(OPPORTUNITIES_STORAGE_KEY, next);
        }
        return next;
      });

      setBannerFeedback(
        nextStatus === 'approved'
          ? 'Opportunity approved and published to the board.'
          : 'Opportunity submission rejected.'
      );
    } catch (err) {
      setNoticeMsg(
        err instanceof Error
          ? `Could not update approval status: ${err.message}`
          : 'Could not update approval status.'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="opportunities-board-heading" className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            06. Postgraduate &amp; Career Pathways
          </p>
          <h2
            id="opportunities-board-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Jobs, Internships &amp; Attachment Board
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Curated spatial planning jobs, county internships, industrial attachments, and postgraduate research fellowships for Maseno University Planning, GIS, and Disaster Management cohorts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {filteredOpportunities.length}{' '}
            {filteredOpportunities.length === 1 ? 'listing' : 'listings'}
          </span>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Post Opportunity</span>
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
              Published Listings ({approvedOpportunities.length})
            </button>

            <button
              type="button"
              onClick={() => setViewMode('pending')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'pending'
                  ? 'bg-[#D2D43B] text-[#202323]'
                  : pendingOpportunities.length > 0
                    ? 'border border-[#D2D43B] bg-[#D2D43B]/20 text-[#202323] hover:bg-[#D2D43B]/35'
                    : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pending Approvals ({pendingOpportunities.length})</span>
            </button>
          </div>

          <p className="text-xs text-slate-600">
            Review student-submitted job calls and attached circulars before publishing.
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

      {/* Signed-in Submitter's Own Pending Opportunity Submissions */}
      {myOwnPendingOpportunities.length > 0 && (
        <div className="rounded-xl border border-[#D2D43B] bg-[#D2D43B]/12 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#202323]">
            <Clock className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <span>
              Your Pending / Private Opportunity Submissions (
              {myOwnPendingOpportunities.length})
            </span>
          </div>
          <div className="space-y-2.5">
            {myOwnPendingOpportunities.map((item) => {
              const status = normalizeApprovalStatus(item.approval_status);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#236A9F]">
                        {item.opportunity_type}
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
                      {item.title} — {item.organization}
                    </p>
                  </div>
                  {item.file_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAttachment({
                          title: item.title,
                          fileUrl: item.file_url!,
                          fileName: item.file_name || `${item.title} Call`,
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

      {noticeMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-sm text-[#202323]"
        >
          {noticeMsg}
        </div>
      )}

      {/* Pending Approvals Queue View */}
      {isStaffReviewer && viewMode === 'pending' ? (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#202323]">
              Postgraduate &amp; Opportunities — Pending Approvals (
              {pendingOpportunities.length})
            </h3>
            <p className="text-xs text-slate-600">
              Inspect submitted career listings and attached call documents/posters before publishing them publicly.
            </p>
          </div>

          {pendingOpportunities.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#58A75B]" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No pending opportunity submissions
              </p>
              <p className="mt-1 text-sm text-slate-600">
                All submitted career and fellowship listings have been reviewed.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingOpportunities.map((opp) => {
                const isBusy = busyId === opp.id;
                const deadlineInfo = formatDeadline(opp.deadline);
                return (
                  <article
                    key={opp.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323] uppercase">
                            Pending Approval
                          </span>
                          <span className="font-semibold text-[#236A9F]">
                            {opp.opportunity_type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{normalizeTrack(opp.track)}</span>
                          <span aria-hidden="true">·</span>
                          <span>Deadline: {deadlineInfo.formatted}</span>
                        </div>

                        <h4 className="font-display text-xl font-bold text-[#202323]">
                          {opp.title}
                        </h4>

                        <p className="text-xs font-medium text-[#202323]/80">
                          {opp.organization} · {opp.location}
                          {opp.posted_by ? ` · Submitted by ${opp.posted_by}` : ''}
                        </p>

                        {opp.description && (
                          <p className="max-w-3xl text-sm text-[#202323]/80 leading-relaxed">
                            {opp.description}
                          </p>
                        )}

                        <p className="text-xs text-slate-600">
                          <strong className="text-[#202323]">Eligibility:</strong>{' '}
                          {opp.eligibility}
                        </p>

                        {opp.file_url && (
                          <AttachmentStrip
                            title={opp.title}
                            fileUrl={opp.file_url}
                            fileName={opp.file_name || `${opp.title} Attachment`}
                            fileType={opp.file_type}
                            fileSize={opp.file_size}
                            onPreview={setPreviewAttachment}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOpportunityApproval(opp.id, 'approved')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOpportunityApproval(opp.id, 'rejected')}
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
          {/* Filter Bar */}
          <div className="rounded-xl border border-[#398FC9]/25 bg-white p-4 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter by opportunity type"
              >
                {(['All', ...OPPORTUNITY_TYPES] as const).map((type) => {
                  const active = selectedType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedType(type)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                        active
                          ? 'bg-[#398FC9] text-white'
                          : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
                      }`}
                    >
                      {type === 'All' ? 'All Opportunities' : type}
                    </button>
                  );
                })}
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
                  placeholder="Search role, county, or firm..."
                  aria-label="Search opportunities by role, organization, or location"
                  className="h-10 w-full rounded-md border border-slate-200 bg-[#F4F5F2] pl-9 pr-3 text-sm text-[#202323] placeholder:text-slate-400 focus:border-[#398FC9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3"
              role="group"
              aria-label="Filter opportunities by academic track"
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

          {/* Listings Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : filteredOpportunities.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <Briefcase className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
                No matching career or postgraduate opportunities
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Adjust your opportunity type, track filter, or search term to view available calls.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedType('All');
                  setSelectedTrack('All');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-md border border-[#398FC9] bg-white px-4 py-2 text-xs font-semibold text-[#398FC9] hover:bg-[#398FC9]/10"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredOpportunities.map((opp) => {
                const safeType = opp.opportunity_type ?? 'Jobs';
                const safeTrack = normalizeTrack(opp.track);
                const safeStatus = (opp.status ?? 'Open') === 'Closed' ? 'Closed' : 'Open';
                const deadlineInfo = formatDeadline(opp.deadline);
                const hasApplyUrl = isSafeHttpUrl(opp.apply_url);
                const hasEmail = Boolean(opp.contact_email && opp.contact_email.trim());

                return (
                  <article
                    key={opp.id}
                    className={`flex flex-col justify-between rounded-xl border bg-white p-6 transition-colors ${
                      safeStatus === 'Closed'
                        ? 'border-slate-200/90 opacity-85'
                        : 'border-slate-200 hover:border-[#398FC9]/55'
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Top Badges Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold ${getTypeBadgeStyle(
                              safeType
                            )}`}
                          >
                            {safeType}
                          </span>
                          <span className="inline-flex items-center rounded-md bg-[#F4F5F2] px-2.5 py-1 text-[11px] font-semibold text-[#202323]">
                            {safeTrack}
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${
                            safeStatus === 'Open'
                              ? 'bg-[#58A75B] text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {safeStatus}
                        </span>
                      </div>

                      {/* Title & Organization */}
                      <div className="space-y-1.5">
                        <h3 className="font-display text-lg font-bold text-[#202323] leading-snug">
                          {opp.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#202323]/85">
                            <Building2
                              className="h-3.5 w-3.5 shrink-0 text-[#236A9F]"
                              aria-hidden="true"
                            />
                            <span>{opp.organization}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-[#398FC9]"
                              aria-hidden="true"
                            />
                            <span>{opp.location}</span>
                          </span>
                        </div>
                      </div>

                      {/* Deadline Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-3.5 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#202323]">
                          <Calendar
                            className="h-3.5 w-3.5 text-[#236A9F]"
                            aria-hidden="true"
                          />
                          <span>Deadline: {deadlineInfo.formatted}</span>
                        </span>
                        {safeStatus === 'Open' && deadlineInfo.daysLeft !== null && (
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              deadlineInfo.daysLeft < 0
                                ? 'text-slate-500'
                                : deadlineInfo.daysLeft <= 14
                                  ? 'text-[#202323] bg-[#D2D43B] px-2 py-0.5 rounded'
                                  : 'text-[#236A9F]'
                            }`}
                          >
                            {deadlineInfo.daysLeft < 0
                              ? 'Deadline passed'
                              : deadlineInfo.daysLeft === 0
                                ? 'Closes today'
                                : `${deadlineInfo.daysLeft}d left`}
                          </span>
                        )}
                      </div>

                      {/* Description & Eligibility */}
                      {opp.description && (
                        <p className="text-sm text-[#202323]/85 leading-relaxed">
                          {opp.description}
                        </p>
                      )}

                      <div className="rounded-lg border border-slate-100 bg-[#F4F5F2]/60 px-3.5 py-2.5 text-xs text-[#202323]/85 leading-relaxed">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#236A9F]">
                          Eligibility &amp; Requirements:{' '}
                        </span>
                        <span>{opp.eligibility}</span>
                      </div>

                      {opp.file_url && (
                        <AttachmentStrip
                          title={opp.title}
                          fileUrl={opp.file_url}
                          fileName={opp.file_name || `${opp.title} Attachment`}
                          fileType={opp.file_type}
                          fileSize={opp.file_size}
                          onPreview={setPreviewAttachment}
                          compact
                        />
                      )}
                    </div>

                    {/* Action Footer */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {hasApplyUrl && (
                          <a
                            href={opp.apply_url!.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                              safeStatus === 'Closed'
                                ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                                : 'bg-[#58A75B] text-white hover:bg-[#48904b]'
                            }`}
                          >
                            <span>Apply / View Call</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}

                        {hasEmail && (
                          <a
                            href={`mailto:${opp.contact_email!.trim()}?subject=${encodeURIComponent(
                              `PASAMU Application: ${opp.title}`
                            )}`}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#236A9F] transition-colors hover:border-[#398FC9] hover:text-[#398FC9] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                          >
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="max-w-[200px] truncate">
                              {opp.contact_email!.trim()}
                            </span>
                          </a>
                        )}
                      </div>

                      {isStaffReviewer && (
                        <button
                          type="button"
                          onClick={() => openEditModal(opp)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#398FC9]/40 bg-[#398FC9]/10 px-3 py-1.5 text-xs font-semibold text-[#236A9F] transition-colors hover:bg-[#398FC9]/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit / Update</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Post & Edit Opportunity Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="opportunity-modal-title"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#236A9F]">
                  Career &amp; Postgraduate Pathways
                </p>
                <h3
                  id="opportunity-modal-title"
                  className="font-display text-xl font-bold text-[#202323]"
                >
                  {editingOpp
                    ? 'Update Opportunity Listing'
                    : 'Post New Opportunity'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOpportunity} className="space-y-4 p-6">
              {!currentUser && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#398FC9]/30 bg-[#F4F5F2] px-3.5 py-2.5 text-xs text-[#202323]">
                  <span>
                    Sign in to track your submitted opportunity through Admin/Lecturer review.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      onOpenAuth();
                    }}
                    className="font-semibold text-[#398FC9] hover:underline whitespace-nowrap"
                  >
                    Portal Sign In
                  </button>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="opp-title"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Opportunity Title *
                  </label>
                  <input
                    id="opp-title"
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. County Physical Planner Internship"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-type"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Opportunity Type *
                  </label>
                  <select
                    id="opp-type"
                    value={formState.opportunity_type}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        opportunity_type: e.target.value as OpportunityType,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    {OPPORTUNITY_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="opp-track"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Academic Track *
                  </label>
                  <select
                    id="opp-track"
                    value={formState.track}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        track: e.target.value as Track,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    {ACADEMIC_TRACKS.map((track) => (
                      <option key={track} value={track}>
                        {track}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="opp-org"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Organization / County / Firm *
                  </label>
                  <input
                    id="opp-org"
                    type="text"
                    required
                    value={formState.organization}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        organization: e.target.value,
                      }))
                    }
                    placeholder="e.g. Kisumu County Directorate of Physical Planning"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-location"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Location *
                  </label>
                  <input
                    id="opp-location"
                    type="text"
                    required
                    value={formState.location}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        location: e.target.value,
                      }))
                    }
                    placeholder="e.g. Kisumu City, Kenya"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-deadline"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Application Deadline *
                  </label>
                  <input
                    id="opp-deadline"
                    type="date"
                    required
                    value={formState.deadline}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        deadline: e.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-status"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Listing Status *
                  </label>
                  <select
                    id="opp-status"
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        status: e.target.value as OpportunityStatus,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="opp-eligibility"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Eligibility &amp; Requirements *
                  </label>
                  <textarea
                    id="opp-eligibility"
                    required
                    rows={2}
                    value={formState.eligibility}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        eligibility: e.target.value,
                      }))
                    }
                    placeholder="e.g. 3rd or 4th Year GIS students with coursework in QGIS, PostGIS, and Remote Sensing."
                    className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="opp-description"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Role Overview (Optional)
                  </label>
                  <textarea
                    id="opp-description"
                    rows={2}
                    value={formState.description}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Brief scope of work, stipend or fieldwork details..."
                    className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div className="sm:col-span-2">
                  <FileAttachmentField
                    id="opp-file-upload"
                    label="Attach Official Call Circular, TOR Document, or Poster Image (Optional)"
                    attachment={formAttachment}
                    onChange={setFormAttachment}
                    onError={setFormError}
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-url"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    External Call / Application Link
                  </label>
                  <input
                    id="opp-url"
                    type="url"
                    value={formState.apply_url}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        apply_url: e.target.value,
                      }))
                    }
                    placeholder="https://..."
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opp-email"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Contact Email
                  </label>
                  <input
                    id="opp-email"
                    type="email"
                    value={formState.contact_email}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        contact_email: e.target.value,
                      }))
                    }
                    placeholder="e.g. careers@organization.or.ke"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#202323] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#236A9F] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1b527c] disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingOpp
                      ? 'Save Changes'
                      : isStaffReviewer
                        ? 'Publish Opportunity'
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
