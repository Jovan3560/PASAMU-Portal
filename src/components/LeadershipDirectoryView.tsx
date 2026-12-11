import React, { useEffect, useState } from 'react';
import { Linkedin, Mail } from 'lucide-react';
import { SEED_LEADERSHIP } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { LeadershipMember } from '../types/pasamu';
import { LeaderAvatar } from './ArchitecturalPlate';

export function LeadershipDirectoryView() {
  const [leaders, setLeaders] = useState<LeadershipMember[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadLeadership() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          setLeaders(
            [...SEED_LEADERSHIP].sort((a, b) => a.display_order - b.display_order)
          );
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('leadership')
          .select('*')
          .order('display_order', { ascending: true });

        if (error) throw error;

        if (!cancelled) {
          setLeaders((data as LeadershipMember[]) ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? `Could not load leadership directory from Supabase (${err.message}). Showing 2026/2027 Executive Council.`
              : 'Could not reach Supabase leadership table. Showing 2026/2027 Executive Council.'
          );
          setLeaders(
            [...SEED_LEADERSHIP].sort((a, b) => a.display_order - b.display_order)
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadLeadership();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="leadership-heading" className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold tracking-wider text-[#236A9F] uppercase">
            05. Student Executive Council
          </p>
          <h2
            id="leadership-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#202323] sm:text-3xl text-balance"
          >
            Executive Leadership Directory
          </h2>
          <p className="max-w-2xl text-sm text-[#202323]/80 leading-relaxed">
            Elected student representatives coordinating studio exhibitions, academic archives, field logistics, and professional liaison for the 2026/2027 term.
          </p>
        </div>

        <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
          {leaders.length} council {leaders.length === 1 ? 'officer' : 'officers'}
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

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : leaders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-[#202323]">
            No executive council records found
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Populate the leadership table in Supabase to display council officers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {leaders.map((leader) => (
            <article
              key={leader.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-shadow duration-200 hover:border-[#398FC9]/40 hover:shadow-sm"
            >
              <div>
                <div className="flex items-start gap-4">
                  <LeaderAvatar
                    src={leader.photo_url}
                    name={leader.full_name}
                    role={leader.role}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs font-semibold text-[#236A9F] tabular-nums">
                      {String(leader.display_order).padStart(2, '0')} · {leader.role}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold leading-snug text-[#202323]">
                      {leader.full_name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {leader.track} · {leader.year_of_study}
                    </p>
                  </div>
                </div>

                {leader.bio && (
                  <p className="mt-4 text-sm text-[#202323]/80 leading-relaxed">
                    {leader.bio}
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs font-semibold">
                {leader.email && (
                  <a
                    href={`mailto:${leader.email}`}
                    className="inline-flex items-center gap-1.5 text-[#398FC9] hover:text-[#236A9F] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email</span>
                  </a>
                )}

                {leader.linkedin_url && (
                  <a
                    href={leader.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#398FC9] hover:text-[#236A9F] transition-colors"
                  >
                    <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>LinkedIn</span>
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
