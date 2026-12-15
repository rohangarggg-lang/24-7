import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSharedServerSnapshot,
  canFriendControlServer,
  emailToMemberKey,
  getFriendPermissionLabel,
  hasSharedServerChanged,
  isMainAdminEmail,
  resolveAppAccessState,
  validateAccessRequestInput,
  validateFriendInviteInput,
} from './accessControl';
import type { MineHostServerConfig, ServerStatusResponse } from '../types/minehost';

const SAMPLE_CONFIG: MineHostServerConfig = {
  serverName: 'Rohan Survival SMP',
  mcVersion: '1.21.4',
  ramMb: 6144,
  maxPlayers: 10,
  onlineMode: false,
  difficulty: 'normal',
  gamemode: 'survival',
  pvp: true,
  allowNether: true,
  allowFlight: true,
  enableCommandBlock: true,
  hardcore: false,
  whiteList: false,
  spawnMonsters: true,
  spawnAnimals: true,
  spawnNpcs: true,
  levelSeed: '',
  spawnProtection: 0,
  viewDistance: 6,
  simulationDistance: 5,
  motd: 'SMP',
  javaPort: 25565,
  bedrockPort: 19132,
  geyserEnabled: true,
  floodgateEnabled: true,
  networkingMode: 'tailscale',
  verifiedJavaAddress: '',
  verifiedBedrockAddress: '',
  maxSessionMinutes: 330,
  autoSaveWorldBackup: true,
  enabledPlugins: ['geyser', 'floodgate'],
  customPluginUrls: [],
};

test('emailToMemberKey matches Firestore rule encoding deterministically', () => {
  assert.equal(
    emailToMemberKey('  Friend.One+SMP-1@Gmail.com '),
    'friend__dot__one__plus__smp__dash__1__at__gmail__dot__com',
  );
  assert.match(emailToMemberKey('test.user@gmail.com'), /^[a-zA-Z0-9_\-]+$/);
});

test('isMainAdminEmail identifies bootstrapped owner case-insensitively', () => {
  assert.equal(isMainAdminEmail('GARGRINKI2185@gmail.com'), true);
  assert.equal(isMainAdminEmail('friend@gmail.com'), false);
  assert.equal(isMainAdminEmail(null), false);
});

test('validateFriendInviteInput rejects invalid email and owner self-invite', () => {
  const badEmail = validateFriendInviteInput({
    email: 'not-an-email',
    displayName: 'Amit',
    role: 'PLAYER',
  });
  assert.equal(badEmail.valid, false);

  const selfInvite = validateFriendInviteInput({
    email: 'gargrinki2185@gmail.com',
    displayName: 'Me',
    role: 'ADMIN',
  });
  assert.equal(selfInvite.valid, false);

  const good = validateFriendInviteInput({
    email: '  Amit.Gamer@Gmail.com ',
    displayName: '  Amit  ',
    role: 'OPERATOR',
    note: 'Android Bedrock',
  });
  assert.equal(good.valid, true);
  assert.equal(good.normalized?.email, 'amit.gamer@gmail.com');
  assert.equal(good.normalized?.id, 'amit__dot__gamer__at__gmail__dot__com');
  assert.equal(good.normalized?.displayName, 'Amit');
});

test('buildSharedServerSnapshot extracts live Tailscale IP without leaking secrets and detects changes', () => {
  const statusOnline: ServerStatusResponse = {
    serverStatus: 'online',
    latestRun: null,
    jobs: [],
    runs: [],
    timing: null,
    liveConnection: {
      runId: 123,
      provider: 'tailscale',
      javaAddress: '100.88.10.2:25565',
      bedrockHost: '100.88.10.2',
      bedrockPort: 19132,
      bedrockAddress: '100.88.10.2:19132',
      updatedAt: '2026-12-14T10:00:00Z',
    },
  };

  const snap1 = buildSharedServerSnapshot({
    ownerUid: 'owner_uid_1',
    config: SAMPLE_CONFIG,
    statusData: statusOnline,
  });
  assert.equal(snap1.status, 'online');
  assert.equal(snap1.bedrockHost, '100.88.10.2');
  assert.equal(snap1.bedrockPort, 19132);
  assert.equal(hasSharedServerChanged(snap1, { ...snap1 }), false);

  const snap2 = buildSharedServerSnapshot({
    ownerUid: 'owner_uid_1',
    config: SAMPLE_CONFIG,
    statusData: { ...statusOnline, serverStatus: 'offline', liveConnection: null },
  });
  assert.equal(hasSharedServerChanged(snap1, snap2), true);
});

test('validateAccessRequestInput enforces player name, minecraft ID, and email key rules', () => {
  const emptyName = validateAccessRequestInput({
    email: 'player1@gmail.com',
    playerName: '   ',
    minecraftId: 'Rohan_MC',
  });
  assert.equal(emptyName.valid, false);

  const validReq = validateAccessRequestInput({
    email: 'Player.One@Gmail.com',
    playerName: '  Rohan  ',
    minecraftId: '  Rohan_MC  ',
    note: 'Bhai server access de de',
  });
  assert.equal(validReq.valid, true);
  assert.equal(validReq.normalized?.id, 'player__dot__one__at__gmail__dot__com');
  assert.equal(validReq.normalized?.playerName, 'Rohan');
  assert.equal(validReq.normalized?.minecraftId, 'Rohan_MC');
});

test('resolveAppAccessState gates signed-out users to Google login and routes Main Admin vs Friend cleanly', () => {
  assert.equal(
    resolveAppAccessState({ authLoading: true, isSignedIn: false, email: null, emailVerified: false }),
    'loading',
  );
  assert.equal(
    resolveAppAccessState({ authLoading: false, isSignedIn: false, email: null, emailVerified: false }),
    'auth_gate',
  );
  assert.equal(
    resolveAppAccessState({
      authLoading: false,
      isSignedIn: true,
      email: 'gargrinki2185@gmail.com',
      emailVerified: true,
    }),
    'main_admin',
  );
  assert.equal(
    resolveAppAccessState({
      authLoading: false,
      isSignedIn: true,
      email: 'friend.player@gmail.com',
      emailVerified: true,
    }),
    'friend_portal',
  );
});

test('canFriendControlServer allows Start/Stop only for active OPERATOR and ADMIN friends', () => {
  assert.equal(canFriendControlServer('OPERATOR', 'active'), true);
  assert.equal(canFriendControlServer('ADMIN', 'active'), true);
  assert.equal(canFriendControlServer('PLAYER', 'active'), false);
  assert.equal(canFriendControlServer('OPERATOR', 'revoked'), false);
  assert.equal(canFriendControlServer(null, 'active'), false);
  assert.equal(getFriendPermissionLabel('OPERATOR'), 'Start & Stop Server');
  assert.equal(getFriendPermissionLabel('PLAYER'), 'View IP Only');
});
