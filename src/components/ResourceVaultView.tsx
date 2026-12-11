import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, FolderOpen, Search } from 'lucide-react';
import { SEED_RESOURCES } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AcademicResource, ResourceCategory } from '../types/pasamu';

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

const CATEGORY_LABEL_MAP: Record<ResourceCategory, string> = {
  Legislation: 'Legislation',
  CIDP: 'CIDP',
  GIS_Data: 'GIS Data',
  Past_Paper: 'Past Paper',
  Studio_Brief: 'Studio Brief',
  Tutorial: 'Tutorial',
};

export function ResourceVaultView() {
  const [resources, setResources] = useState<AcademicResource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | ResourceCategory>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadResources() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setResources(SEED_RESOURCES);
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
          setResources((data as AcademicResource[]) ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load resources from Supabase (${err.message}). Showing curated spatial vault.`
              : 'Could not reach Supabase resources table. Showing curated spatial vault.'
          );
          setResources(SEED_RESOURCES);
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

  const filteredResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return resources.filter((res) => {
      if (selectedCategory !== 'All' && res.category !== selectedCategory) {
        return false;
      }
      if (query) {
        const matchCourse = res.course_code.toLowerCase().includes(query);
        const matchTitle = res.title.toLowerCase().includes(query);
        const matchDesc = (res.description ?? '').toLowerCase().includes(query);
        if (!matchCourse && !matchTitle && !matchDesc) {
          return false;
        }
      }
      return true;
    });
  }, [resources, selectedCategory, searchQuery]);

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

    // If the seed record uses a local anchor reference, generate a clean downloadable specification file
    if (resource.file_url.startsWith('#')) {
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

  return (
    <section aria-labelledby="resource-vault-heading" className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono tracking-wider text-[#d97706] uppercase">
            02. Academic &amp; Spatial Repository
          </p>
          <h2
            id="resource-vault-heading"
            className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance"
          >
            Academic &amp; Spatial Resource Vault
          </h2>
          <p className="max-w-2xl text-sm text-slate-600 leading-relaxed">
            Statutory planning legislation, Kisumu &amp; Lake Basin CIDPs, projected GIS datasets, studio briefs, past examination papers, and technical workflows.
          </p>
        </div>

        <div className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
          {filteredResources.length} indexed {filteredResources.length === 1 ? 'file' : 'files'}
        </div>
      </div>

      {errorMsg && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {errorMsg}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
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
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1b4332] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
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
              className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1b4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1b4332]/20"
            />
          </div>
        </div>
      </div>

      {/* Resource Groups */}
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
          <p className="mt-3 font-display text-lg font-semibold text-slate-900">
            No matching academic resources found
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try searching another course code or clearing the active category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
            }}
            className="mt-4 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {meta?.label ?? CATEGORY_LABEL_MAP[categoryKey]}
                    </h3>
                    {meta?.subtitle && (
                      <p className="text-xs text-slate-500">{meta.subtitle}</p>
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
                        className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-[#1b4332] tabular-nums">
                              {resource.course_code}
                            </span>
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
                                <span className="font-mono tabular-nums">{resource.file_size}</span>
                              </>
                            )}
                            {resource.academic_year && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{resource.academic_year}</span>
                              </>
                            )}
                          </div>

                          <div className="flex items-start gap-2.5">
                            <FileText
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            <h4 className="font-display text-base font-semibold text-slate-900">
                              {resource.title}
                            </h4>
                          </div>

                          {resource.description && (
                            <p className="pl-6 text-sm text-slate-600 leading-relaxed">
                              {resource.description}
                            </p>
                          )}
                        </div>

                        <div className="pl-6 sm:pl-0 shrink-0">
                          {isExternal ? (
                            <a
                              href={resource.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              onClick={() => handleDownload(resource)}
                              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md border border-[#1b4332] bg-white px-4 py-2 text-xs font-semibold text-[#1b4332] transition-colors duration-150 hover:bg-[#1b4332] hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332]"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{justDownloaded ? 'Opening...' : 'Download'}</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDownload(resource)}
                              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md border border-[#1b4332] bg-white px-4 py-2 text-xs font-semibold text-[#1b4332] transition-colors duration-150 hover:bg-[#1b4332] hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332]"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{justDownloaded ? 'Downloaded' : 'Download'}</span>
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
    </section>
  );
}
