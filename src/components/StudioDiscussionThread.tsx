import React, { useEffect, useState } from 'react';
import { Award, MessageSquare, Send } from 'lucide-react';
import { SEED_DISCUSSIONS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { DiscussionTargetType, StudioDiscussion, UserProfile } from '../types/pasamu';

interface StudioDiscussionThreadProps {
  targetType: DiscussionTargetType;
  targetId: string;
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  title?: string;
}

const DISCUSSIONS_STORAGE_KEY = 'pasamu_studio_discussions_v1';

function loadLocalDiscussions(): StudioDiscussion[] {
  try {
    const raw = localStorage.getItem(DISCUSSIONS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as StudioDiscussion[];
  } catch {
    // ignore storage errors
  }
  return SEED_DISCUSSIONS;
}

function saveLocalDiscussions(items: StudioDiscussion[]) {
  try {
    localStorage.setItem(DISCUSSIONS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function formatCommentTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StudioDiscussionThread({
  targetType,
  targetId,
  currentUser,
  onOpenAuth,
  title = 'Studio Critique & Discussion',
}: StudioDiscussionThreadProps) {
  const [comments, setComments] = useState<StudioDiscussion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [body, setBody] = useState<string>('');
  const [posting, setPosting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchComments() {
      setLoading(true);
      setErrorMsg(null);

      if (!supabase || !isSupabaseConfigured) {
        if (!cancelled) {
          const all = loadLocalDiscussions();
          setComments(
            all
              .filter((c) => c.target_type === targetType && c.target_id === targetId)
              .sort((a, b) => a.created_at.localeCompare(b.created_at))
          );
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('studio_discussions')
          .select(
            'id, target_type, target_id, author_id, body, created_at, profiles(full_name, role, academic_title, track, year_of_study)'
          )
          .eq('target_type', targetType)
          .eq('target_id', targetId)
          .order('created_at', { ascending: true });

        if (error) throw error;

        if (!cancelled) {
          setComments((data as unknown as StudioDiscussion[]) ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          const fallback = loadLocalDiscussions().filter(
            (c) => c.target_type === targetType && c.target_id === targetId
          );
          setComments(fallback);
          setErrorMsg(
            err instanceof Error
              ? `Could not load live critiques (${err.message}).`
              : 'Could not reach studio_discussions table.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchComments();

    const client = supabase;
    if (client && isSupabaseConfigured) {
      const channel = client
        .channel(`studio-disc-${targetType}-${targetId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'studio_discussions',
            filter: `target_id=eq.${targetId}`,
          },
          () => {
            fetchComments();
          }
        )
        .subscribe();

      return () => {
        cancelled = true;
        client.removeChannel(channel);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [targetType, targetId]);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }

    const trimmed = body.trim();
    if (!trimmed) return;

    setPosting(true);
    setErrorMsg(null);

    try {
      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('studio_discussions')
          .insert([
            {
              target_type: targetType,
              target_id: targetId,
              author_id: currentUser.id,
              body: trimmed,
            },
          ])
          .select(
            'id, target_type, target_id, author_id, body, created_at, profiles(full_name, role, academic_title, track, year_of_study)'
          )
          .single();

        if (error) throw error;
        if (data) {
          setComments((prev) => {
            if (prev.some((c) => c.id === (data as unknown as StudioDiscussion).id)) return prev;
            return [...prev, data as unknown as StudioDiscussion];
          });
        }
      } else {
        const newComment: StudioDiscussion = {
          id: `disc-${Date.now()}`,
          target_type: targetType,
          target_id: targetId,
          author_id: currentUser.id,
          author_name: currentUser.full_name,
          author_role: currentUser.role,
          author_title: currentUser.academic_title ?? null,
          author_year: currentUser.year_of_study ?? null,
          body: trimmed,
          created_at: new Date().toISOString(),
        };

        const existing = loadLocalDiscussions();
        saveLocalDiscussions([...existing, newComment]);
        setComments((prev) => [...prev, newComment]);
      }

      setBody('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Failed to post comment: ${err.message}`
          : 'Unable to post comment.'
      );
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
          <h4 className="font-display text-sm font-bold text-[#202323]">{title}</h4>
        </div>
        <span className="font-mono text-xs text-slate-600 tabular-nums">
          {comments.length} {comments.length === 1 ? 'note' : 'notes'}
        </span>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-[#D2D43B] bg-[#D2D43B]/15 px-3 py-2 text-xs text-[#202323]">
          {errorMsg}
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="h-14 rounded-md bg-slate-100 animate-pulse" />
          <div className="h-14 rounded-md bg-slate-100 animate-pulse" />
        </div>
      ) : comments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-4 text-xs text-slate-600">
          No studio critiques or questions yet. Start the review dialogue below.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const authorName =
              comment.profiles?.full_name ?? comment.author_name ?? 'PASAMU Member';
            const authorRole =
              comment.profiles?.role ?? comment.author_role ?? 'student';
            const authorTitle =
              comment.profiles?.academic_title ?? comment.author_title;
            const authorYear =
              comment.profiles?.year_of_study ?? comment.author_year;
            const isLecturer = authorRole === 'lecturer';

            return (
              <li
                key={comment.id}
                className={`rounded-lg border p-3.5 ${
                  isLecturer
                    ? 'border-[#D2D43B] bg-[#D2D43B]/10'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#202323]">
                      {authorName}
                    </span>

                    {isLecturer ? (
                      <span className="inline-flex items-center gap-1 rounded-sm bg-[#D2D43B] px-2 py-0.5 text-[11px] font-bold text-[#202323]">
                        <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Faculty Critique</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-sm bg-[#58A75B] px-2 py-0.5 text-[11px] font-semibold text-white">
                        Student{authorYear ? ` · ${authorYear}` : ''}
                      </span>
                    )}

                    {isLecturer && authorTitle && (
                      <span className="text-[11px] text-slate-600">
                        {authorTitle}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatCommentTime(comment.created_at)}
                  </span>
                </div>

                <p className="mt-2 text-sm text-[#202323] leading-relaxed">
                  {comment.body}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {/* Composer */}
      {currentUser ? (
        <form onSubmit={handlePost} className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              currentUser.role === 'lecturer'
                ? 'Write a Faculty Critique on massing, tectonics, or spatial strategy...'
                : 'Ask a studio question or respond to faculty feedback...'
            }
            aria-label="Write studio critique or comment"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#202323] placeholder:text-slate-400 focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
          />
          <button
            type="submit"
            disabled={posting || !body.trim()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#236A9F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1b527c] whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{posting ? 'Posting...' : currentUser.role === 'lecturer' ? 'Post Critique' : 'Reply'}</span>
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#398FC9]/30 bg-white px-4 py-3 text-xs text-[#202323]">
          <span>Sign in with your Maseno Student or Lecturer account to join this studio critique thread.</span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-md bg-[#236A9F] px-3 py-1.5 font-semibold text-white hover:bg-[#1b527c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            Portal Sign In
          </button>
        </div>
      )}
    </div>
  );
}
