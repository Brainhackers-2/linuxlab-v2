import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import supabaseConfig from '../../../../../supabase-config.json';
import type { DuelFormat } from '@/app/api/duel/route';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseConfig.url;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || supabaseConfig.publishableKey;

export type LeaderboardPeriod = 'week' | 'month';

export interface GlobalLeaderboardEntry {
  id: string;
  playerName: string;
  score: number;
  total: number;
  elapsedMs: number;
  mistakes: number;
  format: DuelFormat;
  mode: 'online' | 'ai' | 'local';
  achievedAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function sortLeaderboard(entries: GlobalLeaderboardEntry[]): GlobalLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    const ratioA = a.total > 0 ? a.score / a.total : 0;
    const ratioB = b.total > 0 ? b.score / b.total : 0;
    if (ratioB !== ratioA) return ratioB - ratioA;
    if (b.score !== a.score) return b.score - a.score;
    if (a.elapsedMs !== b.elapsedMs) return a.elapsedMs - b.elapsedMs;
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    return b.achievedAt - a.achievedAt;
  });
}

export async function GET(req: NextRequest) {
  const periodParam = req.nextUrl.searchParams.get('period');
  const period: LeaderboardPeriod = periodParam === 'month' ? 'month' : 'week';
  const windowDays = period === 'month' ? 30 : 7;
  const cutoffIso = new Date(Date.now() - windowDays * DAY_MS).toISOString();

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from('duel_leaderboard')
    .select('id, player_name, score, total, elapsed_ms, mistakes, format, mode, achieved_at')
    .eq('verified', true)
    .gte('score', 1)
    .gte('achieved_at', cutoffIso)
    .order('score', { ascending: false })
    .order('elapsed_ms', { ascending: true })
    .limit(60);

  if (error) {
    return NextResponse.json({
      period,
      entries: [],
      totalInPeriod: 0,
    });
  }

  const entries: GlobalLeaderboardEntry[] = (data || []).map((row) => ({
    id: String(row.id),
    playerName: typeof row.player_name === 'string' ? row.player_name : 'Etudiant',
    score: typeof row.score === 'number' ? row.score : 0,
    total: typeof row.total === 'number' ? row.total : 1,
    elapsedMs: typeof row.elapsed_ms === 'number' ? row.elapsed_ms : 0,
    mistakes: typeof row.mistakes === 'number' ? row.mistakes : 0,
    format: row.format === 'typing' || row.format === 'terminal' ? row.format : 'quiz',
    mode: row.mode === 'ai' || row.mode === 'local' ? row.mode : 'online',
    achievedAt: row.achieved_at ? new Date(String(row.achieved_at)).getTime() : Date.now(),
  }));

  const top10 = sortLeaderboard(entries).slice(0, 10);

  return NextResponse.json({
    period,
    entries: top10,
    totalInPeriod: entries.length,
  });
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  if (!token) {
    return NextResponse.json(
      { error: 'Authentification requise pour enregistrer un score.' },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 });
  }

  if (body.cheated === true || body.verified === false) {
    return NextResponse.json(
      { error: 'Score non vérifié ou disqualifié.' },
      { status: 403 }
    );
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData.user) {
    return NextResponse.json({ error: 'Session invalide.' }, { status: 401 });
  }

  const total =
    typeof body.total === 'number' && Number.isFinite(body.total)
      ? Math.min(50, Math.max(1, Math.floor(body.total)))
      : 1;
  const score =
    typeof body.score === 'number' && Number.isFinite(body.score)
      ? Math.min(total, Math.max(0, Math.floor(body.score)))
      : 0;
  const elapsedMs =
    typeof body.elapsedMs === 'number' && Number.isFinite(body.elapsedMs)
      ? Math.min(3600000, Math.max(100, Math.round(body.elapsedMs)))
      : 0;
  const mistakes =
    typeof body.mistakes === 'number' && Number.isFinite(body.mistakes)
      ? Math.min(500, Math.max(0, Math.floor(body.mistakes)))
      : 0;

  if (score <= 0 || elapsedMs <= 0) {
    return NextResponse.json(
      { error: 'Score ou chrono invalide pour le classement.' },
      { status: 400 }
    );
  }

  const playerName =
    typeof body.playerName === 'string' && body.playerName.trim()
      ? body.playerName.trim().slice(0, 60)
      : 'Etudiant';
  const format: DuelFormat =
    body.format === 'typing'
      ? 'typing'
      : body.format === 'terminal'
        ? 'terminal'
        : 'quiz';
  const mode: 'online' | 'ai' | 'local' =
    body.mode === 'ai' ? 'ai' : body.mode === 'local' ? 'local' : 'online';

  const rawId =
    typeof body.matchId === 'string' && body.matchId.trim()
      ? `${body.matchId.trim()}_${userData.user.id}`
          .replace(/[^a-zA-Z0-9_\-]/g, '-')
          .slice(0, 128)
      : `lb_${Date.now()}_${userData.user.id.slice(0, 12)}`;

  const { error: insertErr } = await supabase.from('duel_leaderboard').upsert(
    {
      id: rawId,
      user_id: userData.user.id,
      player_name: playerName,
      score,
      total,
      elapsed_ms: elapsedMs,
      mistakes,
      format,
      mode,
      verified: true,
    },
    { onConflict: 'id' }
  );

  if (insertErr) {
    return NextResponse.json(
      { error: insertErr.message || 'Impossible d’enregistrer le score.' },
      { status: insertErr.code === '42501' ? 403 : 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
