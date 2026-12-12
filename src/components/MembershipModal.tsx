import React, { useMemo, useState } from 'react';
import { Download, Printer, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ACADEMIC_TRACKS, type DigitalMember, type Track, type YearOfStudy } from '../types/pasamu';
import { PASAMU_LOGO_URL, PasamuEmblem } from './PasamuEmblem';

interface MembershipModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedMember: DigitalMember | null;
  onMemberRegistered: (member: DigitalMember) => void;
}

const PERSONAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generatePasamuId(): string {
  const randomFour = Math.floor(1000 + Math.random() * 9000);
  return `PAS-2026-${randomFour}`;
}

function createVerificationMatrix(seedText: string): boolean[][] {
  const size = 7;
  const grid: boolean[][] = [];
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const isCorner =
        (r < 2 && c < 2) || (r < 2 && c >= size - 2) || (r >= size - 2 && c < 2);
      if (isCorner) {
        row.push(true);
      } else {
        const bit = ((hash >> ((r * size + c) % 24)) & 1) === 1;
        row.push(bit || (r + c) % 3 === 0);
      }
    }
    grid.push(row);
  }
  return grid;
}

export function MembershipModal({
  isOpen,
  onClose,
  savedMember,
  onMemberRegistered,
}: MembershipModalProps) {
  const [showForm, setShowForm] = useState<boolean>(!savedMember);
  const [fullName, setFullName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [track, setTrack] = useState<Track>('Urban and Regional Planning');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('3rd Year');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const activeCard = savedMember;
  const matrix = useMemo(
    () => createVerificationMatrix(activeCard?.pasamu_id ?? 'PAS-2026-0000'),
    [activeCard?.pasamu_id]
  );

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessNotice(null);

    const trimmedName = fullName.trim();
    const trimmedAdm = admissionNumber.trim().toUpperCase();
    const trimmedEmail = studentEmail.trim().toLowerCase();

    if (!trimmedName || !trimmedAdm || !trimmedEmail) {
      setErrorMsg('Please fill in all required membership registration fields.');
      return;
    }

    if (!PERSONAL_EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg(
        'Please enter a valid email address. Use either of these (@gmail.com, @yahoo.com, or any other relevant email format).'
      );
      return;
    }

    const generatedId = generatePasamuId();
    const newMember: DigitalMember = {
      full_name: trimmedName,
      admission_number: trimmedAdm,
      student_email: trimmedEmail,
      track,
      year_of_study: yearOfStudy,
      pasamu_id: generatedId,
    };

    setSubmitting(true);

    try {
      if (supabase && isSupabaseConfigured) {
        const { error } = await supabase.from('members').insert([newMember]);
        if (error) throw error;
      }

      onMemberRegistered(newMember);
      setShowForm(false);
      setSuccessNotice(
        `Membership verified. Issued PASAMU ID ${generatedId}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Registration error: ${err.message}`
          : 'Unable to complete registration in Supabase.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadPng() {
    if (!activeCard) return;

    const canvas = document.createElement('canvas');
    const width = 1040;
    const height = 620;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background Deep Blue
    ctx.fillStyle = '#236A9F';
    ctx.fillRect(0, 0, width, height);

    // Subtle Sky Blue architectural grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Attempt to load official emblem for canvas badge + subtle watermark
    let emblemImg: HTMLImageElement | null = null;
    try {
      emblemImg = await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = PASAMU_LOGO_URL;
      });
    } catch {
      emblemImg = null;
    }

    if (emblemImg) {
      ctx.save();
      ctx.globalAlpha = 0.09;
      ctx.drawImage(emblemImg, width - 310, height - 290, 270, 270);
      ctx.restore();
    }

    // Lime Yellow top structural bar
    ctx.fillStyle = '#D2D43B';
    ctx.fillRect(0, 0, width, 12);

    // Circular white badge for emblem in header
    const badgeCx = 88;
    const badgeCy = 84;
    const badgeRadius = 34;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.clip();
    if (emblemImg) {
      ctx.drawImage(
        emblemImg,
        badgeCx - badgeRadius + 4,
        badgeCy - badgeRadius + 4,
        (badgeRadius - 4) * 2,
        (badgeRadius - 4) * 2
      );
    } else {
      ctx.strokeStyle = '#236A9F';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(badgeCx, badgeCy - 18);
      ctx.lineTo(badgeCx - 13, badgeCy + 16);
      ctx.moveTo(badgeCx, badgeCy - 18);
      ctx.lineTo(badgeCx + 13, badgeCy + 16);
      ctx.stroke();
      ctx.strokeStyle = '#58A75B';
      ctx.beginPath();
      ctx.moveTo(badgeCx - 10, badgeCy + 6);
      ctx.lineTo(badgeCx + 10, badgeCy + 6);
      ctx.stroke();
    }
    ctx.restore();

    // Header Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PASAMU', 138, 82);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PLANNING & ARCHITECTURE STUDENT ASSOCIATION · MASENO UNIVERSITY', 138, 114);

    // Divider line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(56, 150);
    ctx.lineTo(width - 56, 150);
    ctx.stroke();

    // PASAMU ID Label & Value
    ctx.fillStyle = '#D2D43B';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('DIGITAL MEMBERSHIP ID', 56, 200);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 46px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.pasamu_id, 56, 252);

    // Student Full Name
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MEMBER NAME', 56, 320);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(activeCard.full_name, 56, 360);

    // Metadata Columns
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ADMISSION NO.', 56, 430);
    ctx.fillText('DISCIPLINE TRACK', 310, 430);
    ctx.fillText('COHORT', 650, 430);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.admission_number, 56, 464);
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(activeCard.track, 310, 464);
    ctx.fillText(activeCard.year_of_study, 650, 464);

    // Email & Footer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '400 17px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.student_email, 56, 545);

    ctx.fillStyle = '#D2D43B';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VALID 2026 / 2027 ACADEMIC SESSION', width - 385, 545);

    // Verification Matrix Seal on right
    const sealX = width - 206;
    const sealY = 186;
    const cell = 18;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sealX - 12, sealY - 12, 7 * cell + 24, 7 * cell + 24);
    matrix.forEach((row, r) => {
      row.forEach((on, c) => {
        if (on) {
          ctx.fillStyle = '#236A9F';
          ctx.fillRect(sealX + c * cell, sealY + r * cell, cell - 2, cell - 2);
        }
      });
    });

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `PASAMU-ID-${activeCard.pasamu_id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="membership-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="membership-modal-title"
              className="font-display text-xl font-bold text-[#202323]"
            >
              {showForm || !activeCard
                ? 'PASAMU Digital Membership Registration'
                : 'PASAMU Digital Membership Card'}
            </h2>
            <p className="text-xs text-slate-600">
              Maseno University School of Planning &amp; Architecture
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close membership modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {showForm || !activeCard ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="mem-full-name"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Full Name
                </label>
                <input
                  id="mem-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Faith Chebet Korir"
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mem-admission"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Admission Number
                  </label>
                  <input
                    id="mem-admission"
                    type="text"
                    required
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                    placeholder="e.g. URP/00042/023"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="mem-email"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Personal Email
                  </label>
                  <input
                    id="mem-email"
                    type="email"
                    required
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    placeholder="example123@gmail.com"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                  <p className="mt-1 text-[11px] text-slate-600">
                    Use either of these (@gmail.com, @yahoo.com, or any other relevant email format)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mem-track"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Degree Track
                  </label>
                  <select
                    id="mem-track"
                    value={track}
                    onChange={(e) => setTrack(e.target.value as Track)}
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
                    htmlFor="mem-year"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Year of Study
                  </label>
                  <select
                    id="mem-year"
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value as YearOfStudy)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="5th Year">5th Year</option>
                  </select>
                </div>
              </div>

              <p className="text-xs text-slate-600">
                Use either of these (@gmail.com, @yahoo.com, or any other relevant email format). Your unique <span className="font-mono font-semibold text-[#202323]">PAS-2026-XXXX</span> digital card is generated immediately upon submission.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                {activeCard ? (
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="text-xs font-semibold text-[#398FC9] hover:underline"
                  >
                    Back to existing card ({activeCard.pasamu_id})
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#202323] hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-[#236A9F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1b527c] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                  >
                    {submitting ? 'Generating ID...' : 'Generate Digital ID'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {successNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-md border border-[#58A75B]/40 bg-[#58A75B]/12 px-4 py-3 text-sm text-[#202323]"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#58A75B]" aria-hidden="true" />
                  <span>{successNotice}</span>
                </div>
              )}

              {/* Printable / Downloadable Digital Membership Card */}
              <div
                id="pasamu-printable-card"
                className="relative overflow-hidden rounded-xl border border-[#236A9F] bg-[#236A9F] text-white shadow-md"
              >
                {/* Subtle Official Emblem Watermark */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-8 -bottom-10 opacity-[0.09]"
                >
                  <PasamuEmblem
                    variant="watermark"
                    className="h-52 w-52 rounded-full object-contain"
                  />
                </div>

                {/* Lime Yellow top structural bar */}
                <div className="h-2 w-full bg-[#D2D43B]" aria-hidden="true" />

                <div className="relative p-6 sm:p-7 space-y-6">
                  <div className="flex items-start justify-between gap-4 border-b border-white/20 pb-4">
                    <div className="flex items-center gap-3.5">
                      <PasamuEmblem
                        className="w-11 h-11 rounded-full bg-white p-0.5 object-contain shadow-sm"
                        alt="PASAMU Official Emblem"
                      />
                      <div>
                        <div className="font-display text-2xl font-bold tracking-tight text-white">
                          PASAMU
                        </div>
                        <p className="mt-0.5 text-[11px] tracking-wider text-white/80 uppercase">
                          Planning &amp; Architecture Student Association · Maseno University
                        </p>
                      </div>
                    </div>

                    {/* Deterministic Architectural Verification Matrix */}
                    <div
                      className="rounded-md bg-white p-1.5 shrink-0"
                      aria-label="Membership verification matrix"
                    >
                      <div className="grid grid-cols-7 gap-0.5">
                        {matrix.flatMap((row, r) =>
                          row.map((on, c) => (
                            <span
                              key={`${r}-${c}`}
                              className={`h-2 w-2 ${
                                on ? 'bg-[#236A9F]' : 'bg-white'
                              }`}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="font-mono text-[11px] tracking-wider text-[#D2D43B] uppercase">
                      Digital Membership ID
                    </p>
                    <p className="font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-3xl text-white">
                      {activeCard.pasamu_id}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] tracking-wider text-white/75 uppercase">
                      Member Name
                    </p>
                    <p className="mt-0.5 font-display text-xl font-bold text-white">
                      {activeCard.full_name}
                    </p>
                  </div>

                  <dl className="grid grid-cols-1 gap-4 border-t border-white/20 pt-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-[11px] text-white/75 uppercase">
                        Admission No.
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-white">
                        {activeCard.admission_number}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-white/75 uppercase">
                        Track
                      </dt>
                      <dd className="mt-0.5 font-medium text-white">{activeCard.track}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-white/75 uppercase">
                        Cohort
                      </dt>
                      <dd className="mt-0.5 font-medium tabular-nums text-white">
                        {activeCard.year_of_study}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-3 text-xs">
                    <span className="font-mono text-white/85">
                      {activeCard.student_email}
                    </span>
                    <span className="rounded-sm bg-[#D2D43B] px-2 py-0.5 font-semibold text-[#202323]">
                      Session 2026 / 2027
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessNotice(null);
                    setShowForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#398FC9] hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Register another member</span>
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#58A75B] px-4 py-2 text-sm font-medium text-white hover:bg-[#48904b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    <span>Print Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#236A9F] px-4 py-2 text-sm font-medium text-white hover:bg-[#1b527c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download PNG</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
