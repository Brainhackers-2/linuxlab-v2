'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Play,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  Star,
  ChevronDown,
  ChevronUp,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  COMMANDS_ATLAS,
  COMMAND_CATEGORIES,
  CommandCategory,
  CommandEntry,
} from '@/lib/data/commands';
import { useFavoriteCommands } from '@/lib/favorites';

interface CommandAtlasProps {
  onRunInTerminal: (command: string) => void;
  onAskLia: (question: string, meta?: { title: string; prompt: string }) => void;
  initialQuery?: string;
}

interface CommandCardProps {
  cmd: CommandEntry;
  isFavorite: boolean;
  highlightFavorite?: boolean;
  onToggleFavorite: (name: string) => void;
  onRunInTerminal: (command: string) => void;
  onAskLia: (question: string, meta?: { title: string; prompt: string }) => void;
}

function CommandCard({
  cmd,
  isFavorite,
  highlightFavorite = false,
  onToggleFavorite,
  onRunInTerminal,
  onAskLia,
}: CommandCardProps) {
  return (
    <div
      className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 transition-colors sm:p-5 ${
        highlightFavorite
          ? 'border-amber-200/90 bg-white shadow-2xs dark:border-amber-800/60 dark:bg-slate-900'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="space-y-3 min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                {cmd.name}
              </h3>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                · {cmd.category}
              </span>
              {cmd.requiresRoot && (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  <ShieldAlert className="h-3 w-3" />
                  <span>root requis</span>
                </span>
              )}
            </div>
            <p className="mt-1 break-all font-mono text-xs text-sky-700 dark:text-sky-400">
              {cmd.syntax}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(cmd.name)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Retirer ${cmd.name} des favoris`
                  : `Ajouter ${cmd.name} aux favoris`
              }
              title={
                isFavorite
                  ? `Retirer ${cmd.name} des favoris`
                  : `Marquer ${cmd.name} comme favorite`
              }
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 ${
                isFavorite
                  ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-amber-600 dark:hover:text-amber-300'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isFavorite ? 'fill-amber-400 text-amber-500 dark:fill-amber-400 dark:text-amber-400' : ''
                }`}
              />
              <span className="sr-only sm:not-sr-only">
                {isFavorite ? 'Favori' : 'Favoris'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                onAskLia(
                  `Explique-moi la commande Linux "${cmd.name}" (${cmd.syntax}), ses options principales et donne-moi 2 exemples concrets dont un piège d'examen.`,
                  { title: `Commande ${cmd.name}`, prompt: cmd.syntax }
                )
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
              title="Demander une explication à Lia"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Lia</span>
            </button>
            <button
              type="button"
              onClick={() => onRunInTerminal(cmd.example)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 sm:min-h-0 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Tester</span>
            </button>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {cmd.summary}
        </p>

        {cmd.options.length > 0 && (
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50">
            {cmd.options.map((opt) => (
              <div key={opt.flag} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                <code className="shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {opt.flag}
                </code>
                <span className="text-slate-400 dark:text-slate-500">—</span>
                <span className="min-w-0 flex-1 break-words text-slate-600 dark:text-slate-300">{opt.desc}</span>
              </div>
            ))}
          </div>
        )}

        {cmd.examTrap && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="min-w-0 break-words">{cmd.examTrap}</span>
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Exemple :{' '}
        </span>
        <code className="break-all font-mono text-xs text-slate-800 dark:text-slate-200">$ {cmd.example}</code>
      </div>
    </div>
  );
}

function matchesSearchQuery(cmd: CommandEntry, q: string): boolean {
  if (!q) return true;
  return (
    cmd.name.toLowerCase().includes(q) ||
    cmd.summary.toLowerCase().includes(q) ||
    cmd.syntax.toLowerCase().includes(q) ||
    cmd.options.some(
      (o) => o.flag.toLowerCase().includes(q) || o.desc.toLowerCase().includes(q)
    )
  );
}

export default function CommandAtlas({
  onRunInTerminal,
  onAskLia,
  initialQuery,
}: CommandAtlasProps) {
  const [query, setQuery] = useState(initialQuery || '');
  const [category, setCategory] = useState<'Toutes' | CommandCategory>('Toutes');
  const [favoritesCollapsed, setFavoritesCollapsed] = useState(false);

  const { favorites, toggleFavorite, clearFavorites } = useFavoriteCommands();

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const commandByName = useMemo(() => {
    const map = new Map<string, CommandEntry>();
    for (const cmd of COMMANDS_ATLAS) {
      map.set(cmd.name, cmd);
    }
    return map;
  }, []);

  const allFavoriteCommands = useMemo(() => {
    const list: CommandEntry[] = [];
    for (const name of favorites) {
      const cmd = commandByName.get(name);
      if (cmd) list.push(cmd);
    }
    return list;
  }, [favorites, commandByName]);

  const displayedFavorites = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allFavoriteCommands;
    return allFavoriteCommands.filter((cmd) => matchesSearchQuery(cmd, q));
  }, [allFavoriteCommands, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMMANDS_ATLAS.filter((cmd) => {
      const matchCat = category === 'Toutes' || cmd.category === category;
      if (!matchCat) return false;
      return matchesSearchQuery(cmd, q);
    });
  }, [query, category]);

  const hasActiveQuery = query.trim().length > 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Search & Category Filter Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 transition-colors sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
              Atlas des Commandes GNU/Linux
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Référence complète des commandes du cours, options d’examen et exemples exécutables.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-800 tabular-nums dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
              <Star className="h-3 w-3 fill-amber-400 text-amber-500 dark:text-amber-400" />
              <span>
                {allFavoriteCommands.length} favori{allFavoriteCommands.length > 1 ? 's' : ''}
              </span>
            </span>
            <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {filtered.length} commande{filtered.length > 1 ? 's' : ''} affichée{filtered.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une commande (find, sed, chmod...)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
          </div>
          {query.trim() && (
            <button
              type="button"
              onClick={() =>
                onAskLia(
                  `Explique-moi en détail la commande ou notion Linux "${query.trim()}" : rôle, syntaxe, options principales, exemples concrets exécutables et pièges d'examen.`,
                  { title: 'Atlas des Commandes', prompt: query.trim() }
                )
              }
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-400 dark:text-white" />
              <span>Expliquer « {query.trim()} » avec Lia</span>
            </button>
          )}
        </div>

        <div className="terminal-scroll flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {COMMAND_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mes Favoris Section at the top of the Atlas */}
      <section
        aria-labelledby="atlas-favorites-heading"
        className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 transition-colors sm:p-5 dark:border-amber-900/50 dark:bg-amber-950/15"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/60 dark:text-amber-300">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3
                  id="atlas-favorites-heading"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Mes Favoris
                </h3>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-xs font-semibold text-amber-800 tabular-nums dark:bg-amber-900/60 dark:text-amber-200">
                  {hasActiveQuery
                    ? `${displayedFavorites.length}/${allFavoriteCommands.length}`
                    : allFavoriteCommands.length}
                </span>
              </div>
              {allFavoriteCommands.length === 0 && (
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Cliquez sur l’étoile d’une commande ci-dessous pour l’épingler ici en accès rapide.
                </p>
              )}
            </div>
          </div>

          {allFavoriteCommands.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearFavorites}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                title="Retirer toutes les commandes favorites"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Tout retirer</span>
              </button>
              <button
                type="button"
                onClick={() => setFavoritesCollapsed((prev) => !prev)}
                aria-expanded={!favoritesCollapsed}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {favoritesCollapsed ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Afficher</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Réduire</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <AnimatePresence initial={false}>
          {allFavoriteCommands.length > 0 && !favoritesCollapsed && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              {displayedFavorites.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Aucune commande favorite ne correspond à « <span className="font-mono">{query.trim()}</span> ».
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {displayedFavorites.map((cmd) => (
                    <CommandCard
                      key={`fav-${cmd.name}`}
                      cmd={cmd}
                      isFavorite={true}
                      highlightFavorite={true}
                      onToggleFavorite={toggleFavorite}
                      onRunInTerminal={onRunInTerminal}
                      onAskLia={onAskLia}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Main Command Catalog Grid */}
      <div className="space-y-3">
        {allFavoriteCommands.length > 0 && (
          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {category === 'Toutes' ? 'Toutes les commandes' : `Catégorie · ${category}`}
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums dark:text-slate-500">
              {filtered.length} résultat{filtered.length > 1 ? 's' : ''}
            </span>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              « <strong className="font-mono text-slate-900 dark:text-slate-100">{query}</strong> » ne figure pas dans la liste rapide, mais <strong>Lia</strong> connaît toutes les commandes GNU/Linux.
            </p>
            <button
              type="button"
              onClick={() =>
                onAskLia(
                  `Explique-moi la commande GNU/Linux "${query.trim()}" : à quoi elle sert, sa syntaxe, ses options clés, 2 exemples concrets et les pièges à éviter.`,
                  { title: 'Commande hors atlas', prompt: query.trim() }
                )
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Sparkles className="h-4 w-4" />
              <span>Demander à Lia d’expliquer « {query.trim()} »</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((cmd) => (
              <CommandCard
                key={cmd.name}
                cmd={cmd}
                isFavorite={favoriteSet.has(cmd.name)}
                onToggleFavorite={toggleFavorite}
                onRunInTerminal={onRunInTerminal}
                onAskLia={onAskLia}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

