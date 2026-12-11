import React, { useEffect, useMemo, useState } from 'react';
import { Award, Plus, Search, X } from 'lucide-react';
import { SEED_PROJECTS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { StudioProject, Track, YearOfStudy } from '../types/pasamu';
import { ProjectPlate } from './ArchitecturalPlate';

const YEARS: ('All' | YearOfStudy)[] = [
  'All',
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
];

const TRACKS: ('All' | Track)[] = [
  'All',
  'Architecture',
  'Urban & Regional Planning',
];

function normalizeTags(tags: string[] | string | null | undefined): string[] {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean);
  return String(tags)
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function StudioGalleryView() {
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<'All' | YearOfStudy>('All');
  const [selectedTrack, setSelectedTrack] = useState<'All' | Track>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState<boolean>(false);

  // Submit Project Modal Form State
  const [formTitle, setFormTitle] = useState('');
  const [formStudent, setFormStudent] = useState('');
  const [formTrack, setFormTrack] = useState<Track>('Architecture');
  const [formYear, setFormYear] = useState<YearOfStudy>('4th Year');
  const [formCourseCode, setFormCourseCode] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProjects() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setProjects(SEED_PROJECTS);
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('projects')
          .select('*')
          .eq('status', 'Approved')
          .order('exhibition_winner', { ascending: false })
          .order('created_at', { ascending: false });

        if (error) throw error;

        if (!cancelled) {
          const rows = (data as StudioProject[]) ?? [];
          setProjects(rows);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load projects from Supabase (${err.message}). Showing curated Maseno studio archive.`
              : 'Could not reach Supabase projects table. Showing curated Maseno studio archive.'
          );
          setProjects(SEED_PROJECTS);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProjects();
    return () => {
      cancelled = true;
    };
  }, []);

  // Pin exhibition_winner = true to the top, then filter by year, track, and tags/course_code
  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...projects]
      .filter((p) => {
        if (selectedYear !== 'All' && p.year_of_study !== selectedYear) {
          return false;
        }
        if (selectedTrack !== 'All' && p.track !== selectedTrack) {
          return false;
        }
        if (query) {
          const tagsStr = normalizeTags(p.tags).join(' ').toLowerCase();
          const courseMatch = p.course_code.toLowerCase().includes(query);
          const tagMatch = tagsStr.includes(query);
          const titleMatch = p.title.toLowerCase().includes(query);
          const studentMatch = p.student_name.toLowerCase().includes(query);
          if (!courseMatch && !tagMatch && !titleMatch && !studentMatch) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => Number(b.exhibition_winner) - Number(a.exhibition_winner));
  }, [projects, selectedYear, selectedTrack, searchQuery]);

  async function handleProjectSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitFeedback(null);

    if (!formTitle.trim() || !formStudent.trim() || !formCourseCode.trim() || !formDescription.trim()) {
      setSubmitFeedback({
        type: 'error',
        message: 'Please complete the project title, student name, course code, and architectural brief.',
      });
      return;
    }

    setSubmitting(true);
    const parsedTags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      title: formTitle.trim(),
      student_name: formStudent.trim(),
      track: formTrack,
      year_of_study: formYear,
      course_code: formCourseCode.trim().toUpperCase(),
      tags: parsedTags,
      description: formDescription.trim(),
      image_url: formImageUrl.trim() || null,
      exhibition_winner: false,
      status: 'Pending' as const,
    };

    try {
      if (supabase && isSupabaseConfigured) {
        const { error } = await supabase.from('projects').insert([payload]);
        if (error) throw error;
      }

      setSubmitFeedback({
        type: 'success',
        message:
          'Project submitted with status "Pending". It will appear in the gallery once approved by the PASAMU Exhibition Curator.',
      });
      setFormTitle('');
      setFormStudent('');
      setFormCourseCode('');
      setFormTags('');
      setFormDescription('');
      setFormImageUrl('');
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

  return (
    <section aria-labelledby="studio-gallery-heading" className="space-y-8">
      {/* Section Header + Submit Project Trigger */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono tracking-wider text-[#d97706] uppercase">
            01. Curated Exhibition Archive
          </p>
          <h2
            id="studio-gallery-heading"
            className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance"
          >
            Studio &amp; Portfolio Gallery
          </h2>
          <p className="max-w-2xl text-sm text-slate-600 leading-relaxed">
            Approved studio jury boards, physical scale models, and spatial masterplans from Maseno University cohorts. Exhibition winners are pinned first.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubmitFeedback(null);
            setIsSubmitOpen(true);
          }}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#1b4332] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#143326] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706] focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Submit Project</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {errorMsg}
        </div>
      )}

      {/* Filter Toolbar: Track Segmented Control, Year Filter, and Search Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Track Filter */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {TRACKS.map((track) => {
              const active = selectedTrack === track;
              return (
                <button
                  key={track}
                  type="button"
                  onClick={() => setSelectedTrack(track)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1b4332] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {track === 'All' ? 'All Tracks' : track}
                </button>
              );
            })}
          </div>

          {/* Search Bar for tags or course_code */}
          <div className="relative w-full lg:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course code or tag (e.g. ARC 501, GIS)..."
              aria-label="Search projects by course code or tag"
              className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1b4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
            />
          </div>
        </div>

        {/* Year of Study Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by year of study">
            {YEARS.map((year) => {
              const active = selectedYear === year;
              return (
                <button
                  key={year}
                  type="button"
                  onClick={() => setSelectedYear(year)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {year === 'All' ? 'All Years' : year}
                </button>
              );
            })}
          </div>

          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'} shown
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
          <p className="font-display text-lg font-semibold text-slate-900">
            No approved studio projects match your filters
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing the search term or switching back to all years and tracks.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedYear('All');
              setSelectedTrack('All');
              setSearchQuery('');
            }}
            className="mt-4 inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => {
            const tags = normalizeTags(project.tags);
            return (
              <article
                key={project.id}
                className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow duration-200 hover:shadow-md ${
                  project.exhibition_winner
                    ? 'border-[#d97706]/50'
                    : 'border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveProject(project)}
                  className="relative block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1b4332]"
                >
                  <ProjectPlate
                    src={project.image_url}
                    alt={`${project.title} — ${project.track} studio project by ${project.student_name}`}
                    courseCode={project.course_code}
                    track={project.track}
                    className="aspect-[4/3] w-full"
                  />

                  {project.exhibition_winner && (
                    <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-sm bg-[#d97706] px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                      <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">Exhibition Winner</span>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    {/* Clean unboxed metadata row */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-mono font-medium text-[#1b4332] tabular-nums">
                        {project.course_code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.track}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{project.year_of_study}</span>
                    </div>

                    <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-slate-900">
                      <button
                        type="button"
                        onClick={() => setActiveProject(project)}
                        className="text-left hover:text-[#1b4332] transition-colors focus-visible:outline-none focus-visible:underline"
                      >
                        {project.title}
                      </button>
                    </h3>

                    <p className="mt-2 line-clamp-2 text-sm text-slate-600 leading-relaxed">
                      {project.description}
                    </p>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {project.student_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveProject(project)}
                        className="font-medium text-[#1b4332] hover:text-[#d97706] whitespace-nowrap shrink-0 transition-colors"
                      >
                        Inspect plate
                      </button>
                    </div>
                    {tags.length > 0 && (
                      <p className="mt-1.5 truncate text-xs text-slate-500">
                        {tags.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Project Lightbox Detail Modal */}
      {activeProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => setActiveProject(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#1b4332] tabular-nums">
                  {activeProject.course_code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.track}</span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.year_of_study}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                aria-label="Close project detail"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ProjectPlate
              src={activeProject.image_url}
              alt={activeProject.title}
              courseCode={activeProject.course_code}
              track={activeProject.track}
              className="aspect-[16/10] w-full border-b border-slate-200"
            />

            <div className="p-6 space-y-4">
              {activeProject.exhibition_winner && (
                <div className="inline-flex items-center gap-1.5 rounded-sm bg-[#d97706] px-2.5 py-1 text-xs font-semibold text-white">
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exhibition Winner</span>
                </div>
              )}

              <h3
                id="project-modal-title"
                className="font-display text-2xl font-bold text-slate-900"
              >
                {activeProject.title}
              </h3>

              <p className="text-sm text-slate-700 leading-relaxed">
                {activeProject.description}
              </p>

              <dl className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Student Author</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {activeProject.student_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Discipline &amp; Cohort</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {activeProject.track} · {activeProject.year_of_study}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Studio Tags</dt>
                  <dd className="mt-0.5 text-slate-700">
                    {normalizeTags(activeProject.tags).join(' · ') || 'Studio Jury'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}

      {/* Submit Project Modal (inserts status = 'Pending') */}
      {isSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => setIsSubmitOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="submit-project-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Submit Studio Project
                </h3>
                <p className="text-xs text-slate-500">
                  Submissions enter the curation queue with status Pending.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSubmitOpen(false)}
                aria-label="Close submission modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleProjectSubmit} className="p-6 space-y-4">
              {submitFeedback && (
                <div
                  role="alert"
                  className={`rounded-md border px-4 py-3 text-sm ${
                    submitFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-[#1b4332]'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {submitFeedback.message}
                </div>
              )}

              <div>
                <label
                  htmlFor="proj-title"
                  className="block text-xs font-semibold text-slate-700"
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
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proj-student"
                    className="block text-xs font-semibold text-slate-700"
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
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="proj-course"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Course Code
                  </label>
                  <input
                    id="proj-course"
                    type="text"
                    required
                    value={formCourseCode}
                    onChange={(e) => setFormCourseCode(e.target.value)}
                    placeholder="e.g. ARC 401 or URP 304"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proj-track"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Academic Track
                  </label>
                  <select
                    id="proj-track"
                    value={formTrack}
                    onChange={(e) => setFormTrack(e.target.value as Track)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                  >
                    <option value="Architecture">Architecture</option>
                    <option value="Urban & Regional Planning">
                      Urban &amp; Regional Planning
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="proj-year"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Year of Study
                  </label>
                  <select
                    id="proj-year"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value as YearOfStudy)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="5th Year">5th Year</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="proj-tags"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tags (comma-separated)
                </label>
                <input
                  id="proj-tags"
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="Timber Tectonics, GIS, Passive Cooling"
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-image"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Board / Render Image URL (optional)
                </label>
                <input
                  id="proj-image"
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-desc"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Architectural / Spatial Brief
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Describe the site context, structural system, or planning intervention..."
                  className="mt-1 w-full rounded-md border border-slate-300 p-3 text-sm text-slate-900 focus:border-[#1b4332] focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsSubmitOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#1b4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit for Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
