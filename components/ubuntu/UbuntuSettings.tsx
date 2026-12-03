'use client';

import React, { useState } from 'react';
import {
  Palette,
  Monitor,
  Keyboard,
  Info,
  RotateCcw,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import type { VfsState } from '@/lib/linux/vfs';
import type { UbuntuDesktopPrefs, UbuntuWallpaperId } from '@/components/ubuntu/types';

interface UbuntuSettingsProps {
  prefs: UbuntuDesktopPrefs;
  onUpdatePrefs: (patch: Partial<UbuntuDesktopPrefs>) => void;
  vfs: VfsState;
  onResetVfs: () => void;
}

type SettingsSection = 'appearance' | 'desktop' | 'shortcuts' | 'about';

const WALLPAPER_OPTIONS: Array<{
  id: UbuntuWallpaperId;
  label: string;
  desc: string;
  previewClass: string;
}> = [
  {
    id: 'aubergine',
    label: 'Ubuntu Aubergine Origami',
    desc: 'Dégradé officiel aubergine & mandarine',
    previewClass: 'bg-gradient-to-br from-[#300A24] via-[#77216F] to-[#E95420]',
  },
  {
    id: 'midnight',
    label: 'Ubuntu Midnight Plum',
    desc: 'Mode sombre ardoise & reflets cuivre',
    previewClass: 'bg-gradient-to-br from-[#14141c] via-[#2b152a] to-[#c2491d]',
  },
  {
    id: 'jammy',
    label: 'Jammy Jellyfish Aura',
    desc: 'Violet profond et magenta',
    previewClass: 'bg-gradient-to-tr from-[#2c001e] via-[#5e2750] to-[#dd4814]',
  },
  {
    id: 'amber',
    label: 'Solaire Minimal',
    desc: 'Ambre chaud et anthracite',
    previewClass: 'bg-gradient-to-br from-[#1f2937] via-[#4b1d3f] to-[#f97316]',
  },
];

const SHORTCUTS_LIST = [
  { keys: 'Ctrl + Alt + T', desc: 'Ouvrir un nouveau Terminal GNOME' },
  { keys: 'Alt + F1 / Super', desc: 'Basculer la vue Activités GNOME' },
  { keys: 'Ctrl + H', desc: 'Afficher/masquer les fichiers cachés dans Fichiers' },
  { keys: 'Ctrl + S', desc: 'Enregistrer le fichier courant dans l’Éditeur de texte' },
  { keys: 'Alt + F4', desc: 'Fermer la fenêtre active' },
  { keys: '↑ / ↓', desc: 'Naviguer dans l’historique Bash du Terminal' },
];

export default function UbuntuSettings({
  prefs,
  onUpdatePrefs,
  vfs,
  onResetVfs,
}: UbuntuSettingsProps) {
  const [section, setSection] = useState<SettingsSection>('appearance');
  const gnomeDark = prefs.gnomeDark;

  const surfaceCls = gnomeDark ? 'bg-[#222222] text-slate-100' : 'bg-white text-slate-900';
  const sidebarCls = gnomeDark
    ? 'bg-[#1b1b1b] border-[#333333]'
    : 'bg-slate-50 border-slate-200';
  const cardCls = gnomeDark
    ? 'border-[#383838] bg-[#2a2a2a]'
    : 'border-slate-200 bg-slate-50/70';

  return (
    <div className={`flex h-full min-h-0 flex-col sm:flex-row text-xs ${surfaceCls}`}>
      {/* Left Navigation */}
      <aside
        className={`terminal-scroll flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r ${sidebarCls}`}
      >
        {[
          { id: 'appearance' as const, label: 'Apparence', icon: Palette },
          { id: 'desktop' as const, label: 'Bureau & Dock', icon: Monitor },
          { id: 'shortcuts' as const, label: 'Raccourcis clavier', icon: Keyboard },
          { id: 'about' as const, label: 'À propos', icon: Info },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#E95420] text-white'
                  : 'opacity-80 hover:bg-black/10 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Right Content */}
      <div className="terminal-scroll min-h-0 flex-1 overflow-y-auto p-4 space-y-5">
        {section === 'appearance' && (
          <>
            <div className="space-y-2">
              <h3 className="font-display text-sm font-bold">Style des fenêtres GNOME</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ gnomeDark: false })}
                  className={`flex items-center gap-2 rounded-xl border p-3 text-left ${
                    !gnomeDark
                      ? 'border-[#E95420] bg-[#E95420]/10 font-bold'
                      : cardCls
                  }`}
                >
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>Clair (Ubuntu Light)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ gnomeDark: true })}
                  className={`flex items-center gap-2 rounded-xl border p-3 text-left ${
                    gnomeDark
                      ? 'border-[#E95420] bg-[#E95420]/15 font-bold'
                      : cardCls
                  }`}
                >
                  <Moon className="h-4 w-4 text-purple-400" />
                  <span>Sombre (Yaru Dark)</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-sm font-bold">Fond d’écran du bureau</h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {WALLPAPER_OPTIONS.map((wp) => {
                  const selected = prefs.wallpaper === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ wallpaper: wp.id })}
                      className={`overflow-hidden rounded-xl border text-left transition-colors ${
                        selected
                          ? 'border-[#E95420] ring-2 ring-[#E95420]/30'
                          : cardCls
                      }`}
                    >
                      <div className={`relative h-16 w-full ${wp.previewClass}`}>
                        {selected && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#E95420] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="font-semibold">{wp.label}</div>
                        <div className="text-[11px] opacity-70">{wp.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {section === 'desktop' && (
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold">Comportement du Bureau & Dock</h3>
            <label
              className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${cardCls}`}
            >
              <div>
                <div className="font-semibold">Icônes sur le bureau (~/Bureau)</div>
                <div className="text-[11px] opacity-70">
                  Affiche Dossier personnel, Corbeille et vos fichiers dans ~/Bureau
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.showDesktopIcons}
                onChange={(e) => onUpdatePrefs({ showDesktopIcons: e.target.checked })}
                className="h-4 w-4 accent-[#E95420]"
              />
            </label>

            <label
              className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${cardCls}`}
            >
              <div>
                <div className="font-semibold">Mode Dock compact</div>
                <div className="text-[11px] opacity-70">
                  Réduit la largeur du dock latéral pour agrandir l’espace de travail
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.compactDock}
                onChange={(e) => onUpdatePrefs({ compactDock: e.target.checked })}
                className="h-4 w-4 accent-[#E95420]"
              />
            </label>

            <label
              className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${cardCls}`}
            >
              <div>
                <div className="font-semibold">Afficher les fichiers cachés par défaut</div>
                <div className="text-[11px] opacity-70">
                  Affiche les fichiers commençant par un point (.local, .bashrc)
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.showHiddenFiles}
                onChange={(e) => onUpdatePrefs({ showHiddenFiles: e.target.checked })}
                className="h-4 w-4 accent-[#E95420]"
              />
            </label>
          </div>
        )}

        {section === 'shortcuts' && (
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold">Raccourcis clavier Ubuntu GNOME</h3>
            <div className={`divide-y divide-current/10 rounded-xl border ${cardCls}`}>
              {SHORTCUTS_LIST.map((sc) => (
                <div
                  key={sc.keys}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <span>{sc.desc}</span>
                  <kbd className="rounded-md border border-current/20 bg-black/15 px-2 py-0.5 font-mono text-[11px] font-semibold">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-[#300A24] to-[#E95420] p-4 text-white">
              <div className="font-display text-base font-bold">
                Ubuntu 24.04 LTS · GNOME 46 (LinuxLab)
              </div>
              <p className="mt-0.5 text-[11px] text-white/85">
                Environnement de bureau virtuel synchronisé avec votre système de fichiers Bash.
              </p>
            </div>

            <div className={`divide-y divide-current/10 rounded-xl border ${cardCls}`}>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Nom de l’appareil</span>
                <span className="font-mono font-semibold">linuxlab-station</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Utilisateur actif</span>
                <span className="font-mono font-semibold">{vfs.currentUser}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Répertoire courant</span>
                <span className="font-mono font-semibold">{vfs.cwd}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Noyau</span>
                <span className="font-mono font-semibold">Linux 6.8.0-generic x86_64</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Processus actifs</span>
                <span className="font-mono font-semibold tabular-nums">
                  {vfs.processes.length}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="opacity-70">Commandes en historique</span>
                <span className="font-mono font-semibold tabular-nums">
                  {vfs.history.length}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onResetVfs}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 font-semibold text-rose-400 hover:bg-rose-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réinitialiser le système de fichiers Linux</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
