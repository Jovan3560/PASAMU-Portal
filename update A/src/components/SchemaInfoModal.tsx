import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { SUPABASE_SCHEMA_SQL } from '../lib/supabase';

interface SchemaInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SchemaInfoModal({ isOpen, onClose }: SchemaInfoModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="schema-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="schema-modal-title" className="font-display text-lg font-bold text-[#202323]">
              Supabase Database Schema Reference
            </h2>
            <p className="text-xs text-slate-600">
              Tables: profiles, projects, lecturer_updates, studio_discussions, resources, events, leadership, members, postgraduate_opportunities, spa_football_club, and spa_fc_technical_bench
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#202323] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#58A75B]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#398FC9]" />
                  <span>Copy SQL</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close SQL modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto bg-slate-950 p-5 text-xs font-mono text-slate-100 leading-relaxed">
          <pre className="whitespace-pre-wrap">{SUPABASE_SCHEMA_SQL}</pre>
        </div>
      </div>
    </div>
  );
}
