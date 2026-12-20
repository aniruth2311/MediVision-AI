import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
  LineChart,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  Dumbbell,
  FileText,
  HeartPulse,
  KeyRound,
  MessageSquareHeart,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCircle2,
  UserPlus,
  UserX,
  Users,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ModuleWorkspace } from '../ModuleWorkspace';
import {
  ALL_PERMISSIONS,
  ROLE_PORTALS,
  type AuthSessionUser,
  type PermissionKey,
  type UserRole,
} from '../../lib/authTypes';
import { PasswordInput } from '../../components/PasswordInput';
import { AdminMlManager } from '../../components/AdminMlManager';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  target?: string;
  module: string;
  details: string;
}

interface ConsultationGovernanceItem {
  id: string;
  patientUid: string;
  doctorUid: string;
  doctorSpecialty: string;
  status: string;
  consentGranted: boolean;
  sharedScopes: string[];
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

type AdminTab = 'overview' | 'users' | 'audit' | 'governance' | 'datasets';

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const { token, user: currentUser } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AuthSessionUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditRole, setAuditRole] = useState('ALL');
  const [auditAction, setAuditAction] = useState('ALL');
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [consultationsMeta, setConsultationsMeta] = useState<ConsultationGovernanceItem[]>([]);
  const [liveDailyTrends, setLiveDailyTrends] = useState<
    { date: string; pageViews: number; uniqueVisitors: number; logins: number }[]
  >([]);
  const [liveTrafficKpis, setLiveTrafficKpis] = useState<{
    uniqueVisitors: number;
    pageViews: number;
    dau: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Create user form state
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('USER');

  // Edit / permissions / reject / delete states
  const [expandedUserUid, setExpandedUserUid] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<AuthSessionUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('USER');
  const [rejectingUid, setRejectingUid] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token],
  );

  const loadAudit = useCallback(
    async (page = auditPage, q = auditQuery, role = auditRole, action = auditAction) => {
      if (!token) return;
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (q.trim()) params.set('q', q.trim());
      if (role && role !== 'ALL') params.set('role', role);
      if (action && action !== 'ALL') params.set('action', action);
      const aRes = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (aRes.ok) {
        const aData = (await aRes.json()) as {
          logs: AuditLogEntry[];
          total?: number;
          page?: number;
          totalPages?: number;
          availableActions?: string[];
        };
        setAuditLogs(aData.logs ?? []);
        setAuditTotal(aData.total ?? (aData.logs?.length ?? 0));
        setAuditPage(aData.page ?? 1);
        setAuditTotalPages(aData.totalPages ?? 1);
        if (aData.availableActions) setAvailableActions(aData.availableActions);
      }
    },
    [token, auditPage, auditQuery, auditRole, auditAction],
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [uRes, cRes, anRes] = await Promise.all([
        fetch('/api/admin/users', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/consultations', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/analytics?range=30d', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (uRes.ok) {
        const uData = (await uRes.json()) as { users: AuthSessionUser[] };
        setUsers(uData.users ?? []);
      }
      if (cRes.ok) {
        const cData = (await cRes.json()) as { consultations: ConsultationGovernanceItem[] };
        setConsultationsMeta(cData.consultations ?? []);
      }
      if (anRes.ok) {
        const anData = (await anRes.json()) as {
          platform?: {
            dailyTrends: { date: string; pageViews: number; uniqueVisitors: number; logins: number }[];
            traffic: { uniqueVisitors: number; pageViews: number; dau: number };
          };
        };
        if (anData.platform) {
          setLiveDailyTrends(anData.platform.dailyTrends ?? []);
          setLiveTrafficKpis({
            uniqueVisitors: anData.platform.traffic.uniqueVisitors,
            pageViews: anData.platform.traffic.pageViews,
            dau: anData.platform.traffic.dau,
          });
        }
      }
      await loadAudit(1, auditQuery, auditRole, auditAction);
    } catch {
      setBanner({ kind: 'err', text: 'Failed to load administrator records.' });
    } finally {
      setLoading(false);
    }
  }, [token, loadAudit, auditQuery, auditRole, auditAction]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        displayName: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showNotice('err', data.error || 'Could not create account.');
      return;
    }
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('USER');
    setShowCreate(false);
    showNotice('ok', 'Account created and logged.');
    await loadAll();
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const res = await fetch(`/api/admin/users/${editingUser.uid}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ displayName: editName.trim(), role: editRole }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showNotice('err', data.error || 'Failed to update account.');
      return;
    }
    setEditingUser(null);
    showNotice('ok', 'Account details updated.');
    await loadAll();
  };

  const runAction = async (
    url: string,
    method: 'POST' | 'DELETE',
    okMsg: string,
    body?: Record<string, unknown>,
  ) => {
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      showNotice('err', data.error || 'Action failed.');
      return;
    }
    showNotice('ok', okMsg);
    await loadAll();
  };

  const togglePermission = async (uid: string, permission: PermissionKey, grant: boolean) => {
    await runAction(
      `/api/admin/users/${uid}/permissions`,
      'POST',
      `Permission ${grant ? 'granted' : 'revoked'}.`,
      { permission, grant },
    );
  };

  const exportAuditCsv = () => {
    const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Module', 'Target', 'Details'];
    const rows = auditLogs.map((l) =>
      [l.timestamp, l.actorEmail, l.actorRole, l.action, l.module, l.target ?? '', l.details]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medivision-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingCount = users.filter((u) => u.status === 'pending_approval').length;
  const suspendedCount = users.filter((u) => u.status === 'suspended').length;
  const professionalCount = users.filter((u) => u.role === 'HEALTHCARE_PROFESSIONAL').length;

  const statusBadge = (status: AuthSessionUser['status']) => {
    if (status === 'active') return 'bg-[#dcebe2] text-[#225444] border-[#bad6c5]';
    if (status === 'pending_approval') return 'bg-[#f4ebd4] text-[#7b5d1f] border-[#e2cf9e]';
    if (status === 'suspended') return 'bg-[#f6e4de] text-[#863f2a] border-[#e4c0b4]';
    return 'bg-[#e8e5e0] text-[#57544f] border-[#d3cfc7]';
  };

  return (
    <ModuleWorkspace
      currentPath="/dashboard/admin"
      title="Administrator Console"
      subtitle="Account governance, professional approvals, permissions, audit logs, and dataset registry"
      onNavigate={onNavigate}
    >
      {banner && (
        <div
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[14px] ${
            banner.kind === 'ok'
              ? 'border-[#b9d6c6] bg-[#e2efe7] text-[#215243]'
              : 'border-[#e4bfb3] bg-[#f6e5df] text-[#7e3b25]'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss notice">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[#d9d5cc] pb-3">
        {[
          { id: 'overview' as AdminTab, label: 'Overview', icon: ShieldCheck },
          { id: 'users' as AdminTab, label: `Users & Approvals (${users.length})`, icon: Users },
          { id: 'audit' as AdminTab, label: `Audit Logs (${auditTotal})`, icon: FileText },
          { id: 'governance' as AdminTab, label: `Consultations (${consultationsMeta.length})`, icon: ShieldAlert },
          { id: 'datasets' as AdminTab, label: 'Datasets & Models', icon: Database },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-[#285a4b] text-[#f7f5f0]'
                  : 'border border-[#d5d1c8] bg-[#f7f4ed] text-[#33423d] hover:bg-[#e9e5dc]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f7f4ed] p-5">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#51605b]">
                Total Accounts
              </div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[30px] font-bold text-[#1f2c27]">
                {users.length}
              </div>
              <div className="mt-1 text-[12px] text-[#5c6a65]">{professionalCount} healthcare professionals</div>
            </div>
            <div className="rounded-2xl border border-[#e3d2a4] bg-[#f6efd9] p-5">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#75581b]">
                Pending Approvals
              </div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[30px] font-bold text-[#5e4613]">
                {pendingCount}
              </div>
              <button
                type="button"
                onClick={() => setTab('users')}
                className="mt-1 text-[12px] font-semibold text-[#75581b] underline"
              >
                Review applications
              </button>
            </div>
            <div className="rounded-2xl border border-[#e4c3b8] bg-[#f6e8e3] p-5">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#7c3e2a]">
                Suspended Accounts
              </div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[30px] font-bold text-[#6e3623]">
                {suspendedCount}
              </div>
              <div className="mt-1 text-[12px] text-[#7c5346]">Enforced server-side at sign-in</div>
            </div>
            <div className="rounded-2xl border border-[#c6dace] bg-[#e5f0e9] p-5">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#245646]">
                Audit Entries
              </div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[30px] font-bold text-[#1c4437]">
                {auditTotal}
              </div>
              <div className="mt-1 text-[12px] text-[#3f6457]">Server-timestamped records</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c28]">
                  Live Platform Activity (Last 30 Days)
                </h2>
                <p className="text-[13px] text-[#55635e]">
                  {liveTrafficKpis
                    ? `${liveTrafficKpis.uniqueVisitors} unique visitors · ${liveTrafficKpis.pageViews} page views · ${liveTrafficKpis.dau} DAU (24h)`
                    : 'Collected from real authenticated and anonymous platform events'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/modules/analytics')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7d6c5] bg-[#e3efe8] px-3 py-1.5 text-[12px] font-semibold text-[#1f5041] hover:bg-[#d5e7dc]"
              >
                Open Full Analytics &amp; Global Intelligence
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-64 w-full">
              {liveDailyTrends.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-[#e0dcd2] bg-[#f2eee6] text-[13px] text-[#55645e]">
                  No tracked activity events in the last 30 days yet. Navigate modules to populate real metrics.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={liveDailyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                    <XAxis dataKey="date" stroke="#53605b" fontSize={12} />
                    <YAxis stroke="#53605b" fontSize={12} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="pageViews" name="Page Views" stroke="#285a4b" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="uniqueVisitors" name="Unique Visitors" stroke="#2b567a" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="logins" name="Logins" stroke="#8c4b30" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6 space-y-4">
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c28]">
                Direct Access — All Platform Modules
              </h2>
              <p className="text-[13px] text-[#55635e]">
                Administrators can open every legitimate platform module while respecting patient ownership and consultation privacy.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Preventive Care', path: '/modules/preventive', icon: CalendarHeart },
                { label: 'Risk Assessments', path: '/modules/risk', icon: HeartPulse },
                { label: 'Medical Assistant', path: '/modules/assistant', icon: MessageSquareHeart },
                { label: 'Fitness', path: '/modules/fitness', icon: Dumbbell },
                { label: 'Nutrition', path: '/modules/nutrition', icon: Utensils },
                { label: '3D Anatomy', path: '/modules/anatomy', icon: BookOpen },
                { label: 'Health History', path: '/modules/history', icon: ClipboardList },
                { label: 'Analytics & Global', path: '/modules/analytics', icon: BarChart3 },
                { label: 'Consultation Oversight', path: '/modules/chat', icon: ShieldAlert },
                { label: 'My Profile', path: '/modules/profile', icon: UserCircle2 },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.path}
                    type="button"
                    onClick={() => onNavigate(m.path)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#d6d2c8] bg-[#f1ede4] px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#233a33] hover:bg-[#e3efe8] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Icon className="h-4 w-4 text-[#285a4b] shrink-0" />
                      {m.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#52605b] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* USERS & APPROVALS TAB */}
      {tab === 'users' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c28]">
              User Directory &amp; Professional Verification
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-[#f8f6f1] hover:bg-[#1f473b]"
            >
              <UserPlus className="h-4 w-4" />
              {showCreate ? 'Cancel' : 'Create User'}
            </button>
          </div>

          {showCreate && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-2xl border border-[#c6dace] bg-[#e9f2ec] p-5 space-y-4"
            >
              <div className="text-[14px] font-bold text-[#1e463a]">Create New Account</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full name"
                  className="rounded-xl border border-[#bfd0c5] bg-[#f8f6f2] px-3 py-2 text-[13px]"
                />
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email address"
                  className="rounded-xl border border-[#bfd0c5] bg-[#f8f6f2] px-3 py-2 text-[13px]"
                />
                <PasswordInput
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  aria-label="New user password"
                  className="rounded-xl border border-[#bfd0c5] bg-[#f8f6f2] px-3 py-2 text-[13px]"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="rounded-xl border border-[#bfd0c5] bg-[#f8f6f2] px-3 py-2 text-[13px]"
                >
                  <option value="USER">Patient / Member</option>
                  <option value="HEALTHCARE_PROFESSIONAL">Healthcare Professional</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1f473b]"
                >
                  Create Account
                </button>
              </div>
            </form>
          )}

          {editingUser && (
            <form
              onSubmit={handleUpdateUser}
              className="rounded-2xl border border-[#d1c7e4] bg-[#f1edf8] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold text-[#3f3264]">
                  Edit Account: {editingUser.email}
                </span>
                <button type="button" onClick={() => setEditingUser(null)}>
                  <X className="h-4 w-4 text-[#52437d]" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-xl border border-[#c8bedc] bg-[#faf8fd] px-3 py-2 text-[13px]"
                />
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="rounded-xl border border-[#c8bedc] bg-[#faf8fd] px-3 py-2 text-[13px]"
                >
                  <option value="USER">Patient / Member</option>
                  <option value="HEALTHCARE_PROFESSIONAL">Healthcare Professional</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-[#c8bedc] px-4 py-2 text-[13px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#52437d] px-4 py-2 text-[13px] font-semibold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="rounded-2xl border border-[#d8d4ca] bg-[#f7f4ed] p-8 text-center text-[14px] text-[#55635e]">
              Loading user accounts...
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => {
                const isSelf = currentUser?.uid === u.uid;
                const expanded = expandedUserUid === u.uid;
                return (
                  <div
                    key={u.uid}
                    className="rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                            {u.displayName}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${statusBadge(u.status)}`}
                          >
                            {u.status.replace('_', ' ')}
                          </span>
                          <span className="rounded-md border border-[#d3d0c7] bg-[#ece8df] px-2 py-0.5 text-[11px] font-semibold text-[#3d4c46]">
                            {ROLE_PORTALS[u.role].shortTitle}
                          </span>
                        </div>
                        <div className="text-[13px] text-[#53625d]">
                          {u.email}
                          {u.username ? ` · @${u.username}` : ''}
                        </div>
                        {u.professionalDetails?.licenseNumber && (
                          <div className="text-[12px] text-[#52437d]">
                            License: {u.professionalDetails.licenseNumber} ·{' '}
                            {u.professionalDetails.specialty || 'General'} ·{' '}
                            {u.professionalDetails.institution || 'Institution not listed'}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {u.status === 'pending_approval' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(`/api/admin/users/${u.uid}/approve`, 'POST', 'Professional approved.')
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#285a4b] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1e463a]"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingUid(u.uid);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#d8b4a8] bg-[#f5e3dc] px-3 py-1.5 text-[12px] font-semibold text-[#843d26]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                        {u.status === 'active' && !isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`/api/admin/users/${u.uid}/suspend`, 'POST', 'Account suspended.')
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d8b4a8] bg-[#f5e6e0] px-3 py-1.5 text-[12px] font-medium text-[#843d26]"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Suspend
                          </button>
                        )}

                        {(u.status === 'suspended' || u.status === 'rejected') && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`/api/admin/users/${u.uid}/restore`, 'POST', 'Account restored.')
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#b9d6c6] bg-[#e2efe7] px-3 py-1.5 text-[12px] font-semibold text-[#235444]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Restore
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedUserUid(expanded ? null : u.uid)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d0ccc2] bg-[#efebe2] px-3 py-1.5 text-[12px] font-medium text-[#31403b]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Access
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(u);
                            setEditName(u.displayName);
                            setEditRole(u.role);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d0ccc2] bg-[#efebe2] px-2.5 py-1.5 text-[12px] text-[#31403b]"
                          aria-label={`Edit ${u.displayName}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {!isSelf && (
                          confirmDeleteUid === u.uid ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  setConfirmDeleteUid(null);
                                  await runAction(`/api/admin/users/${u.uid}`, 'DELETE', 'Account removed.');
                                }}
                                className="rounded-lg bg-[#8c3a25] px-2.5 py-1.5 text-[12px] font-semibold text-white"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="rounded-lg border border-[#cfcbc1] px-2 py-1.5 text-[12px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(u.uid)}
                              className="inline-flex items-center rounded-lg border border-[#e0c0b5] bg-[#f6e7e2] px-2.5 py-1.5 text-[12px] text-[#863f2a]"
                              aria-label={`Delete ${u.displayName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {rejectingUid === u.uid && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#e2c2b6] bg-[#f7eae5] p-3">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Optional reason for rejecting application"
                          className="min-w-[220px] flex-1 rounded-lg border border-[#d6b8ad] bg-white px-3 py-1.5 text-[13px]"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            setRejectingUid(null);
                            await runAction(
                              `/api/admin/users/${u.uid}/reject`,
                              'POST',
                              'Application rejected.',
                              { reason: rejectReason || 'Credentials could not be verified.' },
                            );
                          }}
                          className="rounded-lg bg-[#8c3a25] px-3 py-1.5 text-[12px] font-semibold text-white"
                        >
                          Submit Rejection
                        </button>
                      </div>
                    )}

                    {expanded && (
                      <div className="mt-4 border-t border-[#e0dcd3] pt-4">
                        <div className="mb-2.5 text-[12px] font-semibold uppercase tracking-wide text-[#4f5d58]">
                          Module Permissions (Grant / Revoke)
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {ALL_PERMISSIONS.map((perm) => {
                            const granted = u.permissions.includes(perm.key) || u.role === 'ADMIN';
                            const locked = u.role === 'ADMIN';
                            return (
                              <button
                                key={perm.key}
                                type="button"
                                disabled={locked}
                                onClick={() => togglePermission(u.uid, perm.key, !granted)}
                                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-[12px] transition-colors ${
                                  granted
                                    ? 'border-[#b9d6c6] bg-[#e3efe8] text-[#1f4d3f]'
                                    : 'border-[#d6d2c8] bg-[#efebe2] text-[#5c6863]'
                                } ${locked ? 'opacity-70 cursor-not-allowed' : 'hover:brightness-95'}`}
                              >
                                <span className="font-semibold">{perm.label}</span>
                                <span className="text-[11px] font-bold">
                                  {granted ? 'GRANTED' : 'REVOKED'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* AUDIT LOGS TAB (search, role/action filters, pagination, CSV export) */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c28]">
                Activity &amp; Security Audit Logs
              </h2>
              <p className="text-[13px] text-[#52605b]">
                {auditTotal} persisted event{auditTotal === 1 ? '' : 's'} — never logs passwords, tokens, API keys, or clinical chat bodies
              </p>
            </div>
            <button
              type="button"
              onClick={exportAuditCsv}
              className="inline-flex items-center gap-2 rounded-xl border border-[#cfc9be] bg-[#f7f4ed] px-4 py-2 text-[13px] font-semibold text-[#293833] hover:bg-[#e9e5dc]"
            >
              <Download className="h-4 w-4" />
              Export Page CSV
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-3">
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Search actor, action, module, details..."
              className="min-w-[200px] flex-1 rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-1.5 text-[13px]"
            />
            <select
              value={auditRole}
              onChange={(e) => setAuditRole(e.target.value)}
              className="rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-1.5 text-[13px]"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">ADMIN</option>
              <option value="HEALTHCARE_PROFESSIONAL">HEALTHCARE_PROFESSIONAL</option>
              <option value="USER">USER</option>
            </select>
            <select
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)}
              className="rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-1.5 text-[13px]"
            >
              <option value="ALL">All Actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>{act}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadAudit(1, auditQuery, auditRole, auditAction)}
              className="rounded-xl bg-[#285a4b] px-4 py-1.5 text-[13px] font-semibold text-white"
            >
              Apply
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef]">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[11px] uppercase tracking-wider text-[#4d5b56]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Module</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd6]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#f2eee5]">
                    <td className="whitespace-nowrap px-4 py-3 font-['IBM_Plex_Mono'] text-[12px] text-[#4c5b55]">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1f2c28]">{log.actorEmail}</div>
                      <div className="text-[11px] text-[#606e69]">{log.actorRole}</div>
                    </td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] text-[12px] font-semibold text-[#285a4b]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-[#41504b]">{log.module}</td>
                    <td className="px-4 py-3 text-[#495752]">{log.details}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#5c6a65]">
                      No audit events match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[12px] text-[#4d5b56]">
            <span>Page {auditPage} of {auditTotalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={auditPage <= 1}
                onClick={() => void loadAudit(auditPage - 1, auditQuery, auditRole, auditAction)}
                className="rounded-lg border border-[#cfc9be] bg-[#f7f4ed] px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={auditPage >= auditTotalPages}
                onClick={() => void loadAudit(auditPage + 1, auditQuery, auditRole, auditAction)}
                className="rounded-lg border border-[#cfc9be] bg-[#f7f4ed] px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONSULTATION GOVERNANCE METADATA TAB (NO PRIVATE MESSAGE BODIES) */}
      {tab === 'governance' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#c5d7e8] bg-[#e5eef6] px-4 py-3 text-[13px] text-[#224766]">
            Privacy guarantee: administrators see only consultation governance metadata (ID, specialty, consent status, scopes, message count, timestamps). Private clinical message bodies are strictly inaccessible here.
          </div>
          <div className="overflow-x-auto rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef]">
            <table className="w-full min-w-[700px] text-left text-[13px]">
              <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[11px] uppercase tracking-wider text-[#4d5b56]">
                <tr>
                  <th className="px-4 py-3">Consultation ID</th>
                  <th className="px-4 py-3">Specialty</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Shared Scopes</th>
                  <th className="px-4 py-3">Messages</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd6]">
                {consultationsMeta.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] text-[12px]">{c.id}</td>
                    <td className="px-4 py-3">{c.doctorSpecialty}</td>
                    <td className="px-4 py-3 uppercase text-[11px] font-bold">{c.status}</td>
                    <td className="px-4 py-3">{c.consentGranted ? 'Granted' : 'No'}</td>
                    <td className="px-4 py-3 text-[12px]">{c.sharedScopes.join(', ') || 'None'}</td>
                    <td className="px-4 py-3 font-semibold">{c.messageCount}</td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] text-[11px]">{new Date(c.updatedAt).toLocaleString()}</td>
                  </tr>
                ))}
                {consultationsMeta.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#5c6a65]">
                      No consultations recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ADMIN-ONLY DATASETS & MODELS TAB */}
      {tab === 'datasets' && token && <AdminMlManager token={token} onNotice={showNotice} />}
    </ModuleWorkspace>
  );
}
