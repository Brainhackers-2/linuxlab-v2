'use client';

import React, { useMemo, useState } from 'react';
import {
  Home,
  Monitor,
  FileText,
  Download,
  Image as ImageIcon,
  Music,
  Video,
  Trash2,
  HardDrive,
  Folder,
  FolderPlus,
  FilePlus,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Search,
  LayoutGrid,
  List,
  Eye,
  EyeOff,
  Copy,
  Scissors,
  ClipboardPaste,
  Pencil,
  RotateCcw,
  Terminal as TerminalIcon,
  Shield,
  FolderInput,
  X,
  Check,
  FileCode,
  Link2,
  Play,
} from 'lucide-react';
import { VfsState, formatMode, formatOctal, getNodeAtPath } from '@/lib/linux/vfs';
import {
  listDirectory,
  listTrashItems,
  createDirectoryGui,
  createFileGui,
  renameNodeGui,
  copyNodeGui,
  moveNodeGui,
  moveToTrashGui,
  restoreFromTrashGui,
  deleteFromTrashPermanentlyGui,
  emptyTrashGui,
  chmodNodeGui,
  DirectoryEntryItem,
  TrashEntryItem,
} from '@/lib/linux/desktopVfs';
import type { ClipboardItemState } from '@/components/ubuntu/types';

interface UbuntuFileManagerProps {
  vfs: VfsState;
  onUpdateVfs: (nextVfs: VfsState) => void;
  initialPath?: string;
  gnomeDark: boolean;
  defaultShowHidden?: boolean;
  clipboard: ClipboardItemState | null;
  onSetClipboard: (item: ClipboardItemState | null) => void;
  onOpenFileInEditor: (filePath: string) => void;
  onOpenFileInBrowser: (filePath: string) => void;
  onOpenPathInTerminal: (dirPath: string) => void;
  onSyncTerminalCwd?: (dirPath: string) => void;
  onRunScriptInTerminal?: (filePath: string) => void;
}

const VIRTUAL_TRASH_PATH = 'trash:///';

export default function UbuntuFileManager({
  vfs,
  onUpdateVfs,
  initialPath,
  gnomeDark,
  defaultShowHidden = false,
  clipboard,
  onSetClipboard,
  onOpenFileInEditor,
  onOpenFileInBrowser,
  onOpenPathInTerminal,
  onSyncTerminalCwd,
  onRunScriptInTerminal,
}: UbuntuFileManagerProps) {
  const homeDir = vfs.env.HOME || `/home/${vfs.currentUser}`;
  const startPath = initialPath || homeDir;

  const [history, setHistory] = useState<string[]>([startPath]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const currentPath = history[historyIndex] || startPath;
  const [followTerminal, setFollowTerminal] = useState<boolean>(true);
  const [prevTerminalCwd, setPrevTerminalCwd] = useState<string>(vfs.cwd);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showHidden, setShowHidden] = useState<boolean>(defaultShowHidden);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Dialog states
  const [createModal, setCreateModal] = useState<'folder' | 'file' | null>(null);
  const [createName, setCreateName] = useState<string>('');
  const [renameTarget, setRenameTarget] = useState<DirectoryEntryItem | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');
  const [moveTarget, setMoveTarget] = useState<DirectoryEntryItem | null>(null);
  const [moveDestDir, setMoveDestDir] = useState<string>(`${homeDir}/Documents`);
  const [propsItem, setPropsItem] = useState<DirectoryEntryItem | null>(null);
  const [propsModeInput, setPropsModeInput] = useState<string>('644');

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: DirectoryEntryItem | null;
  } | null>(null);

  if (vfs.cwd !== prevTerminalCwd) {
    setPrevTerminalCwd(vfs.cwd);
    if (followTerminal && vfs.cwd && vfs.cwd !== currentPath) {
      const nextHist = history.slice(0, historyIndex + 1);
      nextHist.push(vfs.cwd);
      setHistory(nextHist);
      setHistoryIndex(nextHist.length - 1);
      setSelectedPath(null);
      setContextMenu(null);
    }
  }

  const isTrashView = currentPath === VIRTUAL_TRASH_PATH;
  const currentDirExists = isTrashView || Boolean(getNodeAtPath(vfs, currentPath, true));

  const navigateTo = (targetPath: string) => {
    setContextMenu(null);
    setSelectedPath(null);
    setFeedback(null);
    if (targetPath === currentPath) return;
    const nextHist = history.slice(0, historyIndex + 1);
    nextHist.push(targetPath);
    setHistory(nextHist);
    setHistoryIndex(nextHist.length - 1);
  };

  const goBack = () => {
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
      setSelectedPath(null);
    }
  };

  const goForward = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex((i) => i + 1);
      setSelectedPath(null);
    }
  };

  const goParent = () => {
    if (isTrashView || currentPath === '/') return;
    const idx = currentPath.lastIndexOf('/');
    const parent = idx <= 0 ? '/' : currentPath.slice(0, idx);
    navigateTo(parent);
  };

  const trashItems = useMemo(() => listTrashItems(vfs), [vfs]);

  const entries = useMemo(() => {
    if (isTrashView) return [];
    const raw = listDirectory(vfs, currentPath, showHidden);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((item) => item.name.toLowerCase().includes(q));
  }, [vfs, currentPath, showHidden, searchQuery, isTrashView]);

  const filteredTrash = useMemo(() => {
    if (!isTrashView) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return trashItems;
    return trashItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [isTrashView, trashItems, searchQuery]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.path === selectedPath) ?? null,
    [entries, selectedPath]
  );

  const cwdShortLabel =
    vfs.cwd === homeDir
      ? '~'
      : vfs.cwd === '/'
        ? '/'
        : vfs.cwd.split('/').filter(Boolean).pop() || vfs.cwd;

  const sidebarPlaces = [
    { label: `Terminal (${cwdShortLabel})`, path: vfs.cwd || homeDir, icon: TerminalIcon },
    { label: 'Dossier personnel', path: homeDir, icon: Home },
    { label: 'Bureau', path: `${homeDir}/Bureau`, icon: Monitor },
    { label: 'Documents', path: `${homeDir}/Documents`, icon: FileText },
    { label: 'Téléchargements', path: `${homeDir}/Téléchargements`, icon: Download },
    { label: 'Images', path: `${homeDir}/Images`, icon: ImageIcon },
    { label: 'Musique', path: `${homeDir}/Musique`, icon: Music },
    { label: 'Vidéos', path: `${homeDir}/Vidéos`, icon: Video },
    { label: 'Desktop (TP)', path: `${homeDir}/Desktop`, icon: Folder },
    {
      label: `Corbeille${trashItems.length > 0 ? ` (${trashItems.length})` : ''}`,
      path: VIRTUAL_TRASH_PATH,
      icon: Trash2,
    },
    { label: 'Système (/)', path: '/', icon: HardDrive },
  ];

  const moveDestinationOptions = [
    { label: 'Accueil (~)', path: homeDir },
    { label: 'Bureau', path: `${homeDir}/Bureau` },
    { label: 'Documents', path: `${homeDir}/Documents` },
    { label: 'Téléchargements', path: `${homeDir}/Téléchargements` },
    { label: 'Images', path: `${homeDir}/Images` },
    { label: 'Musique', path: `${homeDir}/Musique` },
    { label: 'Vidéos', path: `${homeDir}/Vidéos` },
    { label: 'Desktop (TP)', path: `${homeDir}/Desktop` },
  ];

  const breadcrumbParts = useMemo(() => {
    if (isTrashView) return [{ label: 'Corbeille', path: VIRTUAL_TRASH_PATH }];
    if (currentPath === '/') return [{ label: 'Système /', path: '/' }];
    const segments = currentPath.split('/').filter(Boolean);
    const list: Array<{ label: string; path: string }> = [{ label: '/', path: '/' }];
    let acc = '';
    for (const seg of segments) {
      acc += `/${seg}`;
      list.push({ label: seg, path: acc });
    }
    return list;
  }, [currentPath, isTrashView]);

  const handleOpenEntry = (item: DirectoryEntryItem) => {
    if (item.node.type === 'dir') {
      navigateTo(item.path);
      return;
    }
    if (item.name.endsWith('.html')) {
      onOpenFileInBrowser(item.path);
      return;
    }
    onOpenFileInEditor(item.path);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createModal || !createName.trim()) return;
    const res =
      createModal === 'folder'
        ? createDirectoryGui(vfs, currentPath, createName)
        : createFileGui(vfs, currentPath, createName, '');
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setFeedback(
        createModal === 'folder'
          ? `Dossier « ${createName.trim()} » créé.`
          : `Fichier « ${createName.trim()} » créé.`
      );
      setCreateModal(null);
      setCreateName('');
    }
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const res = renameNodeGui(vfs, renameTarget.path, renameValue);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setFeedback(`Renommé en « ${renameValue.trim()} ».`);
      setRenameTarget(null);
      setRenameValue('');
    }
  };

  const handleMoveConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    const res = moveNodeGui(vfs, moveTarget.path, moveDestDir);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setFeedback(`« ${moveTarget.name} » déplacé vers ${moveDestDir}.`);
      setMoveTarget(null);
    }
  };

  const handlePaste = () => {
    if (!clipboard || isTrashView) return;
    const res =
      clipboard.mode === 'copy'
        ? copyNodeGui(vfs, clipboard.path, currentPath)
        : moveNodeGui(vfs, clipboard.path, currentPath);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      if (clipboard.mode === 'cut') {
        onSetClipboard(null);
      }
      setFeedback(
        clipboard.mode === 'copy'
          ? `« ${clipboard.name} » copié ici.`
          : `« ${clipboard.name} » déplacé ici.`
      );
    }
  };

  const handleTrashItem = (item: DirectoryEntryItem) => {
    const res = moveToTrashGui(vfs, item.path);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setSelectedPath(null);
      setFeedback(`« ${item.name} » déplacé dans la Corbeille.`);
    }
  };

  const handleDropToPath = (e: React.DragEvent, destPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTarget(null);
    const sourcePath = e.dataTransfer.getData('application/x-linuxlab-path');
    if (!sourcePath || sourcePath === destPath) return;

    if (destPath === VIRTUAL_TRASH_PATH) {
      const res = moveToTrashGui(vfs, sourcePath);
      if (res.error) setFeedback(res.error);
      else {
        onUpdateVfs(res.nextState);
        setSelectedPath(null);
        setFeedback(`« ${sourcePath.split('/').pop()} » envoyé vers la Corbeille.`);
      }
      return;
    }

    const res = moveNodeGui(vfs, sourcePath, destPath);
    if (res.error) setFeedback(res.error);
    else {
      onUpdateVfs(res.nextState);
      setSelectedPath(null);
      setFeedback(`« ${sourcePath.split('/').pop()} » déplacé vers ${destPath}.`);
    }
  };

  const handleRestoreTrashItem = (item: TrashEntryItem) => {
    const res = restoreFromTrashGui(vfs, item.id);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setFeedback(`« ${item.name} » restauré dans ${item.originalParent}.`);
    }
  };

  const handleChmodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!propsItem) return;
    const parsed = parseInt(propsModeInput.trim(), 8);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 0o7777) {
      setFeedback('Mode octal invalide (ex: 755, 644).');
      return;
    }
    const res = chmodNodeGui(vfs, propsItem.path, parsed);
    if (res.error) {
      setFeedback(res.error);
    } else {
      onUpdateVfs(res.nextState);
      setPropsItem(null);
      setFeedback(`Permissions mises à jour (${propsModeInput.trim()}).`);
    }
  };

  const renderEntryIcon = (item: DirectoryEntryItem) => {
    if (item.node.type === 'dir') {
      return <Folder className="h-9 w-9 text-[#E95420]" />;
    }
    if (item.node.type === 'symlink') {
      return <Link2 className="h-8 w-8 text-sky-400" />;
    }
    if (
      item.name.endsWith('.sh') ||
      item.name.endsWith('.php') ||
      item.name.endsWith('.html') ||
      item.name.endsWith('.C')
    ) {
      return <FileCode className="h-8 w-8 text-emerald-400" />;
    }
    if (item.name.endsWith('.svg') || item.name.endsWith('.png') || item.name.endsWith('.jpg')) {
      return <ImageIcon className="h-8 w-8 text-purple-400" />;
    }
    if (item.name.endsWith('.m3u') || item.name.endsWith('.mp3')) {
      return <Music className="h-8 w-8 text-amber-400" />;
    }
    if (item.name.endsWith('.mp4')) {
      return <Video className="h-8 w-8 text-rose-400" />;
    }
    return <FileText className="h-8 w-8 text-slate-400" />;
  };

  const surfaceCls = gnomeDark
    ? 'bg-[#242424] text-slate-100 border-[#383838]'
    : 'bg-white text-slate-900 border-slate-200';
  const sidebarCls = gnomeDark
    ? 'bg-[#1e1e1e] border-[#333333] text-slate-300'
    : 'bg-slate-50 border-slate-200 text-slate-700';
  const toolbarCls = gnomeDark
    ? 'bg-[#2c2c2c] border-[#383838]'
    : 'bg-slate-100/80 border-slate-200';

  return (
    <div
      className={`relative flex h-full min-h-0 flex-col overflow-hidden text-xs ${surfaceCls}`}
      onClick={() => setContextMenu(null)}
    >
      {/* GNOME Files Toolbar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${toolbarCls}`}>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button
            type="button"
            onClick={goBack}
            disabled={historyIndex <= 0}
            aria-label="Précédent"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent hover:bg-black/10 disabled:opacity-35 dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={historyIndex >= history.length - 1}
            aria-label="Suivant"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent hover:bg-black/10 disabled:opacity-35 dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goParent}
            disabled={isTrashView || currentPath === '/'}
            aria-label="Dossier parent"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent hover:bg-black/10 disabled:opacity-35 dark:hover:bg-white/10"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>

          {/* Breadcrumb path bar */}
          <div
            className={`terminal-scroll flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto rounded-lg border px-2 py-1 ${
              gnomeDark
                ? 'border-[#3d3d3d] bg-[#1b1b1b] text-slate-200'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            {breadcrumbParts.map((part, idx) => (
              <React.Fragment key={part.path}>
                {idx > 0 && <span className="text-slate-500">/</span>}
                <button
                  type="button"
                  onClick={() => navigateTo(part.path)}
                  className="shrink-0 rounded px-1.5 py-0.5 font-medium hover:bg-[#E95420]/15 hover:text-[#E95420]"
                >
                  {part.label}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {!isTrashView && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCreateModal('folder');
                  setCreateName('');
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[#E95420] px-2.5 text-[11px] font-semibold text-white hover:bg-[#d84817]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dossier</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateModal('file');
                  setCreateName('');
                }}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold ${
                  gnomeDark
                    ? 'border-[#454545] bg-[#333] text-slate-100 hover:bg-[#3e3e3e]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FilePlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fichier</span>
              </button>
              {clipboard && (
                <button
                  type="button"
                  onClick={handlePaste}
                  title={`Coller « ${clipboard.name} »`}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/25"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Coller</span>
                </button>
              )}
              {onSyncTerminalCwd && currentPath !== vfs.cwd && (
                <button
                  type="button"
                  onClick={() => {
                    onSyncTerminalCwd(currentPath);
                    setFeedback(`Terminal positionné sur ${currentPath}`);
                  }}
                  title={`Synchroniser le Terminal ici (cd ${currentPath})`}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                    gnomeDark
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                      : 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  }`}
                >
                  <TerminalIcon className="h-3 w-3" />
                  <span className="hidden md:inline">Sync cd</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFollowTerminal((f) => !f)}
                title={
                  followTerminal
                    ? 'Suivi automatique du Terminal (cd) activé'
                    : 'Activer le suivi automatique du Terminal (cd)'
                }
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                  followTerminal
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                    : gnomeDark
                      ? 'border-[#454545] bg-[#333] text-slate-300 hover:bg-[#3e3e3e]'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Link2 className="h-3 w-3" />
                <span className="hidden lg:inline">Suivi Terminal</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPathInTerminal(currentPath)}
                title="Ouvrir ce dossier dans le Terminal"
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
                  gnomeDark
                    ? 'border-[#454545] bg-[#333] text-slate-200 hover:bg-[#3e3e3e]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <TerminalIcon className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowSearch((s) => !s)}
            aria-label="Rechercher"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
              showSearch
                ? 'border-[#E95420] bg-[#E95420]/15 text-[#E95420]'
                : gnomeDark
                  ? 'border-[#454545] bg-[#333] text-slate-200'
                  : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowHidden((h) => !h)}
            title={showHidden ? 'Masquer les fichiers cachés' : 'Afficher les fichiers cachés (Ctrl+H)'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
              showHidden
                ? 'border-[#E95420] bg-[#E95420]/15 text-[#E95420]'
                : gnomeDark
                  ? 'border-[#454545] bg-[#333] text-slate-200'
                  : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {showHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
            aria-label="Changer de vue"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
              gnomeDark
                ? 'border-[#454545] bg-[#333] text-slate-200'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {viewMode === 'grid' ? (
              <List className="h-3.5 w-3.5" />
            ) : (
              <LayoutGrid className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {showSearch && (
        <div className={`border-b px-3 py-1.5 ${toolbarCls}`}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer ce dossier..."
            className={`w-full rounded-md border px-2.5 py-1 text-xs focus:border-[#E95420] focus:outline-none ${
              gnomeDark
                ? 'border-[#444] bg-[#1b1b1b] text-slate-100'
                : 'border-slate-300 bg-white text-slate-900'
            }`}
          />
        </div>
      )}

      {/* Selected item quick actions bar */}
      {selectedEntry && !isTrashView && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] ${
            gnomeDark ? 'border-[#333] bg-[#2a2126]' : 'border-orange-200 bg-orange-50'
          }`}
        >
          <span className="truncate font-semibold">
            Sélection : {selectedEntry.name} ({selectedEntry.formattedMode})
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => handleOpenEntry(selectedEntry)}
              className="rounded px-2 py-0.5 font-semibold bg-[#E95420] text-white hover:bg-[#d84817]"
            >
              Ouvrir
            </button>
            {selectedEntry.node.type === 'file' &&
              selectedEntry.name.endsWith('.sh') &&
              onRunScriptInTerminal && (
                <button
                  type="button"
                  onClick={() => onRunScriptInTerminal(selectedEntry.path)}
                  className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white hover:bg-emerald-700"
                >
                  <Play className="h-3 w-3" />
                  <span>Exécuter</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => {
                setRenameTarget(selectedEntry);
                setRenameValue(selectedEntry.name);
              }}
              className="inline-flex items-center gap-1 rounded border border-current/20 px-2 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <Pencil className="h-3 w-3" />
              <span>Renommer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSetClipboard({
                  mode: 'copy',
                  path: selectedEntry.path,
                  name: selectedEntry.name,
                });
                setFeedback(`« ${selectedEntry.name} » prêt à copier.`);
              }}
              className="inline-flex items-center gap-1 rounded border border-current/20 px-2 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <Copy className="h-3 w-3" />
              <span>Copier</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSetClipboard({
                  mode: 'cut',
                  path: selectedEntry.path,
                  name: selectedEntry.name,
                });
                setFeedback(`« ${selectedEntry.name} » prêt à déplacer.`);
              }}
              className="inline-flex items-center gap-1 rounded border border-current/20 px-2 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <Scissors className="h-3 w-3" />
              <span>Couper</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoveTarget(selectedEntry);
                setMoveDestDir(`${homeDir}/Documents`);
              }}
              className="inline-flex items-center gap-1 rounded border border-current/20 px-2 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <FolderInput className="h-3 w-3" />
              <span>Déplacer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPropsItem(selectedEntry);
                setPropsModeInput(selectedEntry.octalMode);
              }}
              className="inline-flex items-center gap-1 rounded border border-current/20 px-2 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <Shield className="h-3 w-3" />
              <span>Droits</span>
            </button>
            <button
              type="button"
              onClick={() => handleTrashItem(selectedEntry)}
              className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-400 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3 w-3" />
              <span>Corbeille</span>
            </button>
          </div>
        </div>
      )}

      {/* Split Sidebar + Content */}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* Sidebar Places */}
        <aside
          className={`terminal-scroll flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-44 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r ${sidebarCls}`}
        >
          {sidebarPlaces.map((place, idx) => {
            const Icon = place.icon;
            const active = currentPath === place.path && (idx === 0 ? true : place.path !== vfs.cwd || idx !== 0);
            const isDropHighlight = dragOverTarget === `sidebar:${place.path}`;
            return (
              <button
                key={`${place.label}-${place.path}`}
                type="button"
                onClick={() => navigateTo(place.path)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                    e.preventDefault();
                    setDragOverTarget(`sidebar:${place.path}`);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverTarget === `sidebar:${place.path}`) setDragOverTarget(null);
                }}
                onDrop={(e) => handleDropToPath(e, place.path)}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium whitespace-nowrap transition-colors ${
                  isDropHighlight
                    ? 'bg-emerald-600/30 ring-2 ring-emerald-400 text-white'
                    : active
                      ? 'bg-[#E95420] text-white'
                      : gnomeDark
                        ? 'hover:bg-white/10 text-slate-300'
                        : 'hover:bg-slate-200/70 text-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{place.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main File Area */}
        <div
          className="terminal-scroll relative min-h-0 flex-1 overflow-y-auto p-3"
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: 16, y: 16, item: null });
          }}
        >
          {isTrashView ? (
            <div className="space-y-3">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                  gnomeDark
                    ? 'border-[#3c3c3c] bg-[#2c2c2c]'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div>
                  <p className="font-semibold">Corbeille Ubuntu (~/.local/share/Trash)</p>
                  <p className="text-[11px] opacity-75">
                    Restaurez des éléments supprimés ou videz définitivement la corbeille.
                  </p>
                </div>
                {trashItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = emptyTrashGui(vfs);
                      onUpdateVfs(res.nextState);
                      setFeedback('Corbeille vidée définitivement.');
                    }}
                    className="rounded-md bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
                  >
                    Vider la corbeille
                  </button>
                )}
              </div>

              {filteredTrash.length === 0 ? (
                <div className="py-12 text-center opacity-60">
                  <Trash2 className="mx-auto mb-2 h-8 w-8" />
                  <p>La corbeille est vide.</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredTrash.map((t) => (
                    <div
                      key={t.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                        gnomeDark
                          ? 'border-[#383838] bg-[#2a2a2a]'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-semibold">
                          {t.type === 'dir' ? (
                            <Folder className="h-4 w-4 text-[#E95420]" />
                          ) : (
                            <FileText className="h-4 w-4 text-slate-400" />
                          )}
                          <span className="truncate">{t.name}</span>
                        </div>
                        <p className="truncate text-[11px] opacity-70">
                          Origine : {t.originalPath} · Supprimé à {t.deletedAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRestoreTrashItem(t)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restaurer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = deleteFromTrashPermanentlyGui(vfs, t.id);
                            onUpdateVfs(res.nextState);
                            setFeedback(`« ${t.name} » supprimé définitivement.`);
                          }}
                          className="rounded-md border border-rose-500/40 px-2.5 py-1 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/15"
                        >
                          Supprimer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : !currentDirExists ? (
            <div className="py-12 text-center space-y-3">
              <Folder className="mx-auto h-9 w-9 text-amber-400/80" />
              <div className="space-y-1">
                <p className="font-semibold">Ce dossier n’existe plus dans le VFS</p>
                <p className="text-[11px] opacity-70">
                  Il a peut-être été supprimé ou déplacé depuis le Terminal ({currentPath}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo(vfs.cwd || homeDir)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E95420] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#d84817]"
              >
                <TerminalIcon className="h-3.5 w-3.5" />
                <span>Revenir à {vfs.cwd || homeDir}</span>
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center opacity-60 space-y-2">
              <Folder className="mx-auto h-9 w-9 text-[#E95420]/70" />
              <p>Ce dossier est vide.</p>
              <p className="text-[11px]">
                Utilisez les boutons « Dossier » ou « Fichier » ci-dessus ou créez-en depuis le Terminal.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {entries.map((item) => {
                const isSelected = selectedPath === item.path;
                const isDir = item.node.type === 'dir';
                const isDropTarget = isDir && dragOverTarget === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-linuxlab-path', item.path);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (isDir && e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                        e.preventDefault();
                        setDragOverTarget(item.path);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverTarget === item.path) setDragOverTarget(null);
                    }}
                    onDrop={(e) => {
                      if (isDir) handleDropToPath(e, item.path);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPath(item.path);
                    }}
                    onDoubleClick={() => handleOpenEntry(item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedPath(item.path);
                      setContextMenu({ x: 24, y: 24, item });
                    }}
                    className={`group flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors ${
                      isDropTarget
                        ? 'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/50'
                        : isSelected
                          ? 'border-[#E95420] bg-[#E95420]/15'
                          : gnomeDark
                            ? 'border-transparent hover:bg-white/5'
                            : 'border-transparent hover:bg-slate-100'
                    }`}
                  >
                    {renderEntryIcon(item)}
                    <span className="w-full truncate text-[11px] font-medium">
                      {item.name}
                    </span>
                    <span className="font-mono text-[10px] opacity-55">
                      {item.node.type === 'dir'
                        ? `${Object.keys(item.node.children || {}).length} élém.`
                        : `${item.node.size} o`}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-current/10 text-[11px] opacity-65">
                    <th className="py-1.5 pr-3">Nom</th>
                    <th className="py-1.5 pr-3 font-mono">Droits</th>
                    <th className="py-1.5 pr-3">Propriétaire</th>
                    <th className="py-1.5 text-right">Taille</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {entries.map((item) => {
                    const isSelected = selectedPath === item.path;
                    const isDir = item.node.type === 'dir';
                    const isDropTarget = isDir && dragOverTarget === item.path;
                    return (
                      <tr
                        key={item.path}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-linuxlab-path', item.path);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (isDir && e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                            e.preventDefault();
                            setDragOverTarget(item.path);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverTarget === item.path) setDragOverTarget(null);
                        }}
                        onDrop={(e) => {
                          if (isDir) handleDropToPath(e, item.path);
                        }}
                        onClick={() => setSelectedPath(item.path)}
                        onDoubleClick={() => handleOpenEntry(item)}
                        className={`cursor-pointer ${
                          isDropTarget
                            ? 'bg-emerald-500/20'
                            : isSelected
                              ? 'bg-[#E95420]/15'
                              : 'hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <td className="py-1.5 pr-3 font-medium">
                          <span className="inline-flex items-center gap-2">
                            {item.node.type === 'dir' ? (
                              <Folder className="h-4 w-4 text-[#E95420]" />
                            ) : (
                              <FileText className="h-4 w-4 text-slate-400" />
                            )}
                            <span>{item.name}</span>
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-[11px] opacity-80">
                          {item.formattedMode} ({item.octalMode})
                        </td>
                        <td className="py-1.5 pr-3 text-[11px] opacity-75">
                          {item.node.owner}:{item.node.group}
                        </td>
                        <td className="py-1.5 text-right font-mono text-[11px] tabular-nums opacity-75">
                          {item.node.size} o
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Context Menu */}
          {contextMenu && !isTrashView && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute right-4 top-4 z-20 w-52 rounded-xl border p-1.5 shadow-xl ${
                gnomeDark
                  ? 'border-[#444] bg-[#2c2c2c] text-slate-100'
                  : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              {contextMenu.item ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenEntry(contextMenu.item!);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <span>Ouvrir</span>
                  </button>
                  {contextMenu.item.node.type === 'file' &&
                    contextMenu.item.name.endsWith('.sh') &&
                    onRunScriptInTerminal && (
                      <button
                        type="button"
                        onClick={() => {
                          onRunScriptInTerminal(contextMenu.item!.path);
                          setContextMenu(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-emerald-400 hover:bg-emerald-600 hover:text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Exécuter (.sh)</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTarget(contextMenu.item);
                      setRenameValue(contextMenu.item!.name);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Renommer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetClipboard({
                        mode: 'copy',
                        path: contextMenu.item!.path,
                        name: contextMenu.item!.name,
                      });
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetClipboard({
                        mode: 'cut',
                        path: contextMenu.item!.path,
                        name: contextMenu.item!.name,
                      });
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    <span>Couper</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleTrashItem(contextMenu.item!);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Mettre à la corbeille</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateModal('folder');
                      setCreateName('');
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    <span>Nouveau dossier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateModal('file');
                      setCreateName('');
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                  >
                    <FilePlus className="h-3.5 w-3.5" />
                    <span>Nouveau fichier</span>
                  </button>
                  {clipboard && (
                    <button
                      type="button"
                      onClick={() => {
                        handlePaste();
                        setContextMenu(null);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#E95420] hover:text-white"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      <span>Coller « {clipboard.name} »</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Status Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px] opacity-80 ${toolbarCls}`}
      >
        <span>
          {isTrashView
            ? `${filteredTrash.length} élément(s) dans la corbeille`
            : `${entries.length} élément(s) · Double-clic pour ouvrir`}
        </span>
        {feedback && <span className="font-medium text-[#E95420]">{feedback}</span>}
      </div>

      {/* Create Folder / File Modal */}
      {createModal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className={`w-full max-w-xs rounded-xl border p-4 space-y-3 shadow-xl ${surfaceCls}`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">
                {createModal === 'folder' ? 'Nouveau dossier' : 'Nouveau document'}
              </h4>
              <button type="button" onClick={() => setCreateModal(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder={createModal === 'folder' ? 'ex: mon_dossier' : 'ex: notes.txt'}
              className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#E95420] focus:outline-none ${
                gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
              }`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="rounded-lg px-3 py-1.5 text-xs hover:bg-black/10 dark:hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#E95420] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d84817]"
              >
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleRenameSubmit}
            className={`w-full max-w-xs rounded-xl border p-4 space-y-3 shadow-xl ${surfaceCls}`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Renommer</h4>
              <button type="button" onClick={() => setRenameTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#E95420] focus:outline-none ${
                gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
              }`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-lg px-3 py-1.5 text-xs hover:bg-black/10 dark:hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#E95420] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d84817]"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move To Modal */}
      {moveTarget && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleMoveConfirm}
            className={`w-full max-w-xs rounded-xl border p-4 space-y-3 shadow-xl ${surfaceCls}`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Déplacer « {moveTarget.name} »</h4>
              <button type="button" onClick={() => setMoveTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={moveDestDir}
              onChange={(e) => setMoveDestDir(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#E95420] focus:outline-none ${
                gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
              }`}
            >
              {moveDestinationOptions.map((opt) => (
                <option key={opt.path} value={opt.path}>
                  {opt.label} ({opt.path})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                className="rounded-lg px-3 py-1.5 text-xs hover:bg-black/10 dark:hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#E95420] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d84817]"
              >
                Déplacer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Properties / Permissions Modal */}
      {propsItem && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleChmodSubmit}
            className={`w-full max-w-sm rounded-xl border p-4 space-y-3 shadow-xl ${surfaceCls}`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Propriétés : {propsItem.name}</h4>
              <button type="button" onClick={() => setPropsItem(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1 text-[11px] opacity-85">
              <p>Chemin : <span className="font-mono">{propsItem.path}</span></p>
              <p>Inode : <span className="font-mono">{propsItem.node.inode}</span></p>
              <p>Propriétaire : <span className="font-mono">{propsItem.node.owner}:{propsItem.node.group}</span></p>
              <p>Droits actuels : <span className="font-mono">{formatMode(propsItem.node)} ({formatOctal(propsItem.node.mode)})</span></p>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Modifier les permissions (chmod octal)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={propsModeInput}
                  onChange={(e) => setPropsModeInput(e.target.value)}
                  className={`w-24 rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                    gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
                  }`}
                />
                {['755', '644', '700'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPropsModeInput(preset)}
                    className="rounded border border-current/20 px-2 py-1 font-mono text-[11px] hover:bg-[#E95420]/15"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPropsItem(null)}
                className="rounded-lg px-3 py-1.5 text-xs hover:bg-black/10 dark:hover:bg-white/10"
              >
                Fermer
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#E95420] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d84817]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Appliquer</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
