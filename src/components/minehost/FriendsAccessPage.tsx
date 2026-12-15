import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  BellRing,
  Check,
  Clock,
  Copy,
  Gamepad2,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Smartphone,
  Square,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  canFriendControlServer,
  getFriendPermissionLabel,
  validateAccessRequestInput,
  validateFriendInviteInput,
  type AccessRequestRecord,
  type FriendMemberRecord,
  type FriendRole,
  type ServerActionRequestRecord,
  type ServerRequestAction,
  type SharedServerSnapshot,
} from '../../lib/accessControl';
import { PWAInstallButton } from './PWAInstallButton';
import { AndroidApkBuilderCard } from './AndroidApkBuilderCard';
import type { GitHubRepoSummary } from '../../types/minehost';

interface FriendsAccessPageProps {
  firebaseUser: User | null;
  authLoading: boolean;
  signingIn: boolean;
  isMainAdmin: boolean;
  myMembership: FriendMemberRecord | null;
  friends: FriendMemberRecord[];
  accessRequests: AccessRequestRecord[];
  myAccessRequest: AccessRequestRecord | null;
  sharedServer: SharedServerSnapshot | null;
  serverRequests: ServerActionRequestRecord[];
  syncingShared: boolean;
  githubConnected: boolean;
  selectedRepo: GitHubRepoSummary | null;
  serverName: string;
  canQuickStartServer: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => void;
  onConnectGitHub: () => void;
  onNotify?: (notice: { type: 'success' | 'error' | 'info'; message: string }) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onAddFriend: (params: {
    id: string;
    email: string;
    displayName: string;
    role: FriendRole;
    note: string;
  }) => Promise<void>;
  onSubmitAccessRequest: (params: {
    id: string;
    email: string;
    playerName: string;
    minecraftId: string;
    note: string;
  }) => Promise<void>;
  onApproveAccessRequest: (request: AccessRequestRecord, role: FriendRole) => Promise<void>;
  onRejectAccessRequest: (requestId: string) => Promise<void>;
  onChangeFriendRole: (memberId: string, role: FriendRole) => Promise<void>;
  onToggleFriendStatus: (memberId: string, nextStatus: 'active' | 'revoked') => Promise<void>;
  onRemoveFriend: (memberId: string) => Promise<void>;
  onSyncSharedNow: () => Promise<void>;
  onSendServerRequest: (action: ServerRequestAction, message: string) => Promise<void>;
  onResolveServerRequest: (requestId: string, status: 'completed' | 'dismissed') => Promise<void>;
  onQuickStartServer: () => void;
  onQuickStopServer: () => void;
  onQuickRestartServer: () => void;
  autoExecuteOperatorActions: boolean;
  onToggleAutoExecuteOperatorActions: (enabled: boolean) => void;
}

const ROLE_LABELS: Record<FriendRole, string> = {
  OPERATOR: 'Start & Stop Server (Operator)',
  PLAYER: 'View IP Only (Player)',
  ADMIN: 'Co-Admin (Full Start/Stop)',
};

export function FriendsAccessPage({
  firebaseUser,
  authLoading,
  signingIn,
  isMainAdmin,
  myMembership,
  friends,
  accessRequests,
  myAccessRequest,
  sharedServer,
  serverRequests,
  syncingShared,
  githubConnected,
  selectedRepo,
  serverName,
  canQuickStartServer,
  notificationPermission,
  onRequestNotificationPermission,
  onConnectGitHub,
  onNotify,
  onSignInGoogle,
  onSignOutGoogle,
  onAddFriend,
  onSubmitAccessRequest,
  onApproveAccessRequest,
  onRejectAccessRequest,
  onChangeFriendRole,
  onToggleFriendStatus,
  onRemoveFriend,
  onSyncSharedNow,
  onSendServerRequest,
  onResolveServerRequest,
  onQuickStartServer,
  onQuickStopServer,
  onQuickRestartServer,
  autoExecuteOperatorActions,
  onToggleAutoExecuteOperatorActions,
}: FriendsAccessPageProps) {
  const [friendName, setFriendName] = useState('');
  const [friendEmail, setFriendEmail] = useState('');
  const [friendRole, setFriendRole] = useState<FriendRole>('OPERATOR');
  const [friendNote, setFriendNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingFriend, setSubmittingFriend] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pingNote, setPingNote] = useState('');
  const [sendingPing, setSendingPing] = useState(false);

  // Friend self-request form state (Name + Minecraft Player ID)
  const [reqPlayerName, setReqPlayerName] = useState('');
  const [reqMinecraftId, setReqMinecraftId] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqFormError, setReqFormError] = useState<string | null>(null);
  const [submittingAccessReq, setSubmittingAccessReq] = useState(false);
  const [editingSentRequest, setEditingSentRequest] = useState(false);

  // Main Admin approval state per incoming request
  const [requestRoles, setRequestRoles] = useState<Record<string, FriendRole>>({});
  const [busyAccessReqId, setBusyAccessReqId] = useState<string | null>(null);

  const isApprovedFriend = !isMainAdmin && myMembership?.status === 'active';
  const isRevokedFriend = !isMainAdmin && myMembership?.status === 'revoked';
  const isFriendUser = Boolean(firebaseUser && !isMainAdmin);

  useEffect(() => {
    if (!firebaseUser || isMainAdmin) return;
    if (myAccessRequest) {
      setReqPlayerName((prev) => prev || myAccessRequest.playerName);
      setReqMinecraftId((prev) => prev || myAccessRequest.minecraftId);
      setReqNote((prev) => prev || myAccessRequest.note);
    } else if (firebaseUser.displayName) {
      setReqPlayerName((prev) => prev || firebaseUser.displayName || '');
    }
  }, [firebaseUser, isMainAdmin, myAccessRequest]);

  const copyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard restricted
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = validateFriendInviteInput({
      email: friendEmail,
      displayName: friendName,
      role: friendRole,
      note: friendNote,
      currentAdminEmail: firebaseUser?.email,
    });

    if (!check.valid || !check.normalized) {
      setFormError(check.error || 'Please check friend details.');
      return;
    }

    setSubmittingFriend(true);
    try {
      await onAddFriend(check.normalized);
      setFriendName('');
      setFriendEmail('');
      setFriendNote('');
      setFriendRole('PLAYER');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add friend access.');
    } finally {
      setSubmittingFriend(false);
    }
  };

  const handleRoleUpdate = async (memberId: string, role: FriendRole) => {
    setBusyMemberId(memberId);
    try {
      await onChangeFriendRole(memberId, role);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleStatusToggle = async (member: FriendMemberRecord) => {
    setBusyMemberId(member.id);
    try {
      await onToggleFriendStatus(member.id, member.status === 'active' ? 'revoked' : 'active');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleDelete = async (memberId: string) => {
    setBusyMemberId(memberId);
    try {
      await onRemoveFriend(memberId);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handlePingAdmin = async (action: ServerRequestAction) => {
    setSendingPing(true);
    try {
      const defaultMsg =
        action === 'start'
          ? 'Requested to START the Minecraft server'
          : action === 'stop'
          ? 'Requested to STOP the Minecraft server'
          : 'Requested to RESTART the Minecraft server';
      await onSendServerRequest(action, pingNote.trim() || defaultMsg);
      setPingNote('');
    } finally {
      setSendingPing(false);
    }
  };

  const handleAccessRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqFormError(null);
    if (!firebaseUser?.email) {
      setReqFormError('Please sign in with Google first.');
      return;
    }

    const check = validateAccessRequestInput({
      email: firebaseUser.email,
      playerName: reqPlayerName,
      minecraftId: reqMinecraftId,
      note: reqNote,
    });

    if (!check.valid || !check.normalized) {
      setReqFormError(check.error || 'Please enter your Name and Minecraft ID.');
      return;
    }

    setSubmittingAccessReq(true);
    try {
      await onSubmitAccessRequest(check.normalized);
      setEditingSentRequest(false);
    } catch (err) {
      setReqFormError(err instanceof Error ? err.message : 'Unable to send access request.');
    } finally {
      setSubmittingAccessReq(false);
    }
  };

  const handleApproveReq = async (req: AccessRequestRecord) => {
    setBusyAccessReqId(req.id);
    try {
      const selectedRole = requestRoles[req.id] ?? 'OPERATOR';
      await onApproveAccessRequest(req, selectedRole);
    } finally {
      setBusyAccessReqId(null);
    }
  };

  const handleRejectReq = async (requestId: string) => {
    setBusyAccessReqId(requestId);
    try {
      await onRejectAccessRequest(requestId);
    } finally {
      setBusyAccessReqId(null);
    }
  };

  const pendingRequests = serverRequests.filter((r) => r.status === 'pending');
  const pendingAccessRequests = accessRequests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Page Intro + Installable App Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Account & Role Card */}
        <div className="lg:col-span-7 rounded-2xl bg-[#111827] border border-slate-800 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Users className="w-4 h-4" />
                <span>App Access &amp; Friends Control</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isMainAdmin
                  ? 'Main Admin Access Center'
                  : isApprovedFriend
                  ? 'Friend Server Portal'
                  : 'Join Server — No GitHub Needed'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                {isMainAdmin
                  ? 'You are the Main Admin (Operator). Incoming friend access requests notify you live here — tap Allow or Deny in 1 click.'
                  : isApprovedFriend
                  ? 'You are approved by the Main Admin. Copy the live IP & Port below or ping the admin to start the server.'
                  : 'Sign in with Google, enter your Name & Minecraft Player ID, and send a request. Once the Main Admin allows you, the live server IP unlocks immediately.'}
              </p>
            </div>
          </div>

          {authLoading ? (
            <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 text-xs text-slate-400">
              Checking account session...
            </div>
          ) : !firebaseUser ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                disabled={signingIn}
                className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
              <span className="text-xs text-slate-400">
                Main Admin &amp; friends both sign in with their Gmail here.
              </span>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {firebaseUser.photoURL ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt={`${firebaseUser.displayName || 'User'} avatar`}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full border border-slate-700 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                    {(firebaseUser.displayName || firebaseUser.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-white truncate">
                      {firebaseUser.displayName || 'Google User'}
                    </p>
                    {isMainAdmin ? (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold">
                        Main Admin
                      </span>
                    ) : isApprovedFriend ? (
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-semibold">
                        {getFriendPermissionLabel(myMembership.role)}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-semibold">
                        {isRevokedFriend ? 'Access Paused' : 'Pending Approval'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate font-mono">{firebaseUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSignOutGoogle()}
                className="min-h-[38px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile App Download & Share Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111827] border border-slate-800 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Smartphone className="w-4 h-4" />
              <span>Mobile App (Android &amp; iOS)</span>
            </div>
            <h2 className="text-base font-bold text-white">Install &amp; Share with Friends</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Install MineHost on your phone home screen like a native app, then share this link on WhatsApp so friends can install it too.
            </p>
          </div>

          <div className="space-y-2.5">
            <PWAInstallButton variant="full" />
            <button
              type="button"
              onClick={() => void copyText('app-link', window.location.origin)}
              className="w-full min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {copiedKey === 'app-link' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>App Link Copied — Share on WhatsApp!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-400" />
                  <span>Copy App Invite Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* REAL ANDROID APK BUILDER CARD — Hidden from non-admin friends so they never see GitHub UI */}
      {!isFriendUser && (
        <AndroidApkBuilderCard
          githubConnected={githubConnected}
          selectedRepo={selectedRepo}
          defaultAppName={serverName}
          onConnectGitHub={onConnectGitHub}
          onNotify={onNotify}
        />
      )}

      {/* MAIN ADMIN SECTION */}
      {firebaseUser && isMainAdmin && (
        <div className="space-y-6">
          {/* INCOMING ACCESS REQUESTS INBOX (LIVE NOTIFICATIONS) */}
          <section
            className={`rounded-2xl border p-5 space-y-4 ${
              pendingAccessRequests.length > 0
                ? 'bg-amber-500/[0.06] border-amber-500/40'
                : 'bg-[#111827] border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    pendingAccessRequests.length > 0
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-white">
                      Incoming Access Requests ({pendingAccessRequests.length})
                    </h2>
                    {pendingAccessRequests.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold">
                        Action Needed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    When friends sign in and enter their Name &amp; Minecraft Player ID, their live request appears here for you to Allow or Deny.
                  </p>
                </div>
              </div>

              {notificationPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={onRequestNotificationPermission}
                  disabled={notificationPermission === 'granted'}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    notificationPermission === 'granted'
                      ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 cursor-default'
                      : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white cursor-pointer'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {notificationPermission === 'granted'
                      ? 'Live Alerts Active'
                      : notificationPermission === 'denied'
                      ? 'Alerts Blocked in Browser'
                      : 'Enable Push Alerts'}
                  </span>
                </button>
              )}
            </div>

            {pendingAccessRequests.length === 0 ? (
              <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-5 text-center text-xs text-slate-400">
                No pending access requests right now. Share your app link with friends — once they enter their Name &amp; Minecraft ID, you’ll get a live notification here.
              </div>
            ) : (
              <ul className="space-y-3">
                {pendingAccessRequests.map((req) => {
                  const busy = busyAccessReqId === req.id;
                  const roleValue = requestRoles[req.id] ?? 'OPERATOR';
                  return (
                    <li
                      key={req.id}
                      className="rounded-xl bg-[#0B0F17] border border-amber-500/30 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">{req.playerName}</span>
                          {req.minecraftId && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[11px] font-semibold inline-flex items-center gap-1">
                              <Gamepad2 className="w-3 h-3" />
                              <span>ID: {req.minecraftId}</span>
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[11px] font-semibold">
                            Pending
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-400 truncate">{req.email}</p>
                        {req.note && (
                          <p className="text-xs text-slate-300 bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 inline-block">
                            “{req.note}”
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                        <select
                          aria-label={`Select permission for ${req.playerName}`}
                          value={roleValue}
                          disabled={busy}
                          onChange={(e) =>
                            setRequestRoles((prev) => ({
                              ...prev,
                              [req.id]: e.target.value as FriendRole,
                            }))
                          }
                          className="min-h-[40px] px-2.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200"
                        >
                          <option value="OPERATOR">Start &amp; Stop</option>
                          <option value="PLAYER">View IP Only</option>
                          <option value="ADMIN">Co-Admin</option>
                        </select>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveReq(req)}
                          className="min-h-[40px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Check className="w-4 h-4" />
                          <span>{busy ? 'Allowing...' : 'Allow'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectReq(req.id)}
                          className="min-h-[40px] px-3 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 disabled:opacity-60 text-red-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Deny</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Add Friend Form */}
            <section className="lg:col-span-5 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Add Friend Access</h2>
                  <p className="text-xs text-slate-400">Friend logs in with this Gmail in the app</p>
                </div>
              </div>

              <form onSubmit={(e) => void handleInviteSubmit(e)} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="friend-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Friend Name
                  </label>
                  <input
                    id="friend-name-input"
                    type="text"
                    value={friendName}
                    onChange={(e) => setFriendName(e.target.value)}
                    placeholder="e.g. Rahul"
                    maxLength={64}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                <div>
                  <label htmlFor="friend-email-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Friend Gmail / Email
                  </label>
                  <input
                    id="friend-email-input"
                    type="email"
                    value={friendEmail}
                    onChange={(e) => setFriendEmail(e.target.value)}
                    placeholder="friend@gmail.com"
                    maxLength={160}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                <div>
                  <label htmlFor="friend-role-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Access Role
                  </label>
                  <select
                    id="friend-role-select"
                    value={friendRole}
                    onChange={(e) => setFriendRole(e.target.value as FriendRole)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
                  >
                    <option value="PLAYER">{ROLE_LABELS.PLAYER}</option>
                    <option value="OPERATOR">{ROLE_LABELS.OPERATOR}</option>
                    <option value="ADMIN">{ROLE_LABELS.ADMIN}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="friend-note-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Optional Note (Gamertag / Tailscale)
                  </label>
                  <input
                    id="friend-note-input"
                    type="text"
                    value={friendNote}
                    onChange={(e) => setFriendNote(e.target.value)}
                    placeholder="e.g. Android Bedrock · Tailscale added"
                    maxLength={160}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingFriend}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submittingFriend ? 'Saving...' : 'Grant Friend Access'}</span>
                </button>
              </form>
            </section>

            {/* Friends List */}
            <section className="lg:col-span-7 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">Approved Friends ({friends.length})</h2>
                  <p className="text-xs text-slate-400">
                    Revoking or removing a friend immediately blocks them from seeing your live IP.
                  </p>
                </div>
              </div>

              {friends.length === 0 ? (
                <div className="rounded-xl bg-[#0B0F17] border border-dashed border-slate-800 p-8 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-300">No friends added yet</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Add your friend’s Gmail on the left, then share the app link so they can install MineHost and see your live Bedrock IP &amp; Port.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {friends.map((member) => {
                    const busy = busyMemberId === member.id;
                    return (
                      <li
                        key={member.id}
                        className="rounded-xl bg-[#0B0F17] border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-white">{member.displayName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                member.status === 'active'
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                  : 'bg-red-500/10 border-red-500/30 text-red-300'
                              }`}
                            >
                              {member.status === 'active' ? 'Active' : 'Revoked'}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-slate-400 truncate">{member.email}</p>
                          {member.note && <p className="text-xs text-slate-500">{member.note}</p>}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                          <select
                            aria-label={`Change permission for ${member.displayName}`}
                            value={member.role}
                            disabled={busy}
                            onChange={(e) => void handleRoleUpdate(member.id, e.target.value as FriendRole)}
                            className="min-h-[38px] px-2.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200"
                          >
                            <option value="OPERATOR">Start &amp; Stop</option>
                            <option value="PLAYER">View IP Only</option>
                            <option value="ADMIN">Co-Admin</option>
                          </select>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusToggle(member)}
                            aria-label={
                              member.status === 'active'
                                ? `Pause access for ${member.displayName}`
                                : `Restore access for ${member.displayName}`
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {member.status === 'active' ? (
                              <>
                                <UserX className="w-3.5 h-3.5 text-amber-400" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Allow</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(member.id)}
                            aria-label={`Remove ${member.displayName}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Live Sync Preview + Friend Pings */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">What Friends See Live</h2>
                  <p className="text-xs text-slate-400">
                    Auto-synced from your Dashboard — zero GitHub tokens or secrets are ever shared.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSyncSharedNow()}
                  disabled={syncingShared}
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingShared ? 'animate-spin' : ''}`} />
                  <span>{syncingShared ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                  <p className="text-slate-500 mb-1">Live Status</p>
                  <p
                    className={`font-bold uppercase ${
                      sharedServer?.status === 'online'
                        ? 'text-emerald-400'
                        : sharedServer?.status === 'starting'
                        ? 'text-amber-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {sharedServer?.status ?? 'Not synced yet'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800">
                  <p className="text-slate-500 mb-1">Bedrock IP &amp; Port</p>
                  <p className="font-mono font-semibold text-slate-200 truncate">
                    {sharedServer?.bedrockHost
                      ? `${sharedServer.bedrockHost}:${sharedServer.bedrockPort}`
                      : 'Starts when server is online'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200 leading-relaxed">
                <strong>Tailscale Note for Friends:</strong> When using Tailscale networking, invite your friends into your Tailscale network (or click <strong>Share</strong> on the <code className="font-mono text-blue-100">minehost-mc</code> machine in Tailscale Admin Console) so their mobile Minecraft can reach the <code className="font-mono text-blue-100">100.x.y.z</code> IP.
              </div>
            </section>

            <section className="lg:col-span-6 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  <h2 className="text-base font-bold text-white">
                    Friend Start / Stop Activity ({pendingRequests.length})
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoExecuteOperatorActions}
                    onChange={(e) => onToggleAutoExecuteOperatorActions(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-600 bg-[#0B0F17] accent-emerald-500"
                  />
                  <span>Auto-run approved Start/Stop</span>
                </label>
              </div>

              {serverRequests.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#0B0F17] border border-slate-800 text-center text-xs text-slate-500">
                  When a friend taps Start, Stop, or Restart in their app, you’ll see their name &amp; action live right here.
                </div>
              ) : (
                <ul className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                  {serverRequests.slice(0, 10).map((req) => (
                    <li
                      key={req.id}
                      className="p-3 rounded-xl bg-[#0B0F17] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-white">{req.requesterName}</span>
                          <span
                            className={`text-[11px] uppercase font-mono font-bold ${
                              req.action === 'stop'
                                ? 'text-red-400'
                                : req.action === 'restart'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {req.action}
                          </span>
                          <span
                            className={`text-[11px] px-1.5 py-0.5 rounded ${
                              req.status === 'pending'
                                ? 'bg-amber-500/15 text-amber-300'
                                : req.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                        {req.message && <p className="text-xs text-slate-400 mt-0.5">{req.message}</p>}
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          {githubConnected && canQuickStartServer && req.action === 'start' && (
                            <button
                              type="button"
                              onClick={() => {
                                onQuickStartServer();
                                void onResolveServerRequest(req.id, 'completed');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Start</span>
                            </button>
                          )}
                          {githubConnected && canQuickStartServer && req.action === 'stop' && (
                            <button
                              type="button"
                              onClick={() => {
                                onQuickStopServer();
                                void onResolveServerRequest(req.id, 'completed');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Square className="w-3 h-3" />
                              <span>Stop</span>
                            </button>
                          )}
                          {githubConnected && canQuickStartServer && req.action === 'restart' && (
                            <button
                              type="button"
                              onClick={() => {
                                onQuickRestartServer();
                                void onResolveServerRequest(req.id, 'completed');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Restart</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onResolveServerRequest(req.id, 'completed')}
                            className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                          >
                            Done
                          </button>
                          <button
                            type="button"
                            onClick={() => void onResolveServerRequest(req.id, 'dismissed')}
                            className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 text-xs cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* APPROVED INVITED FRIEND VIEW */}
      {firebaseUser && isApprovedFriend && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">Live Minecraft Server</p>
                <h2 className="text-xl font-bold text-white mt-0.5">
                  {sharedServer?.serverName || 'MineHost Survival SMP'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  MC {sharedServer?.mcVersion || '1.21.4'} ·{' '}
                  {sharedServer?.geyserEnabled !== false ? 'Java + Bedrock Crossplay' : 'Java Edition'}
                </p>
              </div>
              <span
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide border ${
                  sharedServer?.status === 'online'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : sharedServer?.status === 'starting'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {sharedServer?.status === 'online'
                  ? 'Online'
                  : sharedServer?.status === 'starting'
                  ? 'Starting...'
                  : 'Offline'}
              </span>
            </div>

            {sharedServer?.bedrockHost ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-[#0B0F17] border border-emerald-500/30 space-y-3">
                  <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    Minecraft Bedrock (Mobile)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 p-3 rounded-lg bg-[#111827] border border-slate-800 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500">Server Address (IP)</p>
                        <p className="font-mono text-sm font-bold text-white truncate">
                          {sharedServer.bedrockHost}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText('bedrock-ip', sharedServer.bedrockHost)}
                        className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'bedrock-ip' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'bedrock-ip' ? 'Copied' : 'Copy IP'}</span>
                      </button>
                    </div>

                    <div className="p-3 rounded-lg bg-[#111827] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-slate-500">Port</p>
                        <p className="font-mono text-sm font-bold text-white">
                          {sharedServer.bedrockPort}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText('bedrock-port', String(sharedServer.bedrockPort))}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'bedrock-port' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'bedrock-port' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {sharedServer.javaAddress && (
                  <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500">Minecraft Java Address</p>
                      <p className="font-mono text-xs sm:text-sm text-slate-200 truncate">
                        {sharedServer.javaAddress}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('java-ip', sharedServer.javaAddress)}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedKey === 'java-ip' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'java-ip' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-[#0B0F17] border border-slate-800 text-xs sm:text-sm text-slate-400">
                Server is currently offline or starting. As soon as the Main Admin starts it, the live IP and Port will appear here automatically.
              </div>
            )}

            {sharedServer?.tailscaleNote && (
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200 leading-relaxed">
                <strong>How to join:</strong> {sharedServer.tailscaleNote}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-bold text-white">
                  {canFriendControlServer(myMembership?.role, myMembership?.status)
                    ? 'Server Start & Stop Controls'
                    : 'Ping Main Admin'}
                </h2>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                  canFriendControlServer(myMembership?.role, myMembership?.status)
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {getFriendPermissionLabel(myMembership?.role ?? 'PLAYER')}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              {canFriendControlServer(myMembership?.role, myMembership?.status)
                ? 'The Main Admin granted you Start & Stop permission. Tap below to start, stop, or restart the server — the Main Admin also gets a live alert.'
                : 'Your current permission is View IP Only. You can ping the Main Admin to start the server, or ask them to upgrade your permission to Start & Stop.'}
            </p>

            <div>
              <label htmlFor="friend-ping-message" className="block text-xs font-medium text-slate-300 mb-1.5">
                Short Note (optional)
              </label>
              <input
                id="friend-ping-message"
                type="text"
                value={pingNote}
                onChange={(e) => setPingNote(e.target.value)}
                placeholder="e.g. Bhai server on kar de, sab ready hain"
                maxLength={160}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>

            {canFriendControlServer(myMembership?.role, myMembership?.status) ? (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={sendingPing}
                  onClick={() => void handlePingAdmin('start')}
                  className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>Start</span>
                </button>
                <button
                  type="button"
                  disabled={sendingPing}
                  onClick={() => void handlePingAdmin('stop')}
                  className="min-h-[44px] px-3 rounded-xl bg-red-600/90 hover:bg-red-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-4 h-4 shrink-0" />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  disabled={sendingPing}
                  onClick={() => void handlePingAdmin('restart')}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>Restart</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={sendingPing}
                  onClick={() => void handlePingAdmin('start')}
                  className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Request Start</span>
                </button>
                <button
                  type="button"
                  disabled={sendingPing}
                  onClick={() => void handlePingAdmin('restart')}
                  className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Request Restart</span>
                </button>
              </div>
            )}

            {serverRequests.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <p className="text-xs font-medium text-slate-400">Your Recent Requests</p>
                <ul className="space-y-2">
                  {serverRequests.slice(0, 4).map((req) => (
                    <li
                      key={req.id}
                      className="p-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-300 truncate">{req.message || req.action}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                          req.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : req.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {req.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SIGNED-IN FRIEND — REQUEST ACCESS WITH NAME & MINECRAFT ID (NO GITHUB NEEDED) */}
      {firebaseUser && !isMainAdmin && !isApprovedFriend && (
        <section className="rounded-2xl bg-[#111827] border border-slate-800 p-6 max-w-2xl space-y-5">
          {isRevokedFriend ? (
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-red-400" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white">Access Temporarily Paused</h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  The Main Admin has paused your access to this Minecraft server. Message the Main Admin if you’d like your access restored.
                </p>
              </div>
            </div>
          ) : myAccessRequest?.status === 'pending' && !editingSentRequest ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-amber-400" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-white">Request Sent to Main Admin</h2>
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-semibold">
                      Waiting for Allow...
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    The Main Admin has received your request live in their app. The moment they tap <strong>Allow</strong>, your live Minecraft IP &amp; Port will unlock right here automatically.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-500 mb-0.5">Your Name</p>
                  <p className="font-semibold text-white">{myAccessRequest.playerName}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-0.5">Minecraft Player ID</p>
                  <p className="font-mono font-semibold text-emerald-300">
                    {myAccessRequest.minecraftId || 'Not provided'}
                  </p>
                </div>
                {myAccessRequest.note && (
                  <div className="sm:col-span-2">
                    <p className="text-slate-500 mb-0.5">Message Sent</p>
                    <p className="text-slate-300">{myAccessRequest.note}</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-slate-500 font-mono truncate">{firebaseUser.email}</span>
                <button
                  type="button"
                  onClick={() => setEditingSentRequest(true)}
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Edit Name / Player ID
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-white">Request Access from Main Admin</h2>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Enter your Name and Minecraft Player ID / Gamertag below. The Main Admin will get a live notification to allow you into the server.
                  </p>
                </div>
              </div>

              {myAccessRequest?.status === 'rejected' && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  Your previous request was declined. Double-check your Name or Minecraft Player ID below and send a fresh request.
                </div>
              )}

              <form onSubmit={(e) => void handleAccessRequestSubmit(e)} className="space-y-3.5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="req-player-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Your Name <span className="text-emerald-400">*</span>
                    </label>
                    <input
                      id="req-player-name"
                      type="text"
                      value={reqPlayerName}
                      onChange={(e) => setReqPlayerName(e.target.value)}
                      placeholder="e.g. Rahul"
                      maxLength={64}
                      required
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="req-minecraft-id" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Minecraft Player ID / Gamertag
                    </label>
                    <input
                      id="req-minecraft-id"
                      type="text"
                      value={reqMinecraftId}
                      onChange={(e) => setReqMinecraftId(e.target.value)}
                      placeholder="e.g. RahulPlayz99"
                      maxLength={64}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm font-mono text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="req-note" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Short Note for Main Admin (optional)
                  </label>
                  <input
                    id="req-note"
                    type="text"
                    value={reqNote}
                    onChange={(e) => setReqNote(e.target.value)}
                    placeholder="e.g. Bhai server access allow kar de"
                    maxLength={160}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                {reqFormError && (
                  <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
                    {reqFormError}
                  </p>
                )}

                <div className="flex items-center gap-2.5 flex-wrap pt-1">
                  <button
                    type="submit"
                    disabled={submittingAccessReq}
                    className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submittingAccessReq ? 'Sending Request...' : 'Send Access Request to Main Admin'}</span>
                  </button>
                  {editingSentRequest && (
                    <button
                      type="button"
                      onClick={() => setEditingSentRequest(false)}
                      className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </section>
      )}

      {/* SIGNED-OUT OVERVIEW */}
      {!firebaseUser && !authLoading && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-2">
            <Shield className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Main Admin Control</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Only the Main Admin manages GitHub server hosting, adds friends by Gmail, and pauses or removes access anytime.
            </p>
          </div>
          <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-2">
            <Smartphone className="w-5 h-5 text-blue-400" />
            <h3 className="text-sm font-bold text-white">Phone App Experience</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Install MineHost on Android or iPhone home screen so friends open it in one tap without hunting for links.
            </p>
          </div>
          <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-2">
            <Users className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Live IP Sync, Zero Leaks</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Approved friends automatically see live Bedrock IP &amp; Port when online — your GitHub tokens and keys stay private.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
