'use client';

import React, { useState } from 'react';
import {
  Globe,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Plus,
  X,
  BookOpen,
  Terminal as TerminalIcon,
  FolderTree,
  Shield,
  FileCode,
  CheckSquare,
} from 'lucide-react';
import { VfsState, getNodeAtPath } from '@/lib/linux/vfs';
import type { AppTab } from '@/components/TopNav';

interface BrowserTab {
  id: string;
  title: string;
  url: string;
}

interface UbuntuBrowserProps {
  vfs: VfsState;
  gnomeDark: boolean;
  initialUrl?: string;
  onRunInTerminal: (cmd: string) => void;
  onNavigateLinuxLabTab?: (tab: AppTab) => void;
}

const BOOKMARKS = [
  { label: 'Portail LinuxLab', url: 'linuxlab://accueil', icon: Globe },
  { label: 'Mémo Commandes', url: 'linuxlab://memo', icon: TerminalIcon },
  { label: 'Arborescence FHS', url: 'linuxlab://fhs', icon: FolderTree },
  { label: 'Guide Permissions', url: 'linuxlab://chmod', icon: Shield },
  {
    label: 'Page HTML locale',
    url: 'file:///home/etudiant/Téléchargements/page-locale.html',
    icon: FileCode,
  },
];

function titleFromUrl(url: string): string {
  if (url === 'linuxlab://accueil') return 'Accueil LinuxLab';
  if (url === 'linuxlab://memo') return 'Mémo Commandes Bash';
  if (url === 'linuxlab://fhs') return 'Arborescence FHS';
  if (url === 'linuxlab://chmod') return 'Droits & Permissions';
  if (url.startsWith('file://')) {
    return url.slice(7).split('/').pop() || 'Fichier local';
  }
  return url.replace(/^https?:\/\//, '').split('/')[0] || 'Navigation';
}

export default function UbuntuBrowser({
  vfs,
  gnomeDark,
  initialUrl = 'linuxlab://accueil',
  onRunInTerminal,
  onNavigateLinuxLabTab,
}: UbuntuBrowserProps) {
  const [tabs, setTabs] = useState<BrowserTab[]>([
    { id: 'tab-1', title: titleFromUrl(initialUrl), url: initialUrl },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');
  const [urlInput, setUrlInput] = useState<string>(initialUrl);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const navigateTab = (nextUrl: string) => {
    const clean = nextUrl.trim() || 'linuxlab://accueil';
    setUrlInput(clean);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab?.id
          ? { ...t, url: clean, title: titleFromUrl(clean) }
          : t
      )
    );
  };

  const handleNewTab = () => {
    const id = `tab-${Date.now()}`;
    const url = 'linuxlab://accueil';
    setTabs((prev) => [...prev, { id, title: titleFromUrl(url), url }]);
    setActiveTabId(id);
    setUrlInput(url);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length === 1) {
      navigateTab('linuxlab://accueil');
      return;
    }
    const filtered = tabs.filter((t) => t.id !== tabId);
    setTabs(filtered);
    if (activeTabId === tabId) {
      const next = filtered[filtered.length - 1];
      setActiveTabId(next.id);
      setUrlInput(next.url);
    }
  };

  const renderPage = (url: string) => {
    if (url.startsWith('file://')) {
      const vfsPath = url.slice(7);
      const node = getNodeAtPath(vfs, vfsPath, true);
      if (!node || node.type !== 'file') {
        return (
          <div className="mx-auto max-w-xl py-10 text-center space-y-2">
            <p className="text-base font-bold text-rose-400">Fichier introuvable : {vfsPath}</p>
            <p className="text-xs opacity-75">
              Vérifiez le chemin dans le Gestionnaire de fichiers ou via <code>ls {vfsPath}</code>.
            </p>
          </div>
        );
      }
      if (vfsPath.endsWith('.html')) {
        return (
          <div className="mx-auto max-w-3xl space-y-3">
            <div className="flex items-center justify-between text-[11px] opacity-75">
              <span className="font-mono">{vfsPath}</span>
              <span>Rendu local sécurisé (sandbox)</span>
            </div>
            <iframe
              title={node.name}
              srcDoc={`<!doctype html><html><body style="font-family:sans-serif;padding:20px;line-height:1.6;background:#fff;color:#0f172a;">${node.content || ''}</body></html>`}
              sandbox=""
              className="h-72 w-full rounded-xl border border-slate-300 bg-white"
            />
          </div>
        );
      }
      return (
        <div className="mx-auto max-w-3xl space-y-2">
          <div className="font-mono text-xs opacity-70">{vfsPath}</div>
          <pre
            className={`whitespace-pre-wrap rounded-xl border p-4 font-mono text-xs ${
              gnomeDark
                ? 'border-[#3a3a3a] bg-[#161616] text-slate-200'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            {node.content || '(fichier vide)'}
          </pre>
        </div>
      );
    }

    if (url === 'linuxlab://memo') {
      const commands = [
        { cmd: 'ls -la', desc: 'Lister tous les fichiers (y compris cachés) avec droits & inodes' },
        { cmd: 'mkdir -p projet/src', desc: 'Créer une arborescence de dossiers imbriqués' },
        { cmd: 'touch ~/Bureau/note.txt', desc: 'Créer un fichier vide visible instantanément sur le Bureau' },
        { cmd: 'grep -n "Dakar" ~/carnet-adresse', desc: 'Chercher un motif avec numéros de ligne' },
        { cmd: 'find /etc -name "*.conf"', desc: 'Rechercher des fichiers dans l’arborescence' },
        { cmd: 'chmod 755 ~/Téléchargements/exercice-script.sh', desc: 'Rendre un script exécutable' },
      ];
      return (
        <div className="mx-auto max-w-3xl space-y-4">
          <h2 className="font-display text-lg font-bold">Mémo Commandes Essentielles Bash</h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {commands.map((item) => (
              <div
                key={item.cmd}
                className={`rounded-xl border p-3 space-y-2 ${
                  gnomeDark ? 'border-[#3a3a3a] bg-[#262626]' : 'border-slate-200 bg-white'
                }`}
              >
                <code className="block font-mono text-xs font-semibold text-[#E95420]">
                  $ {item.cmd}
                </code>
                <p className="text-[11px] opacity-80">{item.desc}</p>
                <button
                  type="button"
                  onClick={() => onRunInTerminal(item.cmd)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#E95420] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#d84817]"
                >
                  <TerminalIcon className="h-3 w-3" />
                  <span>Tester dans le Terminal</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (url === 'linuxlab://fhs') {
      const dirs = [
        { path: '/', role: 'Racine unique de toute l’arborescence Unix/Linux' },
        { path: '/bin', role: 'Commandes binaires essentielles (bash, ls, cp, mv...)' },
        { path: '/etc', role: 'Fichiers de configuration système (passwd, shadow, fstab, hosts)' },
        { path: '/home/etudiant', role: 'Répertoire personnel (Bureau, Documents, Téléchargements...)' },
        { path: '/dev', role: 'Fichiers spéciaux de périphériques (sda, tty1, null)' },
        { path: '/var/log', role: 'Journaux système et journaux d’authentification (syslog, auth.log)' },
        { path: '/tmp', role: 'Fichiers temporaires partagés (sticky bit 1777)' },
      ];
      return (
        <div className="mx-auto max-w-3xl space-y-4">
          <h2 className="font-display text-lg font-bold">
            Hiérarchie du système de fichiers (FHS)
          </h2>
          <div className="space-y-2">
            {dirs.map((d) => (
              <div
                key={d.path}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                  gnomeDark ? 'border-[#3a3a3a] bg-[#262626]' : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <span className="font-mono text-xs font-bold text-[#E95420]">{d.path}</span>
                  <p className="text-[11px] opacity-80">{d.role}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRunInTerminal(`ls -la ${d.path}`)}
                  className="rounded-md border border-current/20 px-2.5 py-1 font-mono text-[11px] hover:bg-[#E95420] hover:text-white"
                >
                  ls -la {d.path}
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (url === 'linuxlab://chmod') {
      return (
        <div className="mx-auto max-w-2xl space-y-4">
          <h2 className="font-display text-lg font-bold">Comprendre chmod (Octal & Symbolique)</h2>
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              gnomeDark ? 'border-[#3a3a3a] bg-[#262626]' : 'border-slate-200 bg-white'
            }`}
          >
            <p className="text-xs opacity-85">
              Chaque triplet (Propriétaire · Groupe · Autres) additionne <strong>r=4</strong>,{' '}
              <strong>w=2</strong> et <strong>x=1</strong>.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 font-mono text-xs">
              <div className="rounded-lg border border-current/15 p-2.5">
                <div className="font-bold text-[#E95420]">755 (rwxr-xr-x)</div>
                <div className="text-[11px] opacity-75">Scripts & dossiers partagés</div>
              </div>
              <div className="rounded-lg border border-current/15 p-2.5">
                <div className="font-bold text-[#E95420]">644 (rw-r--r--)</div>
                <div className="text-[11px] opacity-75">Fichiers texte standard</div>
              </div>
              <div className="rounded-lg border border-current/15 p-2.5">
                <div className="font-bold text-[#E95420]">700 (rwx------)</div>
                <div className="text-[11px] opacity-75">Dossier privé personnel</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onRunInTerminal('ls -ld ~/Dossier1 ~/Dossier2 ~/Dossier3')}
              className="rounded-lg bg-[#E95420] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d84817]"
            >
              Inspecter Dossier1, Dossier2, Dossier3 dans le Terminal
            </button>
          </div>
        </div>
      );
    }

    // Default portal: linuxlab://accueil or external query summary
    return (
      <div className="mx-auto max-w-3xl space-y-5 py-2">
        <div className="rounded-2xl bg-gradient-to-br from-[#300A24] via-[#5E2750] to-[#E95420] p-6 text-white space-y-2">
          <h2 className="font-display text-xl font-bold">
            Navigateur Ubuntu · Portail LinuxLab
          </h2>
          <p className="text-xs text-white/90">
            Consultez vos fiches Linux hors-ligne, prévisualisez vos fichiers HTML créés dans le VFS ou basculez vers les cours et TP de la plateforme.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => navigateTab('linuxlab://memo')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              gnomeDark
                ? 'border-[#3a3a3a] bg-[#262626] hover:border-[#E95420]'
                : 'border-slate-200 bg-white hover:border-[#E95420]'
            }`}
          >
            <TerminalIcon className="mb-2 h-5 w-5 text-[#E95420]" />
            <div className="font-bold text-sm">Mémo Commandes Linux</div>
            <p className="mt-1 text-[11px] opacity-75">
              Exemples cliquables exécutés directement dans votre Terminal GNOME.
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('file:///home/etudiant/Téléchargements/page-locale.html')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              gnomeDark
                ? 'border-[#3a3a3a] bg-[#262626] hover:border-[#E95420]'
                : 'border-slate-200 bg-white hover:border-[#E95420]'
            }`}
          >
            <FileCode className="mb-2 h-5 w-5 text-emerald-400" />
            <div className="font-bold text-sm">Prévisualiser page-locale.html</div>
            <p className="mt-1 text-[11px] opacity-75">
              Ouvre un vrai fichier HTML stocké dans ~/Téléchargements.
            </p>
          </button>

          {onNavigateLinuxLabTab && (
            <>
              <button
                type="button"
                onClick={() => onNavigateLinuxLabTab('cours')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  gnomeDark
                    ? 'border-[#3a3a3a] bg-[#262626] hover:border-[#E95420]'
                    : 'border-slate-200 bg-white hover:border-[#E95420]'
                }`}
              >
                <BookOpen className="mb-2 h-5 w-5 text-sky-400" />
                <div className="font-bold text-sm">Modules de Cours LinuxLab</div>
                <p className="mt-1 text-[11px] opacity-75">
                  Ouvrir le lecteur de cours complet du programme.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigateLinuxLabTab('exercices')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  gnomeDark
                    ? 'border-[#3a3a3a] bg-[#262626] hover:border-[#E95420]'
                    : 'border-slate-200 bg-white hover:border-[#E95420]'
                }`}
              >
                <CheckSquare className="mb-2 h-5 w-5 text-amber-400" />
                <div className="font-bold text-sm">Travaux Pratiques Guidés</div>
                <p className="mt-1 text-[11px] opacity-75">
                  Passer à l’atelier TP auto-corrigé.
                </p>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const surfaceCls = gnomeDark ? 'bg-[#1e1e1e] text-slate-100' : 'bg-slate-50 text-slate-900';
  const barCls = gnomeDark ? 'bg-[#2b2b2b] border-[#3b3b3b]' : 'bg-white border-slate-200';

  return (
    <div className={`flex h-full min-h-0 flex-col overflow-hidden text-xs ${surfaceCls}`}>
      {/* Tabs Strip */}
      <div className={`terminal-scroll flex items-center gap-1 overflow-x-auto border-b px-2 py-1 ${barCls}`}>
        {tabs.map((tab) => {
          const active = tab.id === activeTab?.id;
          return (
            <div
              key={tab.id}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] ${
                active
                  ? gnomeDark
                    ? 'bg-[#3d3d3d] font-semibold text-white'
                    : 'bg-slate-100 font-semibold text-slate-900'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTabId(tab.id);
                  setUrlInput(tab.url);
                }}
                className="flex items-center gap-1.5"
              >
                <Globe className="h-3 w-3 text-[#E95420]" />
                <span className="max-w-[130px] truncate">{tab.title}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCloseTab(tab.id)}
                aria-label={`Fermer ${tab.title}`}
                className="rounded p-0.5 hover:bg-black/15 dark:hover:bg-white/15"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleNewTab}
          aria-label="Nouvel onglet"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* URL & Controls Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          navigateTab(urlInput);
        }}
        className={`flex items-center gap-1.5 border-b px-2.5 py-1.5 ${barCls}`}
      >
        <button
          type="button"
          onClick={() => navigateTab('linuxlab://accueil')}
          aria-label="Accueil"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => navigateTab(activeTab?.url || 'linuxlab://accueil')}
          aria-label="Actualiser"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <input
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="linuxlab://accueil ou file:///home/etudiant/..."
          className={`min-w-0 flex-1 rounded-full border px-3 py-1 font-mono text-[11px] focus:border-[#E95420] focus:outline-none ${
            gnomeDark
              ? 'border-[#444] bg-[#1a1a1a] text-slate-100'
              : 'border-slate-300 bg-slate-100 text-slate-900'
          }`}
        />
        <ChevronRight className="hidden h-4 w-4 opacity-30 sm:block" />
      </form>

      {/* Bookmarks Bar */}
      <div
        className={`terminal-scroll flex items-center gap-1.5 overflow-x-auto border-b px-2.5 py-1 text-[11px] ${barCls}`}
      >
        {BOOKMARKS.map((bm) => {
          const Icon = bm.icon;
          const active = activeTab?.url === bm.url;
          return (
            <button
              key={bm.url}
              type="button"
              onClick={() => navigateTab(bm.url)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                active
                  ? 'bg-[#E95420]/15 font-semibold text-[#E95420]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{bm.label}</span>
            </button>
          );
        })}
      </div>

      {/* Viewport */}
      <div className="terminal-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {renderPage(activeTab?.url || 'linuxlab://accueil')}
      </div>
    </div>
  );
}
