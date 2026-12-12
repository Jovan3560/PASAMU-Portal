import React, { useState } from 'react';
import { GraduationCap, ShieldCheck, UserCheck, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ACADEMIC_TRACKS, type Track, type UserProfile, type UserRole, type YearOfStudy } from '../types/pasamu';

interface PortalAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (profile: UserProfile) => void;
}

const LOCAL_USERS_KEY = 'pasamu_demo_auth_users_v1';

interface LocalUserRecord {
  profile: UserProfile;
  password: string;
}

function loadLocalUsers(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? (JSON.parse(raw) as LocalUserRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUserRecord[]) {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

export function PortalAuthModal({
  isOpen,
  onClose,
  onAuthenticated,
}: PortalAuthModalProps) {
  const [roleTab, setRoleTab] = useState<UserRole>('student');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [track, setTrack] = useState<Track>('Urban and Regional Planning');

  const [admissionNumber, setAdmissionNumber] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('4th Year');

  const [staffPfNumber, setStaffPfNumber] = useState('');
  const [academicTitle, setAcademicTitle] = useState('Lecturer · Studio Master');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  function switchRole(nextRole: UserRole) {
    setRoleTab(nextRole);
    setFeedback(null);
  }

  function switchMode(nextMode: 'login' | 'register') {
    setAuthMode(nextMode);
    setFeedback(null);
  }

  function validateEmailForRole(rawEmail: string, role: UserRole): string | null {
    const lower = rawEmail.trim().toLowerCase();
    const basicEmailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!lower) {
      return role === 'student'
        ? 'Please enter your personal email address (e.g. example123@gmail.com).'
        : 'Please enter your Maseno University staff email address.';
    }
    if (role === 'student') {
      if (!basicEmailRegex.test(lower)) {
        return 'Please enter a valid personal email address (e.g. example123@gmail.com).';
      }
    } else {
      if (!lower.endsWith('@maseno.ac.ke') || lower.length <= '@maseno.ac.ke'.length) {
        return 'Lecturer accounts require an official @maseno.ac.ke staff email address.';
      }
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const normalizedEmail = email.trim().toLowerCase();
    const emailErr = validateEmailForRole(normalizedEmail, roleTab);
    if (emailErr) {
      setFeedback({ type: 'error', message: emailErr });
      return;
    }

    if (password.length < 6) {
      setFeedback({
        type: 'error',
        message: 'Password must be at least 6 characters long.',
      });
      return;
    }

    if (authMode === 'register') {
      if (!fullName.trim()) {
        setFeedback({ type: 'error', message: 'Full name is required.' });
        return;
      }
      if (roleTab === 'student' && !admissionNumber.trim()) {
        setFeedback({ type: 'error', message: 'Admission Number is required for students.' });
        return;
      }
      if (roleTab === 'lecturer' && (!staffPfNumber.trim() || !academicTitle.trim())) {
        setFeedback({
          type: 'error',
          message: 'Staff PF Number and Academic Title / Studio Role are required for lecturers.',
        });
        return;
      }
    }

    setSubmitting(true);

    try {
      if (supabase && isSupabaseConfigured) {
        if (authMode === 'register') {
          const profilePayload =
            roleTab === 'student'
              ? {
                  role: 'student' as const,
                  full_name: fullName.trim(),
                  email: normalizedEmail,
                  track,
                  admission_number: admissionNumber.trim().toUpperCase(),
                  year_of_study: yearOfStudy,
                  staff_pf_number: null,
                  academic_title: null,
                }
              : {
                  role: 'lecturer' as const,
                  full_name: fullName.trim(),
                  email: normalizedEmail,
                  track,
                  admission_number: null,
                  year_of_study: null,
                  staff_pf_number: staffPfNumber.trim().toUpperCase(),
                  academic_title: academicTitle.trim(),
                };

          const { data, error } = await supabase.auth.signUp({
            email: normalizedEmail,
            password,
            options: {
              data: profilePayload,
            },
          });

          if (error) throw error;

          if (data.user) {
            const newProfile: UserProfile = {
              id: data.user.id,
              ...profilePayload,
            };

            const { error: profileError } = await supabase
              .from('profiles')
              .upsert([newProfile], { onConflict: 'id' });

            if (profileError) {
              console.warn('Profile upsert notice:', profileError.message);
            }

            if (data.session) {
              onAuthenticated(newProfile);
              onClose();
            } else {
              setFeedback({
                type: 'info',
                message:
                  'Registration received. Check your email to confirm your account before signing in.',
              });
            }
          }
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });

          if (error) throw error;
          if (!data.user) throw new Error('No user returned from sign in.');

          const { data: profileData, error: profileErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.user.id)
            .maybeSingle();

          if (profileErr) throw profileErr;

          const meta = (data.user.user_metadata ?? {}) as Partial<UserProfile>;
          const resolvedProfile: UserProfile = (profileData as UserProfile | null) ?? {
            id: data.user.id,
            role: (meta.role as UserRole) ?? roleTab,
            full_name: meta.full_name ?? normalizedEmail.split('@')[0],
            email: normalizedEmail,
            track: (meta.track as Track) ?? 'Urban and Regional Planning',
            admission_number: meta.admission_number ?? null,
            year_of_study: meta.year_of_study ?? null,
            staff_pf_number: meta.staff_pf_number ?? null,
            academic_title: meta.academic_title ?? null,
          };

          if (resolvedProfile.role !== roleTab) {
            setFeedback({
              type: 'error',
              message: `This account is registered under the ${resolvedProfile.role.toUpperCase()} portal. Switch tabs to sign in.`,
            });
            await supabase.auth.signOut();
            return;
          }

          onAuthenticated(resolvedProfile);
          onClose();
        }
        return;
      }

      const users = loadLocalUsers();

      if (authMode === 'register') {
        const existing = users.find((u) => u.profile.email === normalizedEmail);
        if (existing) {
          setFeedback({
            type: 'error',
            message: 'An account with this email already exists in this browser session.',
          });
          return;
        }

        const newProfile: UserProfile = {
          id: `local-${roleTab}-${Date.now()}`,
          role: roleTab,
          full_name: fullName.trim(),
          email: normalizedEmail,
          track,
          admission_number: roleTab === 'student' ? admissionNumber.trim().toUpperCase() : null,
          year_of_study: roleTab === 'student' ? yearOfStudy : null,
          staff_pf_number: roleTab === 'lecturer' ? staffPfNumber.trim().toUpperCase() : null,
          academic_title: roleTab === 'lecturer' ? academicTitle.trim() : null,
          created_at: new Date().toISOString(),
        };

        saveLocalUsers([...users, { profile: newProfile, password }]);
        onAuthenticated(newProfile);
        onClose();
      } else {
        const matched = users.find(
          (u) => u.profile.email === normalizedEmail && u.password === password
        );

        if (matched) {
          if (matched.profile.role !== roleTab) {
            setFeedback({
              type: 'error',
              message: `This email belongs to the ${matched.profile.role.toUpperCase()} portal tab.`,
            });
            return;
          }
          onAuthenticated(matched.profile);
          onClose();
          return;
        }

        const fallbackProfile: UserProfile =
          roleTab === 'lecturer'
            ? {
                id: `demo-lecturer-${normalizedEmail}`,
                role: 'lecturer',
                full_name: 'Dr. Tobias Omondi Onyango',
                email: normalizedEmail,
                track: 'Urban and Regional Planning',
                staff_pf_number: 'MSU/PF/1084',
                academic_title: 'Senior Lecturer · Urban Design & Spatial Lab Coordinator',
              }
            : {
                id: `demo-student-${normalizedEmail}`,
                role: 'student',
                full_name: 'Faith Chebet Korir',
                email: normalizedEmail,
                track: 'Urban and Regional Planning',
                admission_number: 'URP/00019/022',
                year_of_study: '4th Year',
              };

        onAuthenticated(fallbackProfile);
        onClose();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Authentication failed. Verify your credentials and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202323]/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="portal-auth-title"
              className="font-display text-xl font-bold text-[#202323]"
            >
              PASAMU Portal Sign In
            </h2>
            <p className="text-xs text-slate-600">
              Maseno University Dual-Role Studio &amp; Academic Access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portal sign in"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Role Tab Switcher: Student vs Lecturer */}
          <div
            role="tablist"
            aria-label="Select portal role"
            className="grid grid-cols-2 gap-2 rounded-lg bg-[#F4F5F2] p-1 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'student'}
              onClick={() => switchRole('student')}
              className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                roleTab === 'student'
                  ? 'bg-[#58A75B] text-white shadow-xs'
                  : 'text-[#202323] hover:bg-white/70'
              }`}
            >
              <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Student Portal</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'lecturer'}
              onClick={() => switchRole('lecturer')}
              className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9] ${
                roleTab === 'lecturer'
                  ? 'bg-[#D2D43B] text-[#202323] shadow-xs'
                  : 'text-[#202323] hover:bg-white/70'
              }`}
            >
              <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lecturer Portal</span>
            </button>
          </div>

          {/* Sign In / Register Switch */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`pb-1 transition-colors ${
                  authMode === 'login'
                    ? 'border-b-2 border-[#398FC9] text-[#236A9F]'
                    : 'text-slate-500 hover:text-[#202323]'
                }`}
              >
                {roleTab === 'student' ? 'Student Login' : 'Lecturer Login'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`pb-1 transition-colors ${
                  authMode === 'register'
                    ? 'border-b-2 border-[#398FC9] text-[#236A9F]'
                    : 'text-slate-500 hover:text-[#202323]'
                }`}
              >
                {roleTab === 'student' ? 'Student Register' : 'Lecturer Register'}
              </button>
            </div>

            <span className="font-mono text-[11px] text-[#398FC9]">
              {roleTab === 'student' ? 'Personal Email' : '@maseno.ac.ke'}
            </span>
          </div>

          {feedback && (
            <div
              role="alert"
              className={`flex items-start gap-2 rounded-md border px-4 py-3 text-sm ${
                feedback.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-[#58A75B]/40 bg-[#58A75B]/10 text-[#202323]'
              }`}
            >
              {feedback.type === 'info' && (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#58A75B]" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-semibold text-[#202323]"
                >
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    roleTab === 'lecturer'
                      ? 'e.g. Dr. Tobias Omondi Onyango'
                      : 'e.g. Faith Chebet Korir'
                  }
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#202323]"
              >
                {roleTab === 'student' ? 'Personal Email' : 'Staff Email'}
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  roleTab === 'student'
                    ? 'example123@gmail.com'
                    : 'name@maseno.ac.ke'
                }
                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              />
            </div>

            {authMode === 'register' && roleTab === 'student' && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-adm"
                      className="block text-xs font-semibold text-[#202323]"
                    >
                      Admission Number
                    </label>
                    <input
                      id="auth-adm"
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
                      htmlFor="auth-year"
                      className="block text-xs font-semibold text-[#202323]"
                    >
                      Year of Study
                    </label>
                    <select
                      id="auth-year"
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

                <div>
                  <label
                    htmlFor="auth-student-track"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Academic Track
                  </label>
                  <select
                    id="auth-student-track"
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
              </>
            )}

            {authMode === 'register' && roleTab === 'lecturer' && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-pf"
                      className="block text-xs font-semibold text-[#202323]"
                    >
                      Staff PF Number
                    </label>
                    <input
                      id="auth-pf"
                      type="text"
                      required
                      value={staffPfNumber}
                      onChange={(e) => setStaffPfNumber(e.target.value)}
                      placeholder="e.g. MSU/PF/1084"
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-mono text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-dept-track"
                      className="block text-xs font-semibold text-[#202323]"
                    >
                      Department Track
                    </label>
                    <select
                      id="auth-dept-track"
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
                </div>

                <div>
                  <label
                    htmlFor="auth-title"
                    className="block text-xs font-semibold text-[#202323]"
                  >
                    Academic Title / Studio Role
                  </label>
                  <input
                    id="auth-title"
                    type="text"
                    required
                    value={academicTitle}
                    onChange={(e) => setAcademicTitle(e.target.value)}
                    placeholder="e.g. Senior Lecturer · Studio Coordinator"
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[#202323]"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-[#202323] focus:border-[#398FC9] focus:outline-none focus:ring-2 focus:ring-[#398FC9]/25"
              />
            </div>

            {!isSupabaseConfigured && (
              <p className="rounded-md bg-[#F4F5F2] px-3 py-2 text-xs text-[#202323] border border-[#D2D43B]">
                {roleTab === 'student' ? (
                  <>
                    Preview mode: signing in with any valid personal email (e.g.{' '}
                    <span className="font-mono font-semibold">example123@gmail.com</span>) activates a local student session.
                  </>
                ) : (
                  <>
                    Preview mode: signing in with any valid{' '}
                    <span className="font-mono font-semibold">@maseno.ac.ke</span> email activates a local lecturer session.
                  </>
                )}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#202323] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#236A9F] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1b527c] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#398FC9]"
              >
                {submitting
                  ? 'Authenticating...'
                  : authMode === 'login'
                  ? `Sign In as ${roleTab === 'lecturer' ? 'Lecturer' : 'Student'}`
                  : `Register ${roleTab === 'lecturer' ? 'Lecturer' : 'Student'}`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
