import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { SEED_SPA_FC_BENCH, SEED_SPA_FC_ENTRIES } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  SPA_FC_CATEGORIES,
  normalizeTrack,
  type MatchOutcome,
  type SpaFcBenchMember,
  type SpaFcCategory,
  type SpaFcEntry,
  type Track,
  type UserProfile,
  type YearOfStudy,
} from '../types/pasamu';

interface SpaFootballClubViewProps {
  currentUser: UserProfile | null;
  onOpenAuth?: () => void;
}

const SPA_FC_STORAGE_KEY = 'pasamu_spa_fc_entries_v1';
const SPA_FC_STANDING_STORAGE_KEY = 'pasamu_spa_fc_standing_v1';
const SPA_FC_BENCH_STORAGE_KEY = 'pasamu_spa_fc_bench_v1';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mergeBenchMembers(rows: SpaFcBenchMember[]): SpaFcBenchMember[] {
  return SEED_SPA_FC_BENCH.map((seed) => {
    const match = rows.find(
      (r) =>
        r.display_order === seed.display_order ||
        (r.role_title ?? '').trim().toLowerCase() ===
          seed.role_title.trim().toLowerCase()
    );
    if (!match) return seed;
    return {
      ...seed,
      ...match,
      display_order: seed.display_order,
      role_title: seed.role_title,
      track: normalizeTrack(match.track),
      year_of_study: match.year_of_study || seed.year_of_study,
    };
  });
}

interface SeasonBaselineConfig {
  position: string;
  priorWins: number;
  priorDraws: number;
  priorLosses: number;
  priorGoalsFor: number;
  priorGoalsAgainst: number;
  priorForm: MatchOutcome[];
}

const DEFAULT_BASELINE: SeasonBaselineConfig = {
  position: '2nd · VC Trophy Group A (10 pts)',
  priorWins: 1,
  priorDraws: 1,
  priorLosses: 1,
  priorGoalsFor: 4,
  priorGoalsAgainst: 3,
  priorForm: ['W', 'L', 'D'],
};

function loadStandingBaseline(): SeasonBaselineConfig {
  try {
    const raw = localStorage.getItem(SPA_FC_STANDING_STORAGE_KEY);
    if (!raw) return DEFAULT_BASELINE;
    const parsed = JSON.parse(raw) as Partial<SeasonBaselineConfig>;
    return {
      position: parsed.position?.trim() || DEFAULT_BASELINE.position,
      priorWins: Number.isFinite(parsed.priorWins) ? Number(parsed.priorWins) : DEFAULT_BASELINE.priorWins,
      priorDraws: Number.isFinite(parsed.priorDraws) ? Number(parsed.priorDraws) : DEFAULT_BASELINE.priorDraws,
      priorLosses: Number.isFinite(parsed.priorLosses) ? Number(parsed.priorLosses) : DEFAULT_BASELINE.priorLosses,
      priorGoalsFor: Number.isFinite(parsed.priorGoalsFor) ? Number(parsed.priorGoalsFor) : DEFAULT_BASELINE.priorGoalsFor,
      priorGoalsAgainst: Number.isFinite(parsed.priorGoalsAgainst) ? Number(parsed.priorGoalsAgainst) : DEFAULT_BASELINE.priorGoalsAgainst,
      priorForm: Array.isArray(parsed.priorForm) ? parsed.priorForm : DEFAULT_BASELINE.priorForm,
    };
  } catch {
    return DEFAULT_BASELINE;
  }
}

function formatMatchDate(isoDate?: string | null): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    return 'TBD';
  }
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function computeOutcome(
  scoreFor?: number | null,
  scoreAgainst?: number | null,
  explicitOutcome?: string | null
): MatchOutcome {
  if (
    typeof scoreFor === 'number' &&
    typeof scoreAgainst === 'number' &&
    !Number.isNaN(scoreFor) &&
    !Number.isNaN(scoreAgainst)
  ) {
    if (scoreFor > scoreAgainst) return 'W';
    if (scoreFor < scoreAgainst) return 'L';
    return 'D';
  }
  if (explicitOutcome === 'W' || explicitOutcome === 'D' || explicitOutcome === 'L') {
    return explicitOutcome;
  }
  return 'D';
}

function getCategoryLabel(category: string): string {
  switch (category) {
    case 'Match Results':
      return 'Result';
    case 'Upcoming Fixtures':
      return 'Fixture';
    case 'Squad & Training':
      return 'Squad Update';
    default:
      return category;
  }
}

function getCategoryBadgeStyle(category: string): string {
  switch (category) {
    case 'Match Results':
      return 'bg-[#236A9F] text-white';
    case 'Upcoming Fixtures':
      return 'bg-[#398FC9]/15 text-[#236A9F] border border-[#398FC9]/30';
    case 'Squad & Training':
      return 'bg-[#D2D43B] text-[#202323]';
    default:
      return 'bg-slate-100 text-[#202323]';
  }
}

function getFormBadgeStyle(result: MatchOutcome): string {
  switch (result) {
    case 'W':
      return 'bg-[#58A75B] text-white';
    case 'D':
      return 'bg-[#D2D43B] text-[#202323]';
    case 'L':
      return 'bg-slate-200 text-slate-700';
  }
}

interface EntryFormState {
  category: SpaFcCategory;
  title: string;
  competition: string;
  match_date: string;
  kickoff_time: string;
  venue: string;
  score_for: string;
  score_against: string;
  league_position: string;
  highlights: string;
}

function createEmptyEntryForm(defaultPosition: string): EntryFormState {
  return {
    category: 'Match Results',
    title: '',
    competition: 'Maseno Inter-School VC Trophy',
    match_date: new Date().toISOString().slice(0, 10),
    kickoff_time: '16:00 EAT',
    venue: 'Maseno University Main Pitch',
    score_for: '0',
    score_against: '0',
    league_position: defaultPosition,
    highlights: '',
  };
}

export function SpaFootballClubView({
  currentUser,
}: SpaFootballClubViewProps) {
  const [entries, setEntries] = useState<SpaFcEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<'All' | SpaFcCategory>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [standingBaseline, setStandingBaseline] =
    useState<SeasonBaselineConfig>(loadStandingBaseline);
  const [isStandingModalOpen, setIsStandingModalOpen] = useState<boolean>(false);
  const [standingPositionDraft, setStandingPositionDraft] = useState<string>(
    standingBaseline.position
  );
  const [priorWinsDraft, setPriorWinsDraft] = useState<string>(
    String(standingBaseline.priorWins)
  );
  const [priorDrawsDraft, setPriorDrawsDraft] = useState<string>(
    String(standingBaseline.priorDraws)
  );
  const [priorLossesDraft, setPriorLossesDraft] = useState<string>(
    String(standingBaseline.priorLosses)
  );
  const [priorGfDraft, setPriorGfDraft] = useState<string>(
    String(standingBaseline.priorGoalsFor)
  );
  const [priorGaDraft, setPriorGaDraft] = useState<string>(
    String(standingBaseline.priorGoalsAgainst)
  );

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<SpaFcEntry | null>(null);
  const [formState, setFormState] = useState<EntryFormState>(() =>
    createEmptyEntryForm(standingBaseline.position)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const [benchMembers, setBenchMembers] = useState<SpaFcBenchMember[]>(SEED_SPA_FC_BENCH);
  const [isBenchModalOpen, setIsBenchModalOpen] = useState<boolean>(false);
  const [benchDraft, setBenchDraft] = useState<SpaFcBenchMember[]>(SEED_SPA_FC_BENCH);
  const [benchSaving, setBenchSaving] = useState<boolean>(false);

  const canManageTeam = Boolean(
    currentUser &&
      (currentUser.role === 'lecturer' ||
        currentUser.role === 'admin' ||
        currentUser.role === 'sports_manager' ||
        (currentUser.academic_title ?? '').toLowerCase().includes('sports manager') ||
        (currentUser.email ?? '').toLowerCase() === 'sports@pasamu.maseno.ac.ke')
  );

  useEffect(() => {
    let cancelled = false;

    function loadLocalFallback(): SpaFcEntry[] {
      try {
        const raw = localStorage.getItem(SPA_FC_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SpaFcEntry[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {
        // ignore storage errors
      }
      return SEED_SPA_FC_ENTRIES;
    }

    function loadLocalBenchFallback(): SpaFcBenchMember[] {
      try {
        const raw = localStorage.getItem(SPA_FC_BENCH_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SpaFcBenchMember[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            return mergeBenchMembers(parsed);
          }
        }
      } catch {
        // ignore storage errors
      }
      return SEED_SPA_FC_BENCH;
    }

    async function loadEntries() {
      setLoading(true);
      setNoticeMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setEntries(loadLocalFallback());
          setBenchMembers(loadLocalBenchFallback());
          setLoading(false);
        }
        return;
      }

      try {
        const [entriesRes, benchRes] = await Promise.all([
          supabase
            .from('spa_football_club')
            .select('*')
            .order('match_date', { ascending: false }),
          supabase
            .from('spa_fc_technical_bench')
            .select('*')
            .order('display_order', { ascending: true }),
        ]);

        if (entriesRes.error) throw entriesRes.error;

        if (!cancelled) {
          const rows = (entriesRes.data as SpaFcEntry[]) ?? [];
          setEntries(rows.length > 0 ? rows : loadLocalFallback());

          if (!benchRes.error && Array.isArray(benchRes.data) && benchRes.data.length > 0) {
            setBenchMembers(mergeBenchMembers(benchRes.data as SpaFcBenchMember[]));
          } else {
            setBenchMembers(loadLocalBenchFallback());
          }
        }
      } catch (err) {
        if (!cancelled) {
          setNoticeMsg(
            err instanceof Error
              ? `Could not load SPA FC records from Supabase (${err.message}). Showing curated team updates.`
              : 'Could not reach Supabase spa_football_club table. Showing curated team updates.'
          );
          setEntries(loadLocalFallback());
          setBenchMembers(loadLocalBenchFallback());
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadEntries();
    return () => {
      cancelled = true;
    };
  }, []);

  function persistLocalEntries(items: SpaFcEntry[]) {
    try {
      localStorage.setItem(SPA_FC_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }

  const seasonSummary = useMemo(() => {
    const completedMatches = [...entries]
      .filter((item) => (item.category ?? '') === 'Match Results')
      .sort((a, b) => (a.match_date ?? '').localeCompare(b.match_date ?? ''));

    let wins = standingBaseline.priorWins;
    let draws = standingBaseline.priorDraws;
    let losses = standingBaseline.priorLosses;
    let goalsFor = standingBaseline.priorGoalsFor;
    let goalsAgainst = standingBaseline.priorGoalsAgainst;

    const matchOutcomes: MatchOutcome[] = [...standingBaseline.priorForm];

    for (const match of completedMatches) {
      const gf = typeof match.score_for === 'number' ? match.score_for : 0;
      const ga = typeof match.score_against === 'number' ? match.score_against : 0;
      const outcome = computeOutcome(match.score_for, match.score_against, match.outcome);

      goalsFor += gf;
      goalsAgainst += ga;
      if (outcome === 'W') wins += 1;
      else if (outcome === 'D') draws += 1;
      else losses += 1;

      matchOutcomes.push(outcome);
    }

    const played = wins + draws + losses;
    const recentForm = matchOutcomes.slice(-5);

    const latestPositionEntry = [...entries]
      .sort((a, b) => (b.match_date ?? '').localeCompare(a.match_date ?? ''))
      .find((item) => Boolean(item.league_position && item.league_position.trim()));

    const position =
      standingBaseline.position ||
      latestPositionEntry?.league_position ||
      DEFAULT_BASELINE.position;

    return {
      played,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      goalDiff: goalsFor - goalsAgainst,
      position,
      recentForm,
    };
  }, [entries, standingBaseline]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...entries]
      .sort((a, b) => {
        const catA = a.category ?? '';
        const catB = b.category ?? '';
        if (catA === 'Upcoming Fixtures' && catB !== 'Upcoming Fixtures') return -1;
        if (catB === 'Upcoming Fixtures' && catA !== 'Upcoming Fixtures') return 1;
        return (b.match_date ?? '').localeCompare(a.match_date ?? '');
      })
      .filter((item) => {
        const safeCategory = item.category ?? 'Match Results';
        if (selectedCategory !== 'All' && safeCategory !== selectedCategory) {
          return false;
        }
        if (query) {
          const haystack = [
            item.title ?? '',
            item.competition ?? '',
            item.venue ?? '',
            item.highlights ?? '',
            safeCategory,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      });
  }, [entries, selectedCategory, searchQuery]);

  function openCreateModal() {
    setEditingEntry(null);
    setFormState(createEmptyEntryForm(seasonSummary.position));
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(entry: SpaFcEntry) {
    setEditingEntry(entry);
    const validCategory = SPA_FC_CATEGORIES.includes(
      entry.category as SpaFcCategory
    )
      ? (entry.category as SpaFcCategory)
      : 'Match Results';

    setFormState({
      category: validCategory,
      title: entry.title ?? '',
      competition: entry.competition ?? '',
      match_date: (entry.match_date ?? '').slice(0, 10),
      kickoff_time: entry.kickoff_time ?? '',
      venue: entry.venue ?? '',
      score_for:
        typeof entry.score_for === 'number' ? String(entry.score_for) : '0',
      score_against:
        typeof entry.score_against === 'number' ? String(entry.score_against) : '0',
      league_position: entry.league_position ?? seasonSummary.position,
      highlights: entry.highlights ?? '',
    });
    setFormError(null);
    setIsModalOpen(true);
  }

  function openStandingModal() {
    setStandingPositionDraft(seasonSummary.position);
    setPriorWinsDraft(String(standingBaseline.priorWins));
    setPriorDrawsDraft(String(standingBaseline.priorDraws));
    setPriorLossesDraft(String(standingBaseline.priorLosses));
    setPriorGfDraft(String(standingBaseline.priorGoalsFor));
    setPriorGaDraft(String(standingBaseline.priorGoalsAgainst));
    setIsStandingModalOpen(true);
  }

  function handleSaveStanding(e: React.FormEvent) {
    e.preventDefault();
    const nextConfig: SeasonBaselineConfig = {
      position: standingPositionDraft.trim() || DEFAULT_BASELINE.position,
      priorWins: Math.max(0, Number.parseInt(priorWinsDraft, 10) || 0),
      priorDraws: Math.max(0, Number.parseInt(priorDrawsDraft, 10) || 0),
      priorLosses: Math.max(0, Number.parseInt(priorLossesDraft, 10) || 0),
      priorGoalsFor: Math.max(0, Number.parseInt(priorGfDraft, 10) || 0),
      priorGoalsAgainst: Math.max(0, Number.parseInt(priorGaDraft, 10) || 0),
      priorForm: standingBaseline.priorForm,
    };
    setStandingBaseline(nextConfig);
    try {
      localStorage.setItem(
        SPA_FC_STANDING_STORAGE_KEY,
        JSON.stringify(nextConfig)
      );
    } catch {
      // ignore storage errors
    }
    setIsStandingModalOpen(false);
  }

  function openBenchModal() {
    setBenchDraft(benchMembers.map((m) => ({ ...m })));
    setIsBenchModalOpen(true);
  }

  function updateBenchDraftMember(
    displayOrder: number,
    patch: Partial<SpaFcBenchMember>
  ) {
    setBenchDraft((prev) =>
      prev.map((m) => (m.display_order === displayOrder ? { ...m, ...patch } : m))
    );
  }

  async function handleSaveBench(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageTeam) return;

    setBenchSaving(true);
    const cleaned = benchDraft.map((item) => ({
      ...item,
      holder_name: item.holder_name.trim() || 'TBA',
      role_note: item.role_note.trim() || 'Team Technical Bench',
      updated_at: new Date().toISOString(),
    }));

    try {
      if (supabase && isSupabaseConfigured) {
        const payload = cleaned.map((item) => ({
          display_order: item.display_order,
          role_title: item.role_title,
          holder_name: item.holder_name,
          track: item.track,
          year_of_study: item.year_of_study,
          role_note: item.role_note,
          updated_at: item.updated_at,
        }));

        const { data, error } = await supabase
          .from('spa_fc_technical_bench')
          .upsert(payload, { onConflict: 'display_order' })
          .select();

        if (error) throw error;
        if (Array.isArray(data) && data.length > 0) {
          const merged = mergeBenchMembers(data as SpaFcBenchMember[]);
          setBenchMembers(merged);
          try {
            localStorage.setItem(SPA_FC_BENCH_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore storage errors
          }
          setIsBenchModalOpen(false);
          return;
        }
      }

      setBenchMembers(cleaned);
      try {
        localStorage.setItem(SPA_FC_BENCH_STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // ignore storage errors
      }
      setIsBenchModalOpen(false);
    } catch (err) {
      setBenchMembers(cleaned);
      try {
        localStorage.setItem(SPA_FC_BENCH_STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // ignore storage errors
      }
      setNoticeMsg(
        err instanceof Error
          ? `Technical bench saved locally in preview storage (Supabase sync pending: ${err.message}).`
          : 'Technical bench saved locally in preview storage.'
      );
      setIsBenchModalOpen(false);
    } finally {
      setBenchSaving(false);
    }
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageTeam) return;

    const trimmedTitle = formState.title.trim();
    const trimmedComp = formState.competition.trim();
    const trimmedVenue = formState.venue.trim();
    const trimmedHighlights = formState.highlights.trim();

    if (
      !trimmedTitle ||
      !trimmedComp ||
      !formState.match_date ||
      !trimmedVenue ||
      !trimmedHighlights
    ) {
      setFormError(
        'Please complete the opponent/event title, competition, date, venue, and match highlights or notes.'
      );
      return;
    }

    const isResult = formState.category === 'Match Results';
    const parsedFor = isResult
      ? Math.max(0, Number.parseInt(formState.score_for, 10) || 0)
      : null;
    const parsedAgainst = isResult
      ? Math.max(0, Number.parseInt(formState.score_against, 10) || 0)
      : null;
    const computedOutcome = isResult
      ? computeOutcome(parsedFor, parsedAgainst)
      : null;
    const trimmedPosition = formState.league_position.trim() || null;

    setSaving(true);
    setFormError(null);

    const payload = {
      category: formState.category,
      title: trimmedTitle,
      competition: trimmedComp,
      match_date: formState.match_date,
      kickoff_time: formState.kickoff_time.trim() || null,
      venue: trimmedVenue,
      score_for: parsedFor,
      score_against: parsedAgainst,
      outcome: computedOutcome,
      league_position: trimmedPosition,
      highlights: trimmedHighlights,
      posted_by: currentUser?.full_name ?? 'SPA FC Technical Bench',
      author_id: currentUser?.id ?? null,
    };

    if (trimmedPosition) {
      const updatedStanding: SeasonBaselineConfig = {
        ...standingBaseline,
        position: trimmedPosition,
      };
      setStandingBaseline(updatedStanding);
      try {
        localStorage.setItem(
          SPA_FC_STANDING_STORAGE_KEY,
          JSON.stringify(updatedStanding)
        );
      } catch {
        // ignore storage errors
      }
    }

    try {
      let savedRecord: SpaFcEntry | null = null;

      if (supabase && isSupabaseConfigured) {
        if (editingEntry && UUID_REGEX.test(editingEntry.id)) {
          const { data, error } = await supabase
            .from('spa_football_club')
            .update({
              category: payload.category,
              title: payload.title,
              competition: payload.competition,
              match_date: payload.match_date,
              kickoff_time: payload.kickoff_time,
              venue: payload.venue,
              score_for: payload.score_for,
              score_against: payload.score_against,
              outcome: payload.outcome,
              league_position: payload.league_position,
              highlights: payload.highlights,
            })
            .eq('id', editingEntry.id)
            .select()
            .single();

          if (error) throw error;
          savedRecord = data as SpaFcEntry;
        } else {
          const { data, error } = await supabase
            .from('spa_football_club')
            .insert([payload])
            .select()
            .single();

          if (error) throw error;
          savedRecord = data as SpaFcEntry;
        }
      }

      const finalRecord: SpaFcEntry = savedRecord ?? {
        id: editingEntry?.id ?? `spafc-${Date.now()}`,
        ...payload,
        created_at: editingEntry?.created_at ?? new Date().toISOString(),
      };

      setEntries((prev) => {
        const next = editingEntry
          ? prev.map((item) => (item.id === editingEntry.id ? finalRecord : item))
          : [finalRecord, ...prev];
        persistLocalEntries(next);
        return next;
      });

      setIsModalOpen(false);
      setEditingEntry(null);
    } catch (err) {
      const localRecord: SpaFcEntry = {
        id: editingEntry?.id ?? `spafc-${Date.now()}`,
        ...payload,
        created_at: editingEntry?.created_at ?? new Date().toISOString(),
      };

      setEntries((prev) => {
        const next = editingEntry
          ? prev.map((item) => (item.id === editingEntry.id ? localRecord : item))
          : [localRecord, ...prev];
        persistLocalEntries(next);
        return next;
      });

      setNoticeMsg(
        err instanceof Error
          ? `Saved locally in preview storage (Supabase sync pending: ${err.message}).`
          : 'Saved locally in preview storage.'
      );
      setIsModalOpen(false);
      setEditingEntry(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="spa-fc-heading" className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            07. Campus Athletics &amp; Team Progress
          </p>
          <h2
            id="spa-fc-heading"
            className="flex items-center gap-3.5 font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            <img
              src="/assets/aistudio/spa_logo_fabbff3a.jpg"
              alt="SPA Football Club Official Crest"
              className="h-12 w-12 shrink-0 rounded-full border border-[#236A9F]/25 object-cover shadow-sm"
            />
            <span>SPA Football Club (SPA FC)</span>
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Matchday progress of the school&apos;s Football Club in Maseno League, squad trainings
          </p>
        </div>

        {canManageTeam && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>+ Post Match / Update</span>
            </button>
          </div>
        )}
      </div>

      {noticeMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-sm text-[#202323]"
        >
          {noticeMsg}
        </div>
      )}

      {/* Team Progress Summary Bar */}
      <div className="rounded-xl border border-[#236A9F]/25 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#202323]">
              Season Progress Summary
            </h3>
          </div>

          {canManageTeam && (
            <button
              type="button"
              onClick={openStandingModal}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#398FC9]/40 bg-[#398FC9]/10 px-2.5 py-1 text-xs font-semibold text-[#236A9F] hover:bg-[#398FC9]/20"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Update Standing &amp; Totals</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-4 py-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Matches Played
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-[#236A9F] tabular-nums">
              {seasonSummary.played}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-4 py-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Wins / Draws / Losses
            </p>
            <p className="mt-1 font-display text-xl font-bold text-[#202323] tabular-nums">
              <span className="text-[#58A75B]">{seasonSummary.wins}W</span>
              {' · '}
              <span className="text-[#236A9F]">{seasonSummary.draws}D</span>
              {' · '}
              <span className="text-slate-600">{seasonSummary.losses}L</span>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-4 py-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Goals Scored vs. Conceded
            </p>
            <p className="mt-1 font-display text-xl font-bold text-[#202323] tabular-nums">
              {seasonSummary.goalsFor} : {seasonSummary.goalsAgainst}{' '}
              <span className="text-xs font-mono font-semibold text-[#58A75B]">
                ({seasonSummary.goalDiff >= 0 ? `+${seasonSummary.goalDiff}` : seasonSummary.goalDiff} GD)
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-4 py-3 col-span-2 sm:col-span-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              League / Cup Position
            </p>
            <p className="mt-1 text-sm font-bold text-[#236A9F] leading-snug">
              {seasonSummary.position}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-[#F4F5F2] px-4 py-3 col-span-2 lg:col-span-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Recent 5-Match Form
            </p>
            <div className="mt-1.5 flex items-center gap-1.5">
              {seasonSummary.recentForm.map((res, idx) => (
                <span
                  key={`${res}-${idx}`}
                  title={
                    res === 'W' ? 'Win' : res === 'D' ? 'Draw' : 'Loss'
                  }
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-bold ${getFormBadgeStyle(
                    res
                  )}`}
                >
                  {res}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Team Technical Bench & Captaincy */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#202323]">
              Team Management
            </h3>
          </div>

          {canManageTeam && (
            <button
              type="button"
              onClick={openBenchModal}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#398FC9]/40 bg-[#398FC9]/10 px-3 py-1.5 text-xs font-semibold text-[#236A9F] hover:bg-[#398FC9]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Technical Bench</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {benchMembers.map((member) => {
            const isCaptain = member.display_order === 5;
            return (
              <div
                key={member.id}
                className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                  isCaptain
                    ? 'border-[#236A9F]/35 bg-[#F4F5F2]'
                    : 'border-slate-200/80 bg-[#F4F5F2]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        isCaptain
                          ? 'bg-[#D2D43B] text-[#202323]'
                          : 'bg-[#236A9F] text-white'
                      }`}
                    >
                      {member.role_title}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                      0{member.display_order}
                    </span>
                  </div>

                  <div>
                    <p className="font-display text-sm font-bold text-[#202323] leading-snug">
                      {member.holder_name}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#236A9F]">
                      {member.track} · {member.year_of_study}
                    </p>
                  </div>
                </div>

                <p className="mt-2.5 border-t border-slate-200/80 pt-2 text-[11px] text-slate-600 leading-relaxed">
                  {member.role_note}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-[#398FC9]/25 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter SPA FC updates by category"
          >
            {(['All', ...SPA_FC_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                    active
                      ? 'bg-[#398FC9] text-white'
                      : 'bg-[#F4F5F2] text-[#202323] hover:bg-slate-200/70'
                  }`}
                >
                  {cat === 'All' ? 'All Updates' : cat}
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
              placeholder="Search opponent, cup, or venue..."
              aria-label="Search SPA FC entries"
              className="h-10 w-full rounded-md border border-slate-200 bg-[#F4F5F2] pl-9 pr-3 text-sm text-[#202323] placeholder:text-slate-400 focus:border-[#398FC9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
            />
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
            No matching SPA FC updates found
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Clear your search or switch back to All Updates to view recent results and fixtures.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
            }}
            className="mt-4 rounded-md border border-[#398FC9] bg-white px-4 py-2 text-xs font-semibold text-[#398FC9] hover:bg-[#398FC9]/10"
          >
            Show all updates
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {filteredEntries.map((item) => {
            const safeCategory = item.category ?? 'Match Results';
            const isResult = safeCategory === 'Match Results';
            const outcome = isResult
              ? computeOutcome(item.score_for, item.score_against, item.outcome)
              : null;

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-[#398FC9]/55"
              >
                <div className="space-y-4">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold ${getCategoryBadgeStyle(
                          safeCategory
                        )}`}
                      >
                        {getCategoryLabel(safeCategory)}
                      </span>
                      <span className="inline-flex items-center rounded-md bg-[#F4F5F2] px-2.5 py-1 text-[11px] font-semibold text-[#202323]">
                        {item.competition}
                      </span>
                    </div>

                    {isResult && outcome && (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${getFormBadgeStyle(
                          outcome
                        )}`}
                      >
                        {outcome === 'W'
                          ? 'WIN'
                          : outcome === 'D'
                            ? 'DRAW'
                            : 'LOSS'}
                      </span>
                    )}
                  </div>

                  {/* Title & Scoreline / Kickoff Box */}
                  <div className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-[#202323] leading-snug">
                      {item.title}
                    </h3>

                    {isResult &&
                    typeof item.score_for === 'number' &&
                    typeof item.score_against === 'number' ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#236A9F]/20 bg-[#F4F5F2] px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#236A9F]">
                            Full Time
                          </span>
                          <span className="font-display text-xl font-bold text-[#202323] tabular-nums">
                            SPA FC {item.score_for} : {item.score_against}
                          </span>
                        </div>
                        <span className="text-xs font-medium text-slate-600 tabular-nums">
                          {formatMatchDate(item.match_date)}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-[#398FC9]/25 bg-[#F4F5F2] px-4 py-2.5 text-xs text-[#202323]">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Calendar
                            className="h-3.5 w-3.5 text-[#236A9F]"
                            aria-hidden="true"
                          />
                          <span>{formatMatchDate(item.match_date)}</span>
                        </span>
                        {item.kickoff_time && (
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#236A9F]">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{item.kickoff_time}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0 text-[#58A75B]"
                          aria-hidden="true"
                        />
                        <span>{item.venue}</span>
                      </span>
                      {isResult && item.kickoff_time && (
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>{item.kickoff_time}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Highlights / Match Notes */}
                  <p className="text-sm text-[#202323]/85 leading-relaxed">
                    {item.highlights}
                  </p>
                </div>

                {/* Card Footer */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                  <span className="text-xs text-slate-500">
                    {item.posted_by || 'SPA FC Technical Bench'}
                  </span>

                  {canManageTeam && (
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#398FC9]/40 bg-[#398FC9]/10 px-3 py-1.5 text-xs font-semibold text-[#236A9F] transition-colors hover:bg-[#398FC9]/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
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

      {/* Post / Edit Match or Team Update Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spafc-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#236A9F]">
                  SPA Football Club Management
                </p>
                <h3
                  id="spafc-modal-title"
                  className="font-display text-xl font-bold text-[#202323]"
                >
                  {editingEntry
                    ? 'Update Match / Team Entry'
                    : 'Post Match Result, Fixture or Update'}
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

            <form onSubmit={handleSaveEntry} className="space-y-4 p-6">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="spafc-category"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Update Type *
                  </label>
                  <select
                    id="spafc-category"
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        category: e.target.value as SpaFcCategory,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    {SPA_FC_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="spafc-competition"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Competition / Cup *
                  </label>
                  <input
                    id="spafc-competition"
                    type="text"
                    required
                    value={formState.competition}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        competition: e.target.value,
                      }))
                    }
                    placeholder="e.g. Maseno Inter-School VC Trophy"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="spafc-title"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Opponent / Event Title *
                  </label>
                  <input
                    id="spafc-title"
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. SPA FC vs. School of Medicine FC"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="spafc-date"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Match / Session Date *
                  </label>
                  <input
                    id="spafc-date"
                    type="date"
                    required
                    value={formState.match_date}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        match_date: e.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="spafc-time"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Kickoff / Session Time
                  </label>
                  <input
                    id="spafc-time"
                    type="text"
                    value={formState.kickoff_time}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        kickoff_time: e.target.value,
                      }))
                    }
                    placeholder="e.g. 16:00 EAT"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="spafc-venue"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Venue *
                  </label>
                  <input
                    id="spafc-venue"
                    type="text"
                    required
                    value={formState.venue}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, venue: e.target.value }))
                    }
                    placeholder="e.g. Maseno University Main Pitch"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                {formState.category === 'Match Results' && (
                  <>
                    <div>
                      <label
                        htmlFor="spafc-gf"
                        className="mb-1.5 block text-xs font-semibold text-[#202323]"
                      >
                        SPA FC Goals Scored *
                      </label>
                      <input
                        id="spafc-gf"
                        type="number"
                        min={0}
                        required
                        value={formState.score_for}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            score_for: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] tabular-nums focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="spafc-ga"
                        className="mb-1.5 block text-xs font-semibold text-[#202323]"
                      >
                        Opponent Goals Conceded *
                      </label>
                      <input
                        id="spafc-ga"
                        type="number"
                        min={0}
                        required
                        value={formState.score_against}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            score_against: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] tabular-nums focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label
                    htmlFor="spafc-position"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Updated League / Cup Standing (Optional)
                  </label>
                  <input
                    id="spafc-position"
                    type="text"
                    value={formState.league_position}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        league_position: e.target.value,
                      }))
                    }
                    placeholder="e.g. 1st · VC Trophy Group A (13 pts)"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="spafc-highlights"
                    className="mb-1.5 block text-xs font-semibold text-[#202323]"
                  >
                    Match Highlights / Squad Notes *
                  </label>
                  <textarea
                    id="spafc-highlights"
                    required
                    rows={3}
                    value={formState.highlights}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        highlights: e.target.value,
                      }))
                    }
                    placeholder="Goalscorers, tactical notes, reporting time, or training details..."
                    className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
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
                    : editingEntry
                      ? 'Save Changes'
                      : 'Publish Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Standing & Prior-Round Baseline Modal */}
      {isStandingModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spafc-standing-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#236A9F]">
                  SPA FC Table Metrics
                </p>
                <h3
                  id="spafc-standing-title"
                  className="font-display text-lg font-bold text-[#202323]"
                >
                  Update Standing &amp; Prior Rounds
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsStandingModalOpen(false)}
                aria-label="Close standing modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStanding} className="space-y-4 p-6">
              <div>
                <label
                  htmlFor="standing-pos"
                  className="mb-1.5 block text-xs font-semibold text-[#202323]"
                >
                  Current Tournament / League Position
                </label>
                <input
                  id="standing-pos"
                  type="text"
                  required
                  value={standingPositionDraft}
                  onChange={(e) => setStandingPositionDraft(e.target.value)}
                  placeholder="e.g. 1st · VC Trophy Group A (13 pts)"
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <p className="text-[11px] text-slate-600">
                Completed match cards above are added automatically on top of earlier-round totals:
              </p>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="prior-wins"
                    className="mb-1 block text-xs font-semibold text-[#202323]"
                  >
                    Prior Wins
                  </label>
                  <input
                    id="prior-wins"
                    type="number"
                    min={0}
                    value={priorWinsDraft}
                    onChange={(e) => setPriorWinsDraft(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prior-draws"
                    className="mb-1 block text-xs font-semibold text-[#202323]"
                  >
                    Prior Draws
                  </label>
                  <input
                    id="prior-draws"
                    type="number"
                    min={0}
                    value={priorDrawsDraft}
                    onChange={(e) => setPriorDrawsDraft(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prior-losses"
                    className="mb-1 block text-xs font-semibold text-[#202323]"
                  >
                    Prior Losses
                  </label>
                  <input
                    id="prior-losses"
                    type="number"
                    min={0}
                    value={priorLossesDraft}
                    onChange={(e) => setPriorLossesDraft(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="prior-gf"
                    className="mb-1 block text-xs font-semibold text-[#202323]"
                  >
                    Prior Goals For
                  </label>
                  <input
                    id="prior-gf"
                    type="number"
                    min={0}
                    value={priorGfDraft}
                    onChange={(e) => setPriorGfDraft(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prior-ga"
                    className="mb-1 block text-xs font-semibold text-[#202323]"
                  >
                    Prior Goals Against
                  </label>
                  <input
                    id="prior-ga"
                    type="number"
                    min={0}
                    value={priorGaDraft}
                    onChange={(e) => setPriorGaDraft(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsStandingModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#202323] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#236A9F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1b527c]"
                >
                  Save Metrics
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Technical Bench & Captaincy Modal */}
      {isBenchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spafc-bench-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#236A9F]">
                  SPA Football Club Governance
                </p>
                <h3
                  id="spafc-bench-modal-title"
                  className="font-display text-xl font-bold text-[#202323]"
                >
                  Edit Technical Bench &amp; Captaincy
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBenchModalOpen(false)}
                aria-label="Close technical bench modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBench} className="space-y-4 p-6">
              <div className="space-y-4">
                {benchDraft.map((member) => (
                  <div
                    key={member.display_order}
                    className="rounded-lg border border-slate-200 bg-[#F4F5F2]/70 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center rounded-md bg-[#236A9F] px-2.5 py-0.5 text-xs font-semibold text-white">
                        0{member.display_order} · {member.role_title}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`bench-name-${member.display_order}`}
                          className="mb-1 block text-xs font-semibold text-[#202323]"
                        >
                          Officer / Holder Name *
                        </label>
                        <input
                          id={`bench-name-${member.display_order}`}
                          type="text"
                          required
                          value={member.holder_name}
                          onChange={(e) =>
                            updateBenchDraftMember(member.display_order, {
                              holder_name: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`bench-track-${member.display_order}`}
                          className="mb-1 block text-xs font-semibold text-[#202323]"
                        >
                          Academic Track
                        </label>
                        <select
                          id={`bench-track-${member.display_order}`}
                          value={member.track}
                          onChange={(e) =>
                            updateBenchDraftMember(member.display_order, {
                              track: e.target.value as Track,
                            })
                          }
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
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
                          htmlFor={`bench-year-${member.display_order}`}
                          className="mb-1 block text-xs font-semibold text-[#202323]"
                        >
                          Year of Study
                        </label>
                        <select
                          id={`bench-year-${member.display_order}`}
                          value={member.year_of_study}
                          onChange={(e) =>
                            updateBenchDraftMember(member.display_order, {
                              year_of_study: e.target.value as YearOfStudy,
                            })
                          }
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                        >
                          <option value="1st Year">1st Year</option>
                          <option value="2nd Year">2nd Year</option>
                          <option value="3rd Year">3rd Year</option>
                          <option value="4th Year">4th Year</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`bench-note-${member.display_order}`}
                          className="mb-1 block text-xs font-semibold text-[#202323]"
                        >
                          Contact / Jersey or Role Note
                        </label>
                        <input
                          id={`bench-note-${member.display_order}`}
                          type="text"
                          required
                          value={member.role_note}
                          onChange={(e) =>
                            updateBenchDraftMember(member.display_order, {
                              role_note: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsBenchModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#202323] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={benchSaving}
                  className="rounded-md bg-[#236A9F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1b527c] disabled:opacity-60"
                >
                  {benchSaving ? 'Saving...' : 'Save Technical Bench'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
