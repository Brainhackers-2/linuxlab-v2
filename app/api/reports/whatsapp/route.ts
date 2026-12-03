import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import supabaseConfig from '../../../../supabase-config.json';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseConfig.url;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || supabaseConfig.publishableKey;

interface WhatsAppRecipientInput {
  userId: string;
  name: string;
  whatsappNumber: string;
  rank: number;
  score: number;
  tpCount: number;
  modulesCount: number;
}

type ReportFreq = 'every_two_days' | 'weekly' | 'manual';

interface DispatchResultItem {
  userId: string;
  memberName: string;
  whatsappNumber: string;
  status: 'sent' | 'manual_link' | 'failed';
  waLink?: string;
  webLink?: string;
  error?: string;
}

function normalizePhone(raw: string): string | null {
  let cleaned = String(raw || '').trim().replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (!cleaned.startsWith('+') && /^\d{8,15}$/.test(cleaned)) {
    cleaned = `+${cleaned}`;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function getFrequencyText(freq: ReportFreq): string {
  if (freq === 'every_two_days') return 'Tous les 2 jours';
  if (freq === 'weekly') return 'Hebdomadaire';
  return 'Manuel';
}

function buildPersonalizedMessage(
  recipient: WhatsAppRecipientInput,
  frequency: ReportFreq,
  topSummary: string
): string {
  const safeName = recipient.name.trim().slice(0, 80) || 'Membre';
  const lines = [
    `Bonjour ${safeName},`,
    `Voici votre rapport de classement LinuxLab (${getFrequencyText(frequency)}) :`,
    `- Votre rang : #${recipient.rank}`,
    `- Score total : ${recipient.score} pts (${recipient.tpCount} TP · ${recipient.modulesCount} cours)`,
  ];
  if (topSummary.trim()) {
    lines.push('', 'Top du classement :', topSummary.trim().slice(0, 600));
  }
  lines.push('', 'Continuez votre pratique sur LinuxLab !');
  return lines.join('\n');
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Authentification requise.' },
        { status: 401 }
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return NextResponse.json(
        { error: 'Jeton d’authentification manquant.' },
        { status: 401 }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: 'Session expirée ou invalide.' },
        { status: 401 }
      );
    }

    const { data: callerProfile, error: profErr } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profErr || !callerProfile || callerProfile.role !== 'admin') {
      return NextResponse.json(
        { error: 'Accès refusé : rôle administrateur requis.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      recipients?: unknown;
      topSummary?: unknown;
      frequency?: unknown;
    } | null;

    if (!body || !Array.isArray(body.recipients) || body.recipients.length === 0) {
      return NextResponse.json(
        { error: 'Aucun destinataire valide fourni.' },
        { status: 400 }
      );
    }

    const frequency: ReportFreq =
      body.frequency === 'every_two_days' || body.frequency === 'weekly'
        ? body.frequency
        : 'manual';

    const topSummary =
      typeof body.topSummary === 'string' ? body.topSummary.slice(0, 600) : '';

    const rawRecipients = body.recipients.slice(0, 100);
    const recipients: WhatsAppRecipientInput[] = [];
    for (const item of rawRecipients) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const userId = typeof obj.userId === 'string' ? obj.userId.slice(0, 64) : '';
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : 'Membre';
      const whatsappNumber =
        typeof obj.whatsappNumber === 'string' ? obj.whatsappNumber.slice(0, 32) : '';
      const rank =
        typeof obj.rank === 'number' && Number.isFinite(obj.rank)
          ? Math.max(1, Math.floor(obj.rank))
          : 1;
      const score =
        typeof obj.score === 'number' && Number.isFinite(obj.score)
          ? Math.max(0, Math.floor(obj.score))
          : 0;
      const tpCount =
        typeof obj.tpCount === 'number' && Number.isFinite(obj.tpCount)
          ? Math.max(0, Math.floor(obj.tpCount))
          : 0;
      const modulesCount =
        typeof obj.modulesCount === 'number' && Number.isFinite(obj.modulesCount)
          ? Math.max(0, Math.floor(obj.modulesCount))
          : 0;

      if (userId) {
        recipients.push({
          userId,
          name,
          whatsappNumber,
          rank,
          score,
          tpCount,
          modulesCount,
        });
      }
    }

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: 'Liste de destinataires vide.' },
        { status: 400 }
      );
    }

    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
    const cloudApiConfigured = Boolean(
      accessToken && phoneNumberId && /^\d{5,30}$/.test(phoneNumberId)
    );

    const results: DispatchResultItem[] = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const r of recipients) {
      const normalized = normalizePhone(r.whatsappNumber);
      if (!normalized) {
        failedCount += 1;
        results.push({
          userId: r.userId,
          memberName: r.name,
          whatsappNumber: r.whatsappNumber || 'Manquant',
          status: 'failed',
          error: 'Numéro WhatsApp absent ou invalide.',
        });
        continue;
      }

      const textBody = buildPersonalizedMessage(r, frequency, topSummary);
      const digits = normalized.replace(/[^\d]/g, '');
      const encodedText = encodeURIComponent(textBody);
      const waLink = `https://wa.me/${digits}?text=${encodedText}`;
      const webLink = `https://web.whatsapp.com/send?phone=${digits}&text=${encodedText}`;

      if (!cloudApiConfigured) {
        sentCount += 1;
        results.push({
          userId: r.userId,
          memberName: r.name,
          whatsappNumber: normalized,
          status: 'manual_link',
          waLink,
          webLink,
        });
        continue;
      }

      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: digits,
              type: 'text',
              text: {
                preview_url: false,
                body: textBody,
              },
            }),
          }
        );

        if (!metaRes.ok) {
          failedCount += 1;
          results.push({
            userId: r.userId,
            memberName: r.name,
            whatsappNumber: normalized,
            status: 'failed',
            waLink,
            webLink,
            error: `WhatsApp Cloud API HTTP ${metaRes.status}`,
          });
        } else {
          sentCount += 1;
          results.push({
            userId: r.userId,
            memberName: r.name,
            whatsappNumber: normalized,
            status: 'sent',
            waLink,
            webLink,
          });
        }
      } catch {
        failedCount += 1;
        results.push({
          userId: r.userId,
          memberName: r.name,
          whatsappNumber: normalized,
          status: 'failed',
          waLink,
          webLink,
          error: 'Erreur réseau WhatsApp Cloud API.',
        });
      }
    }

    return NextResponse.json({
      mode: cloudApiConfigured ? 'cloud_api' : 'wa_me_fallback',
      cloudApiConfigured,
      totalRecipients: recipients.length,
      sentCount,
      failedCount,
      results,
    });
  } catch {
    return NextResponse.json(
      { error: 'Erreur serveur lors de l’envoi WhatsApp.' },
      { status: 500 }
    );
  }
}
