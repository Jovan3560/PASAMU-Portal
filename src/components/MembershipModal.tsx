import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Printer,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ACADEMIC_TRACKS,
  type DigitalMember,
  type MembershipAction,
  type Track,
  type YearOfStudy,
} from '../types/pasamu';
import { PASAMU_LOGO_URL, PasamuEmblem } from './PasamuEmblem';

interface MembershipModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedMember: DigitalMember | null;
  onMemberRegistered: (member: DigitalMember) => void;
}

const PERSONAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MEMBERSHIP_FEES: Record<MembershipAction, number> = {
  'New Registration': 300,
  'Semester Renewal': 50,
};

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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function MembershipModal({
  isOpen,
  onClose,
  savedMember,
  onMemberRegistered,
}: MembershipModalProps) {
  const [showForm, setShowForm] = useState<boolean>(!savedMember);
  const [membershipAction, setMembershipAction] =
    useState<MembershipAction>('New Registration');
  const [existingIdInput, setExistingIdInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [track, setTrack] = useState<Track>('Urban and Regional Planning');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('3rd Year');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const activeCard = savedMember;
  const selectedFee = MEMBERSHIP_FEES[membershipAction];

  const cardAction: MembershipAction =
    activeCard?.membership_action === 'Semester Renewal'
      ? 'Semester Renewal'
      : 'New Registration';
  const cardFee = activeCard?.fee_amount_kes ?? MEMBERSHIP_FEES[cardAction];
  const cardFeeTierLabel = `${cardAction} — KES ${cardFee}/=`;
  const cardPaymentStatus =
    activeCard?.payment_status ??
    (activeCard?.payment_confirmed === false ? 'Pending' : 'Paid');
  const cardPaymentRef = activeCard?.payment_reference?.trim() || null;

  const matrix = useMemo(
    () => createVerificationMatrix(activeCard?.pasamu_id ?? 'PAS-2026-0000'),
    [activeCard?.pasamu_id]
  );

  if (!isOpen) return null;

  function openNewRegistrationForm() {
    setErrorMsg(null);
    setSuccessNotice(null);
    setMembershipAction('New Registration');
    setExistingIdInput('');
    setFullName('');
    setAdmissionNumber('');
    setStudentEmail('');
    setTrack('Urban and Regional Planning');
    setYearOfStudy('3rd Year');
    setPaymentReference('');
    setPaymentConfirmed(false);
    setShowForm(true);
  }

  function openRenewalForm(member: DigitalMember) {
    setErrorMsg(null);
    setSuccessNotice(null);
    setMembershipAction('Semester Renewal');
    setExistingIdInput(member.pasamu_id);
    setFullName(member.full_name);
    setAdmissionNumber(member.admission_number);
    setStudentEmail(member.student_email);
    setTrack(member.track);
    setYearOfStudy(member.year_of_study);
    setPaymentReference('');
    setPaymentConfirmed(false);
    setShowForm(true);
  }

  function handleActionChange(nextAction: MembershipAction) {
    setMembershipAction(nextAction);
    setErrorMsg(null);
    if (
      nextAction === 'Semester Renewal' &&
      savedMember &&
      !fullName.trim() &&
      !admissionNumber.trim()
    ) {
      setExistingIdInput(savedMember.pasamu_id);
      setFullName(savedMember.full_name);
      setAdmissionNumber(savedMember.admission_number);
      setStudentEmail(savedMember.student_email);
      setTrack(savedMember.track);
      setYearOfStudy(savedMember.year_of_study);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessNotice(null);

    const trimmedName = fullName.trim();
    const trimmedAdm = admissionNumber.trim().toUpperCase();
    const trimmedEmail = studentEmail.trim().toLowerCase();
    const trimmedRef = paymentReference.trim().toUpperCase();
    const trimmedExistingId = existingIdInput.trim().toUpperCase();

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

    if (!paymentConfirmed) {
      setErrorMsg(
        `Please confirm payment of KES ${selectedFee}/= (${membershipAction}) before issuing or renewing your digital membership ID.`
      );
      return;
    }

    const resolvedId =
      membershipAction === 'Semester Renewal' && trimmedExistingId
        ? trimmedExistingId
        : generatePasamuId();

    const newMember: DigitalMember = {
      full_name: trimmedName,
      admission_number: trimmedAdm,
      student_email: trimmedEmail,
      track,
      year_of_study: yearOfStudy,
      pasamu_id: resolvedId,
      membership_action: membershipAction,
      fee_amount_kes: selectedFee,
      payment_reference: trimmedRef || null,
      payment_confirmed: true,
      payment_status: 'Paid',
    };

    setSubmitting(true);

    try {
      if (supabase && isSupabaseConfigured) {
        const isRenewalWithExistingId =
          membershipAction === 'Semester Renewal' && Boolean(trimmedExistingId);

        const { error } = isRenewalWithExistingId
          ? await supabase
              .from('members')
              .upsert([newMember], { onConflict: 'pasamu_id' })
          : await supabase.from('members').insert([newMember]);

        if (error) {
          const msg = error.message.toLowerCase();
          const isSchemaMismatch =
            msg.includes('column') ||
            msg.includes('membership_action') ||
            msg.includes('fee_amount_kes') ||
            msg.includes('payment_');

          if (isSchemaMismatch) {
            const baseRecord = {
              full_name: newMember.full_name,
              admission_number: newMember.admission_number,
              student_email: newMember.student_email,
              track: newMember.track,
              year_of_study: newMember.year_of_study,
              pasamu_id: newMember.pasamu_id,
            };
            const { error: fallbackError } = isRenewalWithExistingId
              ? await supabase
                  .from('members')
                  .upsert([baseRecord], { onConflict: 'pasamu_id' })
              : await supabase.from('members').insert([baseRecord]);

            if (fallbackError) throw fallbackError;
          } else {
            throw error;
          }
        }
      }

      onMemberRegistered(newMember);
      setShowForm(false);
      setSuccessNotice(
        membershipAction === 'Semester Renewal'
          ? `Semester renewal confirmed (KES ${selectedFee}/=). PASAMU ID ${resolvedId} is active for the current session.`
          : `Membership verified (KES ${selectedFee}/=). Issued PASAMU ID ${resolvedId}.`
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
    const height = 660;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background Deep Blue
    ctx.fillStyle = '#236A9F';
    ctx.fillRect(0, 0, width, height);

    // Subtle architectural grid lines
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
      ctx.drawImage(emblemImg, width - 310, height - 300, 270, 270);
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
    ctx.moveTo(56, 148);
    ctx.lineTo(width - 56, 148);
    ctx.stroke();

    // PASAMU ID Label & Value
    ctx.fillStyle = '#D2D43B';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('DIGITAL MEMBERSHIP ID', 56, 196);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.pasamu_id, 56, 246);

    // Student Full Name
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MEMBER NAME', 56, 306);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(activeCard.full_name, 56, 344);

    // Metadata Columns
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ADMISSION NO.', 56, 412);
    ctx.fillText('DISCIPLINE TRACK', 310, 412);
    ctx.fillText('COHORT', 690, 412);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.admission_number, 56, 446);
    ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(activeCard.track, 310, 446);
    ctx.fillText(activeCard.year_of_study, 690, 446);

    // Fee Tier & Payment Status strip
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(56, 482);
    ctx.lineTo(width - 56, 482);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MEMBERSHIP FEE TIER', 56, 514);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(cardFeeTierLabel, 56, 544);

    // Payment Status Badge
    const statusText = cardPaymentRef
      ? `${cardPaymentStatus.toUpperCase()} · REF ${cardPaymentRef}`
      : `${cardPaymentStatus.toUpperCase()} · VERIFIED`;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    const badgeWidth = Math.min(400, ctx.measureText(statusText).width + 32);
    const badgeX = width - 56 - badgeWidth;
    const badgeY = 506;
    ctx.fillStyle = '#58A75B';
    drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, 38, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(statusText, badgeX + 16, badgeY + 25);

    // Email & Footer
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(56, 574);
    ctx.lineTo(width - 56, 574);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '400 17px "JetBrains Mono", monospace';
    ctx.fillText(activeCard.student_email, 56, 616);

    ctx.fillStyle = '#D2D43B';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VALID 2026 / 2027 ACADEMIC SESSION', width - 385, 616);

    // Verification Matrix Seal on right
    const sealX = width - 206;
    const sealY = 184;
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
                ? 'PASAMU Digital Membership'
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

        <div className="p-6 space-y-5">
          {/* Fee Schedule Banner */}
          <div className="rounded-xl border border-[#236A9F]/20 bg-[#F4F5F2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#236A9F]" aria-hidden="true" />
                <h3 className="text-xs font-bold tracking-wider text-[#202323] uppercase">
                  Official PASAMU Membership Fee Schedule
                </h3>
              </div>
              <span className="rounded-sm bg-[#236A9F]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#236A9F]">
                KES Currency
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#202323]">
                    New Member Registration Fee
                  </p>
                  <p className="text-[11px] text-slate-600">One-time registration</p>
                </div>
                <span className="shrink-0 rounded-md bg-[#236A9F] px-2.5 py-1 font-mono text-xs font-bold text-white">
                  KES 300/=
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#202323]">
                    Semester Renewal Fee
                  </p>
                  <p className="text-[11px] text-slate-600">Payable per semester</p>
                </div>
                <span className="shrink-0 rounded-md bg-[#58A75B] px-2.5 py-1 font-mono text-xs font-bold text-white">
                  KES 50/=
                </span>
              </div>
            </div>
          </div>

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

              {/* Membership Action Selector */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-[#202323]">
                    Membership Action
                  </span>
                  <span className="rounded-md bg-[#D2D43B]/35 px-2.5 py-1 font-mono text-xs font-bold text-[#202323]">
                    Amount Due: KES {selectedFee}/=
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Membership Action"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={membershipAction === 'New Registration'}
                    onClick={() => handleActionChange('New Registration')}
                    className={`flex items-start justify-between rounded-lg border px-4 py-3 text-left transition ${
                      membershipAction === 'New Registration'
                        ? 'border-[#236A9F] bg-[#236A9F]/8 ring-2 ring-[#236A9F]/20'
                        : 'border-slate-300 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-[#202323]">
                        New Registration (KES 300/=)
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        One-time registration &amp; new PASAMU ID
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${
                        membershipAction === 'New Registration'
                          ? 'border-[#236A9F] bg-[#236A9F]'
                          : 'border-slate-300 bg-white'
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={membershipAction === 'Semester Renewal'}
                    onClick={() => handleActionChange('Semester Renewal')}
                    className={`flex items-start justify-between rounded-lg border px-4 py-3 text-left transition ${
                      membershipAction === 'Semester Renewal'
                        ? 'border-[#236A9F] bg-[#236A9F]/8 ring-2 ring-[#236A9F]/20'
                        : 'border-slate-300 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-[#202323]">
                        Semester Renewal (KES 50/=)
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Active semester renewal for existing members
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${
                        membershipAction === 'Semester Renewal'
                          ? 'border-[#236A9F] bg-[#236A9F]'
                          : 'border-slate-300 bg-white'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {membershipAction === 'Semester Renewal' && (
                <div>
                  <label
                    htmlFor="mem-existing-id"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Existing PASAMU ID (Optional — leave blank to issue a refreshed ID)
                  </label>
                  <input
                    id="mem-existing-id"
                    type="text"
                    value={existingIdInput}
                    onChange={(e) => setExistingIdInput(e.target.value)}
                    placeholder="e.g. PAS-2026-4821"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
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
                  </select>
                </div>
              </div>

              {/* Payment Reference & Confirmation */}
              <div className="rounded-lg border border-slate-200 bg-[#F4F5F2]/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#202323]">
                    Payment Verification — {membershipAction}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#236A9F]">
                    Fee Due: KES {selectedFee}/=
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="mem-payment-ref"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    M-Pesa Transaction Code / Payment Reference{' '}
                    <span className="font-normal text-slate-500">(Optional)</span>
                  </label>
                  <input
                    id="mem-payment-ref"
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. QK89X21L9P"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm uppercase text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>

                <label
                  htmlFor="mem-payment-confirm"
                  className="flex items-start gap-2.5 cursor-pointer select-none pt-1"
                >
                  <input
                    id="mem-payment-confirm"
                    type="checkbox"
                    checked={paymentConfirmed}
                    onChange={(e) => setPaymentConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#236A9F] focus:ring-[#398FC9]"
                  />
                  <span className="text-xs leading-relaxed text-[#202323]">
                    I confirm payment of{' '}
                    <strong className="font-mono text-[#236A9F]">
                      KES {selectedFee}/=
                    </strong>{' '}
                    ({membershipAction === 'New Registration'
                      ? 'One-time new member registration'
                      : 'Semester renewal fee'}
                    ) prior to issuing or renewing this verified digital membership ID.
                  </span>
                </label>
              </div>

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
                    {submitting
                      ? membershipAction === 'Semester Renewal'
                        ? 'Renewing ID...'
                        : 'Generating ID...'
                      : membershipAction === 'Semester Renewal'
                      ? `Renew Digital ID (KES ${selectedFee}/=)`
                      : `Generate Digital ID (KES ${selectedFee}/=)`}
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

                <div className="relative p-6 sm:p-7 space-y-5">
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

                  {/* Fee Tier Paid & Payment Status Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/20 pt-4">
                    <div>
                      <p className="text-[11px] text-white/75 uppercase">
                        Membership Fee Tier
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                        {cardFeeTierLabel}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {cardPaymentRef && (
                        <span className="rounded-sm bg-white/15 px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                          Ref: {cardPaymentRef}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 rounded-sm bg-[#58A75B] px-2.5 py-1 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{cardPaymentStatus}</span>
                      </span>
                    </div>
                  </div>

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
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => openRenewalForm(activeCard)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#58A75B] hover:underline"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Renew Semester (KES 50/=)</span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewRegistrationForm}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#398FC9] hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Register another member</span>
                  </button>
                </div>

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
