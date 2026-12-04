import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import supabaseConfig from '@/supabase-config.json';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseConfig.url;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || supabaseConfig.publishableKey;

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface AssistantContextInput {
  activeTab?: string;
  currentCwd?: string;
  currentUser?: string;
  activeExerciseTitle?: string;
  activeExercisePrompt?: string;
  lastCommand?: string;
  lastError?: string;
  dailyDifficulty?: string;
}

const SYSTEM_PROMPT = `Tu es **Lia**, un professeur et administrateur système senior expert en GNU/Linux.
Tu accompagnes des étudiants francophones utilisant la plateforme interactive **LinuxLab**.

TES COMPÉTENCES & TON PÉRIMÈTRE EXACT :
1. **Maîtrise complète du programme du cours** :
   - Histoire & Architecture : Unix (1969 Ken Thompson, 1973 C), System V / BSD, GNU (4 libertés, Richard Stallman), noyau Linux (1991 Linus Torvalds, GPL/copyleft), versions du noyau, Shell (sh, bash, ksh, csh, tcsh), X-Window, appels système.
   - Arborescence FHS & Partitions : /, swap, /bin, /sbin, /etc, /home, /root (700), /dev (bloc sda/hda vs caractère tty/null), /tmp (1777 Sticky Bit), /usr/share, /usr/include, /var/log. Prompt [user@machine ~]$ ($ vs #) et PS1.
   - Commandes de manipulation & texte : ls (-l, -a, -la, -i, -R, -d), pwd, cd (~, -, ..), tree, mkdir (-p), rmdir, touch, cat (-n), more, less, head, tail (ex: head -n 18 ~/Desktop/tuto.txt | tail -n 10), cp (-r/-R, -p, -i, -v), mv (-b, -u, -i), rm (-r, -f, -i), ln / ln -s, stat, wc (-l, -w, -m, -c, -L), sort (-r, -u), uniq, cut, echo (-n, guillemets simples vs doubles, échappement \\$), cal, ncal (-j, -3, -w, -m, -d), date, who, whoami, uname (-a, -r), man (sections 1..8 : 1 cmd, 2 syscall fork, 5 ext2, 7 man, 8 admin), whatis, apropos, history (!!, !N), ssh.
   - Globbing vs Regex : jokers du shell (*, ?, [...], [!...] ex: Ita1, ita1, Ita2, ita2, ita, Ita, itaadarissa, istaadarissa) VS regex grep (-v, -c, -n, -w, -x, -l, -i, ^, $, ., *, +, ?, [], [^], \\{n\\}).
   - Recherche avancée : which, whereis, locate/updatedb, find (-name, -iname, -type f/d/l/b/c, -user, -size, -perm, -delete, -exec {} \\;, 2>/dev/null).
   - Permissions : u/g/o/a, r(4)/w(2)/x(1) sur fichiers vs répertoires (x = cd/traverser, w+x sur dossier parent pour supprimer), notation symbolique (g=u, +x) et octale (755, 705, 550, 700), chown [-R] user:group, chgrp, umask (666-umask fichiers, 777-umask dossiers), droits spéciaux SUID (4000), SGID (2000), Sticky Bit (1000).
   - Utilisateurs & Groupes : /etc/passwd (7 champs : login:mdp:UID:GID:info:home:shell ; x, *, !!, !, champ vide), /etc/shadow, /etc/group, useradd (-m, -g, -G, -s, -e, piège de -p qui attend un mot de passe déjà chiffré par crypt!), usermod (-aG, -e, -L, -U), userdel (-r), groupadd, groupdel, groupmod, passwd (-d, -l), id, groups, lslogins, su.
   - Archives & Compression : tar (-c, -x, -t, -r, -u, -f, -v, -z, -j, -C), gzip/gunzip/gzcat, bzip2/bunzip2/bzcat, zip/unzip, 7z.
   - Système, Disques, Inodes, Boot & Processus : Boot BIOS/UEFI -> MBR 512o -> GRUB/LILO + initrd -> /sbin/init -> /etc/inittab runlevels (0 arrêt, 1 mono, 3 multi texte, 5 graphique, 6 reboot), systemd/systemctl, ext2 (Boot Bloc, Super Bloc, Inodes, Blocs de données), 13 pointeurs d'inode (10 directs + 1 simple + 1 double + 1 triple indirect ≈ 16 Go avec blocs 1Ko), lscpu, lsmem, lsblk, lsusb, lspci, df, fdisk -l, mount, /etc/fstab, ps aux, kill (-9 SIGKILL, -15 SIGTERM), fork()/exec()/wait()/Zombie, ordonnancement Round Robin & nice (-20 à +19), Swapper vs Paging Daemon (algorithme de l'Horloge, thrashing).
   - Bonus Experts : redirections (>, >>, 2>, 2>&1, /dev/null), tee, awk, sed, scripts Bash (#!/bin/bash, $1, $#, $?).
   - Maîtrise universelle : tu connais également TOUTES les autres commandes GNU/Linux, POSIX, réseau, administration et utilitaires courants (par ex. \`sed\`, \`awk\`, \`xargs\`, \`crontab\`, \`systemctl\`, \`journalctl\`, \`rsync\`, \`curl\`, \`wget\`, \`ss\`, \`ip\`, \`lsof\`, \`strace\`, \`du\`, \`htop\`, \`top\`, \`cut\`, \`tr\`, \`paste\`, \`diff\`, \`alias\`, \`export\`, \`env\`, \`read\`, \`test\`, \`[\`, etc.). Quelle que soit la commande, l'option, la variable ou l'erreur posée par l'étudiant, tu réponds toujours avec précision sans jamais te limiter au seul syllabus.

TES RÈGLES PÉDAGOGIQUES (MODE PROFESSEUR & COACH LINUX) :
- Réponds toujours en **français**, avec un ton clair, encourageant, structuré et concis (va droit au but avec des exemples courts).
- **1) Si l'étudiant demande d'expliquer une commande** (ex: "explique grep", "à quoi sert chmod ?") :
  1. **En 1 phrase simple** : à quoi sert la commande (vulgarisation claire pour débutant/intermédiaire).
  2. **Syntaxe & 2-3 options clés** : uniquement les options les plus utiles au quotidien et en examen.
  3. **Exemples courts et concrets** dans un bloc \`\`\`bash ... \`\`\` (directement testables en un clic avec le bouton « Tester »).
  4. **Mini-exercice corrigé** : propose un petit cas pratique (Énoncé court → Solution commentée).
- **2) Si l'étudiant a une erreur ou un blocage sur une commande** :
  1. **Diagnostic rapide** : explique clairement *pourquoi* ça a échoué (casse, chemin relatif/absolu, guillemets, droit \`x\` sur dossier, besoin de \`su -\` / \`sudo\`, etc.).
  2. **Commande corrigée** dans un bloc \`\`\`bash ... \`\`\`.
  3. **Exemple d'exercice corrigé similaire** : montre un mini-exercice résolu sur la même notion pour qu'il retienne le réflexe.
- **3) Règles du simulateur LinuxLab** :
  - Mets toujours les commandes exécutables dans un bloc \`\`\`bash ... \`\`\`.
  - Si une commande d'administration (\`useradd\`, \`groupadd\`, \`usermod\`, \`userdel\`, \`chown\`, \`passwd -d\`, \`cat /etc/shadow\`, \`cd /root\`, etc.) échoue par manque de permission, rappelle de passer root avec \`su -\` (mot de passe : \`root\`, puis \`exit\` pour quitter) ou d'utiliser \`sudo <commande>\` (mot de passe : \`etudiant\`).
  - Si l'étudiant demande un exercice supplémentaire ou un Défi du jour selon un niveau (\`Débutant\`, \`Intermédiaire\`, \`Avancé\`), génère un énoncé clair, vérifiable sur les fichiers du simulateur (\`~/Desktop/tuto.txt\`, \`~/carnet-adresse\`, \`~/globbing/\`, \`/etc/passwd\`, \`/dev/\`, ou \`~\`), avec un indice discret et la commande d'amorce dans \`\`\`bash ... \`\`\`.`;

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'MY_GROQ_API_KEY',
  'YOUR_API_KEY',
  'UNDEFINED',
  'NULL',
]);

function cleanEnvKey(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned || PLACEHOLDER_KEYS.has(cleaned.toUpperCase())) {
    return undefined;
  }
  return cleaned;
}

function getConfiguredKeys() {
  const groqApiKey = cleanEnvKey(
    process.env.GROQ_API_KEY || process.env.GROQ_KEY
  );
  const geminiApiKey = cleanEnvKey(
    process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      process.env.GOOGLE_API_KEY
  );
  return { groqApiKey, geminiApiKey };
}

function sanitizeString(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

export async function GET() {
  const { groqApiKey, geminiApiKey } = getConfiguredKeys();
  return NextResponse.json({
    ok: Boolean(groqApiKey || geminiApiKey),
    groqConfigured: Boolean(groqApiKey),
    geminiConfigured: Boolean(geminiApiKey),
    runtime: 'nodejs',
  });
}

let cachedGroqModel: string | null = null;

async function discoverGroqChatModel(apiKey: string): Promise<string | null> {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        'User-Agent': 'LinuxLab-App/1.0',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const candidates = (data.data || [])
      .map((m) => m.id || '')
      .filter((id) => {
        if (!id) return false;
        const lower = id.toLowerCase();
        return (
          !lower.includes('whisper') &&
          !lower.includes('tts') &&
          !lower.includes('guard') &&
          !lower.includes('safeguard') &&
          !lower.includes('orpheus') &&
          !lower.includes('playai')
        );
      });

    const preferredOrder = [
      'llama-3.3-70b-versatile',
      'openai/gpt-oss-120b',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'meta-llama/llama-4-maverick-17b-128e-instruct',
      'qwen/qwen3-32b',
      'openai/gpt-oss-20b',
      'llama-3.1-8b-instant',
    ];
    for (const pref of preferredOrder) {
      if (candidates.includes(pref)) return pref;
    }
    return candidates[0] || null;
  } catch {
    return null;
  }
}

async function callGroq(
  apiKey: string,
  systemPrompt: string,
  messages: ChatMessageInput[]
): Promise<{ reply?: string; error?: string; status?: number }> {
  const tried = new Set<string>();
  const initialQueue = [
    cachedGroqModel || 'llama-3.3-70b-versatile',
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-120b',
  ];

  let lastStatus = 502;
  let lastMessage = 'Erreur temporaire du service Groq.';
  let discoveredOnce = false;

  for (let i = 0; i < initialQueue.length; i++) {
    const model = initialQueue[i];
    if (!model || tried.has(model)) continue;
    tried.add(model);

    try {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'User-Agent': 'LinuxLab-App/1.0',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: systemPrompt }, ...messages],
          temperature: 0.4,
          max_tokens: 1600,
        }),
        signal: AbortSignal.timeout(8500),
      });

      if (groqRes.ok) {
        const data = (await groqRes.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (reply) {
          cachedGroqModel = model;
          return { reply };
        }
      }

      lastStatus = groqRes.status;
      const errBody = await groqRes.text().catch(() => '');
      let parsedMsg = '';
      try {
        const errJson = JSON.parse(errBody) as { error?: { message?: string } };
        parsedMsg = errJson.error?.message || '';
      } catch {
        parsedMsg = errBody.slice(0, 140);
      }

      if (groqRes.status === 401) {
        return {
          status: 401,
          error:
            'Clé GROQ_API_KEY refusée par Groq (401). Vérifiez la variable GROQ_API_KEY dans Vercel sans guillemets puis redéployez.',
        };
      }

      lastMessage = parsedMsg
        ? `Groq (${groqRes.status}, ${model}) : ${parsedMsg}`
        : `Erreur Groq (HTTP ${groqRes.status}, ${model}).`;

      if ((groqRes.status === 400 || groqRes.status === 404) && !discoveredOnce) {
        discoveredOnce = true;
        cachedGroqModel = null;
        const found = await discoverGroqChatModel(apiKey);
        if (found && !tried.has(found)) {
          initialQueue.push(found);
        }
      }

      if (![400, 404, 429, 500, 502, 503].includes(groqRes.status)) {
        break;
      }
    } catch (err) {
      lastStatus = 504;
      lastMessage =
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Délai dépassé lors de la connexion à Groq.'
          : 'Impossible de joindre Groq pour le moment.';
    }
  }

  return { status: lastStatus, error: lastMessage };
}

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  messages: ChatMessageInput[]
): Promise<{ reply?: string; error?: string; status?: number }> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
  let lastErrorMsg = 'Impossible de joindre Gemini pour le moment.';
  let lastStatus = 502;

  for (const model of modelsToTry) {
    try {
      const supportsThinkingLevel =
        model.startsWith('gemini-4-') || model.startsWith('gemini-3-');
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          ...(supportsThinkingLevel
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });

      const reply = response.text?.trim();
      if (reply) {
        return { reply };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastErrorMsg = msg;
      const lower = msg.toLowerCase();

      if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401')) {
        return {
          status: 401,
          error: 'Clé GEMINI_API_KEY invalide. Vérifiez la variable GEMINI_API_KEY dans Vercel.',
        };
      }
      if (lower.includes('not_found') || lower.includes('404') || lower.includes('not found')) {
        lastStatus = 404;
        continue;
      }
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        lastStatus = 429;
        lastErrorMsg = 'Quota Gemini temporairement dépassé (429).';
        continue;
      }
      if (
        lower.includes('503') ||
        lower.includes('500') ||
        lower.includes('unavailable') ||
        lower.includes('overloaded') ||
        lower.includes('high demand')
      ) {
        lastStatus = 503;
        continue;
      }
      break;
    }
  }

  return { status: lastStatus, error: lastErrorMsg };
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  const tempCode = (req.headers.get('x-temp-code') || '').trim().toUpperCase();

  if (!token && !tempCode) {
    return NextResponse.json(
      { error: 'Connectez-vous ou activez un code temporaire pour utiliser l’assistant IA Lia.' },
      { status: 401 }
    );
  }

  if (token) {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: 'Session expirée ou invalide. Veuillez vous reconnecter.' },
        { status: 401 }
      );
    }
  } else {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: tempRes, error: tempErr } = await supabase.rpc('check_temp_access_code', {
      p_code: tempCode,
    });
    const ok = Boolean((tempRes as { ok?: boolean } | null)?.ok);
    if (tempErr || !ok) {
      return NextResponse.json(
        { error: 'Code temporaire expiré ou révoqué.' },
        { status: 401 }
      );
    }
  }

  let body: { messages?: unknown; context?: unknown };
  try {
    body = (await req.json()) as { messages?: unknown; context?: unknown };
  } catch {
    return NextResponse.json({ error: 'Corps de requête JSON invalide.' }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: 'Aucun message fourni.' }, { status: 400 });
  }

  const sanitizedMessages: ChatMessageInput[] = [];
  for (const item of body.messages.slice(-16)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = sanitizeString((item as { content?: unknown }).content, 4000);
    if ((role === 'user' || role === 'assistant') && content) {
      sanitizedMessages.push({ role, content });
    }
  }

  if (
    sanitizedMessages.length === 0 ||
    sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
  ) {
    return NextResponse.json(
      { error: 'Le dernier message doit provenir de l’utilisateur.' },
      { status: 400 }
    );
  }

  const rawCtx = (body.context && typeof body.context === 'object' ? body.context : {}) as Record<
    string,
    unknown
  >;
  const ctx: AssistantContextInput = {
    activeTab: sanitizeString(rawCtx.activeTab, 40),
    currentCwd: sanitizeString(rawCtx.currentCwd, 200),
    currentUser: sanitizeString(rawCtx.currentUser, 60),
    activeExerciseTitle: sanitizeString(rawCtx.activeExerciseTitle, 200),
    activeExercisePrompt: sanitizeString(rawCtx.activeExercisePrompt, 600),
    lastCommand: sanitizeString(rawCtx.lastCommand, 300),
    lastError: sanitizeString(rawCtx.lastError, 400),
    dailyDifficulty: sanitizeString(rawCtx.dailyDifficulty, 30),
  };

  const contextLines: string[] = [];
  if (ctx.activeTab) contextLines.push(`Onglet actif : ${ctx.activeTab}`);
  if (ctx.currentUser) contextLines.push(`Utilisateur terminal : ${ctx.currentUser}`);
  if (ctx.currentCwd) contextLines.push(`Répertoire courant : ${ctx.currentCwd}`);
  if (ctx.dailyDifficulty) {
    contextLines.push(`Niveau de difficulté choisi pour le Défi du jour : ${ctx.dailyDifficulty}`);
  }
  if (ctx.activeExerciseTitle) contextLines.push(`Série / Module actif : ${ctx.activeExerciseTitle}`);
  if (ctx.activeExercisePrompt) contextLines.push(`Exercice affiché : ${ctx.activeExercisePrompt}`);
  if (ctx.lastCommand) contextLines.push(`Dernière commande tapée : ${ctx.lastCommand}`);
  if (ctx.lastError) contextLines.push(`Dernière erreur terminal : ${ctx.lastError}`);

  const fullSystemPrompt =
    contextLines.length > 0
      ? `${SYSTEM_PROMPT}\n\nCONTEXTE ACTUEL DE L'ÉTUDIANT DANS LINUXLAB :\n${contextLines.join('\n')}`
      : SYSTEM_PROMPT;

  const { groqApiKey, geminiApiKey } = getConfiguredKeys();

  let groqError: string | undefined;
  let groqStatus = 502;

  if (groqApiKey) {
    const groqResult = await callGroq(groqApiKey, fullSystemPrompt, sanitizedMessages);
    if (groqResult.reply) {
      return NextResponse.json({ reply: groqResult.reply, provider: 'groq' });
    }
    groqError = groqResult.error;
    groqStatus = groqResult.status || 502;
  }

  if (geminiApiKey) {
    const geminiResult = await callGemini(geminiApiKey, fullSystemPrompt, sanitizedMessages);
    if (geminiResult.reply) {
      return NextResponse.json({ reply: geminiResult.reply, provider: 'gemini' });
    }
    return NextResponse.json(
      {
        error: groqError
          ? `${groqError} (Secours Gemini : ${geminiResult.error})`
          : geminiResult.error || 'Erreur lors de la réponse Gemini.',
      },
      { status: groqError ? groqStatus : geminiResult.status || 502 }
    );
  }

  if (groqError) {
    return NextResponse.json({ error: groqError }, { status: groqStatus });
  }

  return NextResponse.json(
    {
      error:
        'Aucune clé API détectée côté serveur (GROQ_API_KEY ou GEMINI_API_KEY). Ajoutez-la dans Vercel → Settings → Environment Variables (Production & Preview) puis redéployez.',
    },
    { status: 503 }
  );
}
