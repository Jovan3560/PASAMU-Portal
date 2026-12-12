import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, CheckSquare, ExternalLink, MapPin, Square } from 'lucide-react';
import { SEED_EVENTS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PasamuEvent } from '../types/pasamu';

const RSVP_STORAGE_KEY = 'pasamu_event_rsvps_v1';
const PACKING_STORAGE_KEY = 'pasamu_packing_checks_v1';

function normalizePackingList(list: string[] | string | null | undefined): string[] {
  if (!list) return [];
  if (Array.isArray(list)) return list.map((item) => String(item).trim()).filter(Boolean);
  return String(list)
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatEventDate(isoDate?: string | null): {
  monthShort: string;
  dayNum: string;
  yearNum: string;
  fullFormatted: string;
  daysUntil: number;
} {
  const safeDate =
    typeof isoDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(isoDate)
      ? isoDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const [y, m, d] = safeDate.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = dateObj.getTime() - todayMidnight.getTime();
  const daysUntil = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));

  const monthShort = dateObj.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const dayNum = String(dateObj.getDate()).padStart(2, '0');
  const yearNum = String(dateObj.getFullYear());
  const fullFormatted = dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return { monthShort, dayNum, yearNum, fullFormatted, daysUntil };
}

export function EventsFeedView() {
  const [events, setEvents] = useState<PasamuEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const [rsvpedIds, setRsvpedIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(RSVP_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [checkedPacking, setCheckedPacking] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(PACKING_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      setLoading(true);
      setErrorMsg(null);
      const todayIso = new Date().toISOString().split('T')[0];

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          const upcoming = SEED_EVENTS.filter(
            (ev) => ev.event_or_deadline_date >= todayIso
          ).sort((a, b) =>
            a.event_or_deadline_date.localeCompare(b.event_or_deadline_date)
          );
          setEvents(upcoming);
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('events')
          .select('*')
          .gte('event_or_deadline_date', todayIso)
          .order('event_or_deadline_date', { ascending: true });

        if (error) throw error;

        if (!cancelled) {
          setEvents((data as PasamuEvent[]) ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load events from Supabase (${err.message}). Showing upcoming PASAMU schedule.`
              : 'Could not reach Supabase events table. Showing upcoming PASAMU schedule.'
          );
          const upcoming = SEED_EVENTS.filter(
            (ev) => ev.event_or_deadline_date >= todayIso
          ).sort((a, b) =>
            a.event_or_deadline_date.localeCompare(b.event_or_deadline_date)
          );
          setEvents(upcoming);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadEvents();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(events.map((e) => e.category).filter((cat): cat is NonNullable<typeof cat> => Boolean(cat)))
    );
    return ['All', ...unique];
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (selectedCategory === 'All') return events;
    return events.filter((e) => (e.category ?? '') === selectedCategory);
  }, [events, selectedCategory]);

  function toggleRsvp(eventId: string) {
    setRsvpedIds((prev) => {
      const next = { ...prev, [eventId]: !prev[eventId] };
      try {
        localStorage.setItem(RSVP_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function togglePackingItem(eventId: string, itemIdx: number) {
    const key = `${eventId}:${itemIdx}`;
    setCheckedPacking((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PACKING_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  return (
    <section aria-labelledby="events-feed-heading" className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            04. Field Excursions &amp; Deadlines
          </p>
          <h2
            id="events-feed-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Events, Field Trips &amp; Career Feed
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Upcoming spatial reconnaissance trips, QGIS clinics, industrial attachment windows, and national design competition deadlines sorted by nearest date.
          </p>
        </div>

        <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
          {filteredEvents.length} upcoming {filteredEvents.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {errorMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D2D43B] bg-[#D2D43B]/15 px-4 py-3 text-sm text-[#202323]"
        >
          {errorMsg}
        </div>
      )}

      {categories.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter events by type">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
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
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <Calendar className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-semibold text-[#202323]">
            No upcoming events or deadlines in this view
          </p>
          <p className="mt-1 text-sm text-slate-600">
            New field trips and attachment announcements are posted at the start of each studio module.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredEvents.map((event) => {
            const dateMeta = formatEventDate(event.event_or_deadline_date);
            const packingItems = normalizePackingList(event.packing_list);
            const isConfirmed = Boolean(rsvpedIds[event.id]);
            const categoryText = (event.category ?? '').toLowerCase();
            const isApply =
              (event.action_type ?? '').toLowerCase() === 'apply' ||
              categoryText.includes('career') ||
              categoryText.includes('competition');

            return (
              <article
                key={event.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow duration-200 hover:shadow-sm"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Date & Chronology Column */}
                  <div className="flex flex-row items-center justify-between border-b border-slate-200 bg-[#398FC9]/8 px-6 py-4 lg:col-span-3 lg:flex-col lg:items-start lg:justify-between lg:border-b-0 lg:border-r">
                    <div>
                      <span className="font-mono text-xs font-semibold tracking-wider text-[#236A9F]">
                        {dateMeta.monthShort} {dateMeta.yearNum}
                      </span>
                      <div className="font-display text-3xl font-bold text-[#236A9F] tabular-nums leading-none mt-1">
                        {dateMeta.dayNum}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        {dateMeta.fullFormatted}
                      </p>
                    </div>

                    <div className="text-right lg:text-left lg:mt-6">
                      <span className="inline-block rounded-sm bg-[#D2D43B] px-2 py-0.5 font-mono text-xs font-bold text-[#202323] tabular-nums">
                        {dateMeta.daysUntil === 0
                          ? 'Today'
                          : dateMeta.daysUntil === 1
                          ? 'In 1 day'
                          : `In ${dateMeta.daysUntil} days`}
                      </span>
                    </div>
                  </div>

                  {/* Details & Packing List Column */}
                  <div className="flex flex-col justify-between p-6 lg:col-span-9 space-y-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="font-semibold text-[#236A9F]">
                            {event.category ?? 'Event'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#398FC9]" aria-hidden="true" />
                            <span>{event.location ?? 'Maseno University'}</span>
                          </span>
                        </div>

                        <h3 className="font-display text-xl font-bold text-[#202323]">
                          {event.title}
                        </h3>

                        <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
                          {event.description}
                        </p>

                        {event.capacity_note && (
                          <p className="text-xs font-mono text-slate-600">
                            {event.capacity_note}
                          </p>
                        )}
                      </div>

                      {/* Secondary CTA buttons in Leaf Green #58A75B */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isApply && event.application_url ? (
                          <>
                            <a
                              href={event.application_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#48904b] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                            >
                              <span>Apply</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => toggleRsvp(event.id)}
                              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                isConfirmed
                                  ? 'border-[#58A75B] bg-[#58A75B]/15 text-[#202323]'
                                  : 'border-slate-300 bg-white text-[#202323] hover:bg-slate-50'
                              }`}
                            >
                              {isConfirmed ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#58A75B]" aria-hidden="true" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <span>Track Deadline</span>
                              )}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleRsvp(event.id)}
                            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md px-5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                              isConfirmed
                                ? 'border border-[#58A75B] bg-[#58A75B]/15 text-[#202323]'
                                : 'bg-[#58A75B] text-white hover:bg-[#48904b]'
                            }`}
                          >
                            {isConfirmed ? (
                              <>
                                <Check className="h-4 w-4 text-[#58A75B]" aria-hidden="true" />
                                <span>{isApply ? 'Application Logged' : 'RSVP Confirmed'}</span>
                              </>
                            ) : (
                              <span>{isApply ? 'Apply Now' : 'RSVP Seat'}</span>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {packingItems.length > 0 && (
                      <div className="border-t border-slate-100 pt-4">
                        <p className="text-xs font-semibold text-[#202323]">
                          {isApply ? 'Submission & Application Checklist' : 'Field Packing List'}
                        </p>
                        <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {packingItems.map((item, idx) => {
                            const checked = Boolean(checkedPacking[`${event.id}:${idx}`]);
                            return (
                              <li key={`${event.id}-pack-${idx}`}>
                                <button
                                  type="button"
                                  onClick={() => togglePackingItem(event.id, idx)}
                                  className="flex w-full items-start gap-2 text-left text-xs text-[#202323]/80 hover:text-[#202323]"
                                >
                                  {checked ? (
                                    <CheckSquare
                                      className="mt-0.5 h-4 w-4 shrink-0 text-[#58A75B]"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Square
                                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className={checked ? 'line-through text-slate-400' : ''}>
                                    {item}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
