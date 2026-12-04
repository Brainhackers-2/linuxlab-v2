import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import supabaseConfig from '@/supabase-config.json';
import {
  deriveDefaultExpectedCommand,
  type CompetitionTheme,
  type TerminalCompetitionTask,
} from '@/lib/data/duelChallenges';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseConfig.url;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || supabaseConfig.publishableKey;

export type DuelFormat = 'quiz' | 'typing' | 'terminal';

export interface DuelPlayerState {
  playerId: string;
  userId?: string;
  name: string;
  completedCount: number;
  mistakes: number;
  finished: boolean;
  verified?: boolean;
  cheated?: boolean;
  forfeited?: boolean;
  finishRank: number | null;
  elapsedMs: number | null;
  updatedAt: number;
}

export interface DuelRoom {
  code: string;
  seed: number;
  format: DuelFormat;
  theme: CompetitionTheme;
  questionCount: number;
  timeLimitSec: number;
  hostPlayerId: string;
  maxPlayers: number;
  autoStartOnJoin: boolean;
  customTasks?: TerminalCompetitionTask[];
  status: 'waiting' | 'racing' | 'finished';
  startAtMs: number | null;
  winnerPlayerId: string | null;
  finishedOrder: string[];
  createdAt: number;
  players: DuelPlayerState[];
}

interface DuelRoomRow {
  code: string;
  host_player_id: string;
  host_user_id: string | null;
  seed: number;
  format: DuelFormat;
  theme: CompetitionTheme;
  question_count: number;
  time_limit_sec: number;
  max_players: number;
  auto_start_on_join: boolean;
  custom_tasks: TerminalCompetitionTask[] | null;
  status: 'waiting' | 'racing' | 'finished';
  start_at_ms: number | null;
  winner_player_id: string | null;
  finished_order: string[] | null;
  players: DuelPlayerState[] | null;
  created_at: string;
}

const MAX_FRIENDS = 8;

async function getAuthenticatedClient(req: NextRequest): Promise<
  | { supabase: SupabaseClient; userId: string }
  | { errorResponse: NextResponse }
> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Connectez-vous en tant que membre approuvé pour accéder aux duels en ligne.' },
        { status: 401 }
      ),
    };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData.user) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Session expirée ou invalide.' },
        { status: 401 }
      ),
    };
  }

  return { supabase, userId: userData.user.id };
}

function rowToRoom(row: DuelRoomRow): DuelRoom {
  return {
    code: row.code,
    seed: Number(row.seed),
    format: row.format,
    theme: row.theme,
    questionCount: Number(row.question_count),
    timeLimitSec: Number(row.time_limit_sec),
    hostPlayerId: row.host_player_id,
    maxPlayers: Number(row.max_players),
    autoStartOnJoin: Boolean(row.auto_start_on_join),
    ...(row.custom_tasks && row.custom_tasks.length > 0
      ? { customTasks: row.custom_tasks }
      : {}),
    status: row.status,
    startAtMs: row.start_at_ms !== null && row.start_at_ms !== undefined ? Number(row.start_at_ms) : null,
    winnerPlayerId: row.winner_player_id,
    finishedOrder: Array.isArray(row.finished_order) ? row.finished_order : [],
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    players: Array.isArray(row.players) ? row.players : [],
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sanitizeName(name: unknown, fallback: string): string {
  if (typeof name !== 'string') return fallback;
  const clean = name.trim().slice(0, 24);
  return clean || fallback;
}

function sanitizeFormat(val: unknown): DuelFormat {
  if (val === 'typing') return 'typing';
  if (val === 'terminal') return 'terminal';
  return 'quiz';
}

function sanitizeTheme(val: unknown): CompetitionTheme {
  if (val === 'roles_commandes' || val === 'fichiers_dossiers') return val;
  return 'toutes';
}

function sanitizeQuestionCount(
  val: unknown,
  format: DuelFormat,
  customCount: number
): number {
  if (format === 'typing') return 5;
  if (format === 'terminal') {
    if (customCount > 0) return Math.min(10, customCount);
    if (typeof val === 'number' && [3, 4, 5, 6].includes(val)) return val;
    return 4;
  }
  if (typeof val === 'number' && [5, 6, 8, 10].includes(val)) return val;
  return 6;
}

function sanitizeCustomTasks(val: unknown): TerminalCompetitionTask[] | undefined {
  if (!Array.isArray(val) || val.length === 0) return undefined;
  const cleaned: TerminalCompetitionTask[] = [];
  for (const item of val.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<TerminalCompetitionTask>;
    if (typeof raw.question !== 'string' || !raw.question.trim()) continue;
    if (typeof raw.targetPath !== 'string' || !raw.targetPath.trim()) continue;
    const checkType = raw.checkType || 'file_exists';
    const targetPath = raw.targetPath.trim().slice(0, 120);
    const expectedText =
      typeof raw.expectedText === 'string' ? raw.expectedText.slice(0, 120) : undefined;
    const expectedCommand =
      typeof raw.expectedCommand === 'string' && raw.expectedCommand.trim()
        ? raw.expectedCommand.trim().slice(0, 160)
        : deriveDefaultExpectedCommand({ checkType, targetPath, expectedText });

    cleaned.push({
      id: typeof raw.id === 'string' ? raw.id.slice(0, 48) : `custom-${cleaned.length + 1}`,
      category: typeof raw.category === 'string' ? raw.category.slice(0, 40) : 'Question personnalisée',
      question: raw.question.trim().slice(0, 260),
      hint: typeof raw.hint === 'string' ? raw.hint.trim().slice(0, 260) : '',
      expectedCommand,
      expectedLsExample:
        typeof raw.expectedLsExample === 'string' ? raw.expectedLsExample.slice(0, 200) : '',
      inspectCommand:
        typeof raw.inspectCommand === 'string' ? raw.inspectCommand.slice(0, 80) : 'ls -la ~',
      verifyDescription:
        typeof raw.verifyDescription === 'string' ? raw.verifyDescription.slice(0, 200) : '',
      checkType,
      targetPath,
      expectedText,
      expectedMode: typeof raw.expectedMode === 'number' ? raw.expectedMode : undefined,
      isCustom: true,
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeTimeLimitSec(val: unknown): number {
  if (typeof val === 'number' && [0, 60, 90, 120, 180].includes(val)) return val;
  return 90;
}

function resolveTimeoutIfExpired(room: DuelRoom, now: number): boolean {
  if (
    room.status === 'racing' &&
    room.timeLimitSec > 0 &&
    room.startAtMs !== null &&
    now >= room.startAtMs + room.timeLimitSec * 1000
  ) {
    room.status = 'finished';
    if (!room.winnerPlayerId && room.players.length > 0) {
      const eligible = room.players.filter((p) => !p.cheated);
      const sorted = [...eligible].sort((a, b) => {
        if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
        if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
        return a.updatedAt - b.updatedAt;
      });
      if (sorted[0] && sorted[0].completedCount > 0) {
        room.winnerPlayerId = sorted[0].playerId;
      }
    }
    return true;
  }
  return false;
}

async function saveRoomState(supabase: SupabaseClient, room: DuelRoom): Promise<void> {
  const { error } = await supabase
    .from('duel_rooms')
    .update({
      seed: room.seed,
      status: room.status,
      start_at_ms: room.startAtMs,
      winner_player_id: room.winnerPlayerId,
      finished_order: room.finishedOrder,
      players: room.players,
    })
    .eq('code', room.code);
  if (error) throw error;
}

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedClient(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const listMode = req.nextUrl.searchParams.get('list');
  if (listMode === 'waiting') {
    const cutoffIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data, error } = await auth.supabase
      .from('duel_rooms')
      .select('*')
      .eq('status', 'waiting')
      .gte('created_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) {
      return NextResponse.json({ rooms: [] });
    }
    const rooms = (data || [])
      .map((r) => rowToRoom(r as DuelRoomRow))
      .filter((r) => r.players.length < r.maxPlayers);
    return NextResponse.json({ rooms, serverNowMs: Date.now() });
  }

  const code = req.nextUrl.searchParams.get('code')?.trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: 'Code de salle manquant.' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('duel_rooms')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'Erreur Supabase lors de la lecture de la salle.' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Salle introuvable ou expirée.' }, { status: 404 });
  }

  const room = rowToRoom(data as DuelRoomRow);
  const now = Date.now();
  if (resolveTimeoutIfExpired(room, now)) {
    await saveRoomState(auth.supabase, room).catch(() => {});
  }
  return NextResponse.json({ room, serverNowMs: now });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedClient(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action : '';
  const now = Date.now();

  if (action === 'create') {
    const playerId = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : '';
    if (!playerId) {
      return NextResponse.json({ error: 'Identifiant joueur requis.' }, { status: 400 });
    }

    const format = sanitizeFormat(body.format);
    const theme = sanitizeTheme(body.theme);
    const customTasks = format === 'terminal' ? sanitizeCustomTasks(body.customTasks) : undefined;
    const questionCount = sanitizeQuestionCount(
      body.questionCount,
      format,
      customTasks?.length ?? 0
    );
    const timeLimitSec = sanitizeTimeLimitSec(body.timeLimitSec);
    const autoStartOnJoin = Boolean(body.autoStartOnJoin);
    const seed = Math.floor(Math.random() * 1_000_000) + 1;
    const initialPlayers: DuelPlayerState[] = [
      {
        playerId,
        userId: auth.userId,
        name: sanitizeName(body.playerName, 'Hôte'),
        completedCount: 0,
        mistakes: 0,
        finished: false,
        finishRank: null,
        elapsedMs: null,
        updatedAt: now,
      },
    ];

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode();
      const { data: inserted, error } = await auth.supabase
        .from('duel_rooms')
        .insert({
          code,
          host_player_id: playerId,
          host_user_id: auth.userId,
          seed,
          format,
          theme,
          question_count: questionCount,
          time_limit_sec: timeLimitSec,
          max_players: autoStartOnJoin ? 2 : MAX_FRIENDS,
          auto_start_on_join: autoStartOnJoin,
          custom_tasks: customTasks ?? null,
          status: 'waiting',
          start_at_ms: null,
          winner_player_id: null,
          finished_order: [],
          players: initialPlayers,
        })
        .select('*')
        .single();

      if (!error && inserted) {
        return NextResponse.json({ room: rowToRoom(inserted as DuelRoomRow), serverNowMs: now });
      }
      if (error && error.code !== '23505') {
        const isForbidden = error.code === '42501';
        return NextResponse.json(
          {
            error: isForbidden
              ? 'Votre compte doit être validé par l’administrateur pour créer un duel en ligne.'
              : error.message || 'Impossible de créer la salle.',
          },
          { status: isForbidden ? 403 : 500 }
        );
      }
    }

    return NextResponse.json({ error: 'Impossible de générer un code de salle unique.' }, { status: 500 });
  }

  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!code) {
    return NextResponse.json({ error: 'Code de salle manquant.' }, { status: 400 });
  }

  const { data: roomRow, error: fetchErr } = await auth.supabase
    .from('duel_rooms')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: 'Erreur Supabase lors de la lecture de la salle.' }, { status: 500 });
  }
  if (!roomRow) {
    return NextResponse.json({ error: 'Salle introuvable ou expirée.' }, { status: 404 });
  }

  const room = rowToRoom(roomRow as DuelRoomRow);

  if (action === 'join') {
    const playerId = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : '';
    if (!playerId) {
      return NextResponse.json({ error: 'Identifiant joueur requis.' }, { status: 400 });
    }
    const existing = room.players.find((p) => p.playerId === playerId);
    if (!existing) {
      if (room.status !== 'waiting') {
        return NextResponse.json(
          { error: 'La compétition a déjà commencé dans cette salle.' },
          { status: 409 }
        );
      }
      if (room.players.length >= room.maxPlayers) {
        return NextResponse.json(
          { error: `Cette salle est complète (${room.maxPlayers} joueurs max).` },
          { status: 409 }
        );
      }
      room.players.push({
        playerId,
        userId: auth.userId,
        name: sanitizeName(body.playerName, `Ami ${room.players.length + 1}`),
        completedCount: 0,
        mistakes: 0,
        finished: false,
        finishRank: null,
        elapsedMs: null,
        updatedAt: now,
      });
    }
    if (room.autoStartOnJoin && room.players.length >= 2 && room.status === 'waiting') {
      room.status = 'racing';
      room.startAtMs = now + 3000;
      room.winnerPlayerId = null;
      room.finishedOrder = [];
    }
    await saveRoomState(auth.supabase, room);
    return NextResponse.json({ room, serverNowMs: now });
  }

  if (action === 'start') {
    const playerId = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : '';
    if (playerId !== room.hostPlayerId) {
      return NextResponse.json(
        { error: 'Seul l’hôte de la salle peut lancer la compétition.' },
        { status: 403 }
      );
    }
    if (room.players.length < 2) {
      return NextResponse.json(
        { error: 'Attendez qu’au moins 1 ami rejoigne la salle pour démarrer.' },
        { status: 400 }
      );
    }
    if (room.status === 'waiting') {
      room.status = 'racing';
      room.startAtMs = now + 3000;
      room.winnerPlayerId = null;
      room.finishedOrder = [];
      await saveRoomState(auth.supabase, room);
    }
    return NextResponse.json({ room, serverNowMs: now });
  }

  if (action === 'progress') {
    const playerId = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : '';
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      return NextResponse.json({ error: 'Joueur non inscrit dans cette salle.' }, { status: 404 });
    }
    if (player.userId && player.userId !== auth.userId) {
      return NextResponse.json({ error: 'Usurpation de joueur détectée.' }, { status: 403 });
    }
    if (resolveTimeoutIfExpired(room, now)) {
      await saveRoomState(auth.supabase, room);
      return NextResponse.json({ room, serverNowMs: now });
    }
    if (room.status === 'finished') {
      return NextResponse.json({ room, serverNowMs: now });
    }

    const cheated = Boolean(body.cheated);
    if (cheated) {
      player.cheated = true;
      player.verified = false;
      player.finished = true;
      player.completedCount = 0;
      player.updatedAt = now;
      if (room.players.length > 0 && room.players.every((p) => p.finished)) {
        room.status = 'finished';
      }
      await saveRoomState(auth.supabase, room);
      return NextResponse.json({ room, serverNowMs: now });
    }

    const completedCount =
      typeof body.completedCount === 'number'
        ? Math.max(0, Math.min(room.questionCount, Math.floor(body.completedCount)))
        : player.completedCount;
    const mistakes =
      typeof body.mistakes === 'number'
        ? Math.max(0, Math.floor(body.mistakes))
        : player.mistakes;
    const finished = Boolean(body.finished) || completedCount >= room.questionCount;
    const verified =
      typeof body.verified === 'boolean' ? body.verified : completedCount >= room.questionCount;
    const serverElapsedMs = room.startAtMs ? Math.max(100, now - room.startAtMs) : null;
    const rawElapsedMs =
      typeof body.elapsedMs === 'number' && body.elapsedMs >= 0
        ? Math.round(body.elapsedMs)
        : player.elapsedMs;
    const elapsedMs =
      serverElapsedMs !== null && rawElapsedMs !== null && rawElapsedMs < serverElapsedMs - 5000
        ? serverElapsedMs
        : rawElapsedMs ?? serverElapsedMs;

    player.completedCount = completedCount;
    player.mistakes = mistakes;
    player.updatedAt = now;

    if (finished && !player.finished) {
      player.finished = true;
      player.verified = verified;
      player.elapsedMs = elapsedMs;
      if (verified && !player.cheated) {
        if (!room.finishedOrder.includes(playerId)) {
          room.finishedOrder.push(playerId);
        }
        player.finishRank = room.finishedOrder.indexOf(playerId) + 1;

        if (!room.winnerPlayerId) {
          room.winnerPlayerId = playerId;
          room.status = 'finished';
        }
      } else if (room.players.every((p) => p.finished)) {
        room.status = 'finished';
      }
    }

    await saveRoomState(auth.supabase, room);
    return NextResponse.json({ room, serverNowMs: now });
  }

  if (action === 'forfeit') {
    const playerId = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : '';
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      return NextResponse.json({ error: 'Joueur introuvable.' }, { status: 404 });
    }
    if (player.userId && player.userId !== auth.userId) {
      return NextResponse.json({ error: 'Action non autorisée.' }, { status: 403 });
    }
    player.forfeited = true;
    player.finished = true;
    player.verified = false;
    player.updatedAt = now;

    const remainingActive = room.players.filter((p) => !p.forfeited && !p.cheated);
    if (room.status === 'racing' && remainingActive.length === 1) {
      room.winnerPlayerId = remainingActive[0].playerId;
      room.status = 'finished';
    } else if (room.players.every((p) => p.finished)) {
      room.status = 'finished';
    }
    await saveRoomState(auth.supabase, room);
    return NextResponse.json({ room, serverNowMs: now });
  }

  if (action === 'timeout') {
    if (resolveTimeoutIfExpired(room, now)) {
      await saveRoomState(auth.supabase, room);
    }
    return NextResponse.json({ room, serverNowMs: now });
  }

  if (action === 'rematch') {
    room.seed = Math.floor(Math.random() * 1_000_000) + 1;
    room.status = room.players.length >= 2 ? 'racing' : 'waiting';
    room.startAtMs = room.players.length >= 2 ? now + 3000 : null;
    room.winnerPlayerId = null;
    room.finishedOrder = [];
    room.players = room.players.map((p) => ({
      ...p,
      completedCount: 0,
      mistakes: 0,
      finished: false,
      verified: undefined,
      cheated: undefined,
      finishRank: null,
      elapsedMs: null,
      updatedAt: now,
    }));
    await saveRoomState(auth.supabase, room);
    return NextResponse.json({ room, serverNowMs: now });
  }

  return NextResponse.json({ error: 'Action non reconnue.' }, { status: 400 });
}
