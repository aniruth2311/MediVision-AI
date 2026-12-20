import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Lock,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface ApprovedProfessional {
  uid: string;
  displayName: string;
  specialty: string;
  institution: string;
  yearsExperience?: number;
}

interface ConsultationListItem {
  id: string;
  patientUid: string;
  patientName: string;
  doctorUid: string;
  doctorName: string;
  doctorSpecialty: string;
  reason: string;
  status: 'requested' | 'accepted' | 'declined' | 'closed';
  consentGranted: boolean;
  sharedScopes: string[];
  declineReason?: string;
  messageCount: number;
  unreadCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

interface ConsultationMessage {
  id: string;
  consultationId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'USER' | 'HEALTHCARE_PROFESSIONAL';
  body: string;
  createdAt: string;
  readByUids: string[];
}

const SCOPE_OPTIONS = [
  { key: 'profile', label: 'Health Profile (height, weight, allergies, conditions)' },
  { key: 'assessments', label: 'Saved Risk Assessments' },
  { key: 'preventive', label: 'Saved Preventive Care Plans' },
  { key: 'exercises', label: 'Saved Exercises' },
  { key: 'nutrition', label: 'Saved Dietary Plans' },
];

interface ConsentedPreventivePlan {
  id: string;
  plan: { title: string; countryLabel: string; summary: string; recommendations: { id: string; service: string }[] };
  professionalNotes?: { id: string; authorName: string; note: string; createdAt: string }[];
  updatedAt: string;
}

interface ConsultationChatModuleProps {
  onNavigate?: (path: string) => void;
}

export function ConsultationChatModule({ onNavigate }: ConsultationChatModuleProps) {
  const { user, token } = useAuth();
  const isPatient = user?.role === 'USER';
  const isDoctor = user?.role === 'HEALTHCARE_PROFESSIONAL';
  const isAdmin = user?.role === 'ADMIN';

  const [professionals, setProfessionals] = useState<ApprovedProfessional[]>([]);
  const [searchSpecialty, setSearchSpecialty] = useState('');
  const [consultations, setConsultations] = useState<ConsultationListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConsultation, setActiveConsultation] = useState<ConsultationListItem | null>(null);
  const [messages, setMessages] = useState<ConsultationMessage[]>([]);
  const [sharedRecords, setSharedRecords] = useState<Record<string, unknown> | null>(null);
  const [sharedPreventive, setSharedPreventive] = useState<ConsentedPreventivePlan[]>([]);
  const [preventiveNoteDrafts, setPreventiveNoteDrafts] = useState<Record<string, string>>({});
  const [showShared, setShowShared] = useState(false);

  // Request consultation form state
  const [selectedDoctorUid, setSelectedDoctorUid] = useState('');
  const [reason, setReason] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);
  const [sharedScopes, setSharedScopes] = useState<string[]>(['profile', 'assessments', 'preventive']);

  // Messaging state
  const [messageInput, setMessageInput] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadConsultations = useCallback(async () => {
    if (!token || isAdmin) return;
    try {
      const res = await fetch('/api/consultations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const d = (await res.json()) as { consultations?: ConsultationListItem[] };
        setConsultations(d.consultations ?? []);
      }
    } catch {
      // Ignore transient error
    }
  }, [token, isAdmin]);

  const loadProfessionals = useCallback(
    async (query = '') => {
      if (!token || !isPatient) return;
      try {
        const res = await fetch(`/api/consultations/professionals?q=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const d = (await res.json()) as { professionals?: ApprovedProfessional[] };
          setProfessionals(d.professionals ?? []);
        }
      } catch {
        // Ignore transient error
      }
    },
    [token, isPatient],
  );

  const openThread = useCallback(
    async (id: string) => {
      if (!token) return;
      setSelectedId(id);
      setShowShared(false);
      setSharedRecords(null);
      setSharedPreventive([]);
      setError(null);
      try {
        const res = await fetch(`/api/consultations/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = (await res.json()) as {
          consultation?: ConsultationListItem;
          messages?: ConsultationMessage[];
          error?: string;
        };
        if (!res.ok) {
          setError(d.error || 'Could not load consultation thread.');
          return;
        }
        setActiveConsultation(d.consultation ?? null);
        setMessages(d.messages ?? []);
        await fetch(`/api/consultations/${encodeURIComponent(id)}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
        void loadConsultations();
      } catch {
        setError('Unable to load consultation messages.');
      }
    },
    [token, loadConsultations],
  );

  useEffect(() => {
    void loadConsultations();
    void loadProfessionals('');
  }, [loadConsultations, loadProfessionals]);

  if (isAdmin) {
    return (
      <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center space-y-4">
        <Lock className="mx-auto h-9 w-9 text-[#52437d]" />
        <h2 className="font-['Plus_Jakarta_Sans'] text-[19px] font-bold text-[#1f2c27]">
          Private Clinical Messaging Is Participant-Only
        </h2>
        <p className="mx-auto max-w-lg text-[14px] text-[#505e59]">
          To protect patient privacy, administrators cannot read clinical chat bodies. Review
          consultation governance metadata (status, consent flag, timestamps, message count) inside
          the Administrator Console.
        </p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/admin')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1e463a]"
          >
            <ShieldCheck className="h-4 w-4" />
            Open Consultation Governance Metadata
          </button>
        )}
      </div>
    );
  }

  const toggleScope = (scope: string) => {
    setSharedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const handleRequestConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setNotice(null);
    if (!selectedDoctorUid) {
      setError('Please select an approved healthcare professional.');
      return;
    }
    if (!consentGranted) {
      setError('Please confirm explicit consent before requesting a consultation.');
      return;
    }
    try {
      const res = await fetch('/api/consultations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          doctorUid: selectedDoctorUid,
          reason,
          consentGranted,
          sharedScopes,
        }),
      });
      const d = (await res.json()) as { consultation?: ConsultationListItem; error?: string };
      if (!res.ok || !d.consultation) {
        setError(d.error || 'Could not submit consultation request.');
        return;
      }
      setReason('');
      setConsentGranted(false);
      setNotice('Consultation request submitted. You can message once the clinician accepts.');
      await loadConsultations();
      await openThread(d.consultation.id);
    } catch {
      setError('Unable to reach the consultation service.');
    }
  };

  const handleAction = async (action: 'accept' | 'decline' | 'close') => {
    if (!token || !activeConsultation) return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/consultations/${encodeURIComponent(activeConsultation.id)}/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(action === 'decline' ? { reason: declineReason } : {}),
      });
      const d = (await res.json()) as { consultation?: ConsultationListItem; error?: string };
      if (!res.ok) {
        setError(d.error || `Could not ${action} consultation.`);
        return;
      }
      setNotice(`Consultation updated to ${d.consultation?.status}.`);
      setDeclineReason('');
      await loadConsultations();
      await openThread(activeConsultation.id);
    } catch {
      setError('Could not update consultation status.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeConsultation || !messageInput.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/consultations/${encodeURIComponent(activeConsultation.id)}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ body: messageInput.trim() }),
      });
      const d = (await res.json()) as { message?: ConsultationMessage; error?: string };
      if (!res.ok || !d.message) {
        setError(d.error || 'Could not send message.');
        return;
      }
      setMessageInput('');
      setMessages((prev) => [...prev, d.message!]);
      void loadConsultations();
    } catch {
      setError('Unable to send message right now.');
    } finally {
      setSending(false);
    }
  };

  const loadSharedRecords = async () => {
    if (!token || !activeConsultation) return;
    setShowShared((prev) => !prev);
    if (sharedRecords) return;
    try {
      const [recRes, prevRes] = await Promise.all([
        fetch(`/api/consultations/${encodeURIComponent(activeConsultation.id)}/shared-records`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        activeConsultation.sharedScopes.includes('preventive')
          ? fetch(`/api/consultations/${encodeURIComponent(activeConsultation.id)}/preventive`, {
              headers: { Authorization: `Bearer ${token}` },
            })
          : Promise.resolve(null),
      ]);
      if (recRes.ok) {
        const d = (await recRes.json()) as { records?: Record<string, unknown> };
        setSharedRecords(d.records ?? null);
      }
      if (prevRes && prevRes.ok) {
        const p = (await prevRes.json()) as { plans?: ConsentedPreventivePlan[] };
        setSharedPreventive(p.plans ?? []);
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleAddPreventiveNote = async (planId: string) => {
    if (!token || !activeConsultation) return;
    const draft = (preventiveNoteDrafts[planId] ?? '').trim();
    if (draft.length < 3) {
      setError('Please write at least 3 characters for a preventive care review note.');
      return;
    }
    setError(null);
    try {
      const res = await fetch(
        `/api/consultations/${encodeURIComponent(activeConsultation.id)}/preventive/${encodeURIComponent(planId)}/notes`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ note: draft }),
        },
      );
      const d = (await res.json()) as { plan?: ConsentedPreventivePlan; error?: string };
      if (!res.ok || !d.plan) {
        setError(d.error || 'Could not save preventive care note.');
        return;
      }
      setSharedPreventive((prev) => prev.map((item) => (item.id === planId ? d.plan! : item)));
      setPreventiveNoteDrafts((prev) => ({ ...prev, [planId]: '' }));
      setNotice('Preventive care review note added for the patient.');
    } catch {
      setError('Unable to save note right now.');
    }
  };

  const statusPill = (status: ConsultationListItem['status']) => {
    if (status === 'accepted') return 'bg-[#dcebe2] text-[#225444]';
    if (status === 'requested') return 'bg-[#f6efd9] text-[#6d5318]';
    if (status === 'declined') return 'bg-[#f6e4de] text-[#863f2a]';
    return 'bg-[#e6e3dc] text-[#4c5955]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c5d7e8] bg-[#e5eef6] px-5 py-4">
        <div className="flex items-start gap-3">
          <Stethoscope className="mt-0.5 h-5 w-5 text-[#2b567a] shrink-0" />
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f3e59]">
              {isDoctor ? 'Chat with Patients' : 'Chat with Doctor'}
            </h2>
            <p className="text-[12px] text-[#325777]">
              Private, consent-based messaging between patients and approved healthcare
              professionals. Clinical message contents are never visible to unrelated accounts or administrators.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#b9cfe3] bg-[#f4f8fc] px-2.5 py-1 text-[11px] font-semibold text-[#2b567a]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Participant-Only
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-4 py-2.5 text-[13px] text-[#833d26]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#b7d6c5] bg-[#e3f1e9] px-4 py-2.5 text-[13px] text-[#1f5140]">
          {notice}
        </div>
      )}

      {/* Patient Request Form */}
      {isPatient && (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
              Request a New Consultation
            </h3>
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64736e]" />
              <input
                type="text"
                value={searchSpecialty}
                onChange={(e) => {
                  setSearchSpecialty(e.target.value);
                  void loadProfessionals(e.target.value);
                }}
                placeholder="Search name or specialty..."
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] py-1.5 pl-8 pr-3 text-[12px]"
              />
            </div>
          </div>

          {professionals.length === 0 ? (
            <p className="rounded-xl border border-[#e0dcd2] bg-[#f2eee6] p-4 text-[13px] text-[#4d5b56]">
              No approved healthcare professionals are currently listed. Once an administrator
              approves a registered healthcare professional account, they will appear here for
              consultation requests.
            </p>
          ) : (
            <form onSubmit={handleRequestConsultation} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#4c5b56]">
                  Approved Healthcare Professional
                </label>
                <select
                  value={selectedDoctorUid}
                  onChange={(e) => setSelectedDoctorUid(e.target.value)}
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                >
                  <option value="">Select a professional...</option>
                  {professionals.map((pro) => (
                    <option key={pro.uid} value={pro.uid}>
                      {pro.displayName} — {pro.specialty} ({pro.institution})
                    </option>
                  ))}
                </select>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4c5b56]">
                    Reason for Consultation
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Summarize your non-emergency question or wellness goal..."
                    className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#4c5b56]">
                  Select Records to Share (Optional)
                </div>
                <div className="space-y-1.5">
                  {SCOPE_OPTIONS.map((opt) => (
                    <label key={opt.key} className="flex items-center gap-2 text-[12px] text-[#2f3e39]">
                      <input
                        type="checkbox"
                        checked={sharedScopes.includes(opt.key)}
                        onChange={() => toggleScope(opt.key)}
                        className="accent-[#285a4b]"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
                <label className="flex items-start gap-2 rounded-xl border border-[#d6d2c8] bg-[#f1ede4] p-2.5 text-[12px] text-[#2c3b36]">
                  <input
                    type="checkbox"
                    checked={consentGranted}
                    onChange={(e) => setConsentGranted(e.target.checked)}
                    className="mt-0.5 accent-[#285a4b]"
                  />
                  I consent to share the selected health context with this approved professional for educational consultation.
                </label>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#285a4b] py-2.5 text-[13px] font-semibold text-white hover:bg-[#1e463a]"
                >
                  Send Consultation Request
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Consultation List & Active Thread */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-4 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-4 space-y-2.5">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-[#51605b]">
            Consultation History ({consultations.length})
          </div>
          {consultations.length === 0 ? (
            <p className="text-[13px] text-[#5c6a65]">
              {isDoctor
                ? 'No consultation requests assigned to you yet.'
                : 'No consultations started yet.'}
            </p>
          ) : (
            consultations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void openThread(c.id)}
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  selectedId === c.id
                    ? 'border-[#285a4b] bg-[#e3efe8]'
                    : 'border-[#dedad1] bg-[#fbfaf6] hover:bg-[#efebe2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13px] text-[#1f2c27] truncate">
                    {isDoctor ? c.patientName : c.doctorName}
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${statusPill(c.status)}`}>
                    {c.status}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#5a6964] truncate">{c.reason}</div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#6a7873]">
                  <span>{c.messageCount} messages</span>
                  {c.unreadCount > 0 && (
                    <span className="rounded-md bg-[#285a4b] px-1.5 py-0.5 font-bold text-white">
                      {c.unreadCount} new
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </aside>

        <section className="lg:col-span-8 flex flex-col rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] min-h-[420px] overflow-hidden">
          {!activeConsultation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageCircle className="h-9 w-9 text-[#2b567a]" />
              <p className="mt-2 text-[14px] text-[#55635e]">
                Select a consultation on the left to view messages, consent status, and shared records.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dedad1] bg-[#efebe2] px-5 py-3.5">
                <div>
                  <div className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
                    {isDoctor ? activeConsultation.patientName : activeConsultation.doctorName}
                    <span className={`ml-2 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${statusPill(activeConsultation.status)}`}>
                      {activeConsultation.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#53625d]">
                    Shared scopes: {activeConsultation.sharedScopes.join(', ') || 'None'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isDoctor && (
                    <button
                      type="button"
                      onClick={() => void loadSharedRecords()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#c5d7e8] bg-[#e5eef6] px-2.5 py-1.5 text-[11px] font-semibold text-[#234d70]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {showShared ? 'Hide Shared Records' : 'View Shared Records'}
                    </button>
                  )}
                  {isDoctor && activeConsultation.status === 'requested' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleAction('accept')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#285a4b] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAction('decline')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#9a462c] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Decline
                      </button>
                    </>
                  )}
                  {activeConsultation.status === 'accepted' && (
                    <button
                      type="button"
                      onClick={() => void handleAction('close')}
                      className="rounded-lg border border-[#cbc7bd] bg-[#f8f5ef] px-2.5 py-1.5 text-[11px] font-semibold text-[#3c4b46]"
                    >
                      Close Consultation
                    </button>
                  )}
                </div>
              </div>

              {isDoctor && showShared && (sharedRecords || sharedPreventive.length > 0) && (
                <div className="border-b border-[#d4dce5] bg-[#eef4f9] p-4 text-[12px] text-[#223f59] max-h-72 overflow-y-auto space-y-3">
                  {sharedPreventive.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-bold">Consented Preventive Care Plans</div>
                      {sharedPreventive.map((sp) => (
                        <div key={sp.id} className="rounded-xl border border-[#c5d7e8] bg-[#f8fbfe] p-3 space-y-2">
                          <div className="font-semibold">{sp.plan.title} ({sp.plan.countryLabel})</div>
                          <p className="text-[11px] text-[#3a5c78]">{sp.plan.summary}</p>
                          {(sp.professionalNotes ?? []).length > 0 && (
                            <div className="space-y-1">
                              {sp.professionalNotes!.map((n) => (
                                <div key={n.id} className="rounded bg-[#e5eef6] px-2 py-1 text-[11px]">
                                  <strong>{n.authorName}:</strong> {n.note}
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={preventiveNoteDrafts[sp.id] ?? ''}
                              onChange={(e) =>
                                setPreventiveNoteDrafts((prev) => ({ ...prev, [sp.id]: e.target.value }))
                              }
                              placeholder="Add preventive guidance note for patient..."
                              className="flex-1 rounded-lg border border-[#c5d7e8] bg-white px-2.5 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddPreventiveNote(sp.id)}
                              className="rounded-lg bg-[#285a4b] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Save Note
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {sharedRecords && (
                    <div>
                      <div className="font-bold mb-1">Patient-Consented Shared Records</div>
                      <pre className="whitespace-pre-wrap font-['IBM_Plex_Mono'] text-[11px]">
                        {JSON.stringify(sharedRecords, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="rounded-xl border border-[#e0dcd2] bg-[#f1ede4] px-3.5 py-2.5 text-[12px] text-[#45534e]">
                  <strong>Initial reason:</strong> {activeConsultation.reason}
                </div>
                {messages.map((m) => {
                  const mine = m.senderUid === user?.uid;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[13px] ${
                          mine
                            ? 'bg-[#285a4b] text-[#f8f6f1]'
                            : 'border border-[#dcd8ce] bg-[#fbfaf6] text-[#1f2c27]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold ${mine ? 'text-[#cbe3d7]' : 'text-[#5b6964]'}`}>
                          {m.senderName} · {m.senderRole === 'HEALTHCARE_PROFESSIONAL' ? 'Clinician' : 'Patient'}
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap">{m.body}</p>
                        <div className={`mt-1 text-[10px] ${mine ? 'text-[#b7d6c6]' : 'text-[#73807c]'}`}>
                          {new Date(m.createdAt).toLocaleString()}
                          {mine && m.readByUids.length > 1 ? ' · Read' : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeConsultation.status === 'accepted' ? (
                <form
                  onSubmit={handleSendMessage}
                  className="flex items-center gap-2 border-t border-[#dedad1] bg-[#efebe2] p-3"
                >
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3.5 py-2 text-[13px]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              ) : (
                <div className="border-t border-[#dedad1] bg-[#efebe2] px-4 py-2.5 text-[12px] text-[#55635e]">
                  {activeConsultation.status === 'requested'
                    ? 'Messaging opens once the healthcare professional accepts this request.'
                    : `This consultation is ${activeConsultation.status}. Messaging is closed.`}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
