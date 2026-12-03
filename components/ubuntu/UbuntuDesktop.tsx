'use client';

import React, { useState, useRef, useEffect, useMemo, useSyncExternalStore } from 'react';
import Image from 'next/image';
import {
  FolderOpen,
  Terminal as TerminalIcon,
  FileEdit,
  Calculator,
  Globe,
  Settings,
  Trash2,
  LayoutGrid,
  Wifi,
  WifiOff,
  Volume2,
  VolumeX,
  BatteryCharging,
  Maximize2,
  Minimize2,
  Minus,
  Square,
  X,
  Home,
  Folder,
  FileText,
  FolderPlus,
  FilePlus,
  Search,
  Lock,
  Sun,
  Moon,
  BookOpen,
  CheckSquare,
  Compass,
  Sliders,
  ArrowLeft,
  Calendar,
  Bell,
  Columns2,
  Activity,
  ChevronDown,
} from 'lucide-react';
import ubuntuGnomeWallpaper from '@/src/assets/images/ubuntu_gnome_wallpaper_1796138646264.jpg';
import ubuntuMidnightWallpaper from '@/src/assets/images/ubuntu_midnight_wallpaper_1796138646411.jpg';
import LinuxTerminal, { TerminalEntry } from '@/components/LinuxTerminal';
import UbuntuFileManager from '@/components/ubuntu/UbuntuFileManager';
import UbuntuTextEditor from '@/components/ubuntu/UbuntuTextEditor';
import UbuntuCalculator from '@/components/ubuntu/UbuntuCalculator';
import UbuntuBrowser from '@/components/ubuntu/UbuntuBrowser';
import UbuntuSettings from '@/components/ubuntu/UbuntuSettings';
import UbuntuSystemMonitor from '@/components/ubuntu/UbuntuSystemMonitor';
import {
  DEFAULT_UBUNTU_PREFS,
  type ClipboardItemState,
  type UbuntuAppId,
  type UbuntuDesktopPrefs,
  type UbuntuWindowState,
} from '@/components/ubuntu/types';
import {
  createDirectoryGui,
  createFileGui,
  listDirectory,
  listTrashItems,
  moveNodeGui,
  moveToTrashGui,
} from '@/lib/linux/desktopVfs';
import type { VfsState } from '@/lib/linux/vfs';
import type { AppTab } from '@/components/TopNav';

const UBUNTU_PREFS_KEY = 'linuxlab-ubuntu-prefs-v1';

interface UbuntuDesktopProps {
  vfs: VfsState;
  entries: TerminalEntry[];
  onExecute: (cmd: string) => void;
  onUpdateVfs: (nextVfs: VfsState) => void;
  onCancelAuth?: () => void;
  onClearTerminal: () => void;
  onResetVfs: () => void;
  onCloseSession?: () => void;
  onAskLia?: (question: string, meta?: { title: string; prompt: string }) => void;
  onNavigateTab: (tab: AppTab) => void;
  onExitDesktop?: () => void;
  initialApp?: UbuntuAppId;
}

interface AppDescriptor {
  id: UbuntuAppId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  defaultW: number;
  defaultH: number;
}

const UBUNTU_APPS: AppDescriptor[] = [
  {
    id: 'files',
    label: 'Fichiers',
    desc: 'Gestionnaire de fichiers GNOME (Nautilus)',
    icon: FolderOpen,
    accentBg: 'bg-[#E95420]',
    defaultW: 760,
    defaultH: 480,
  },
  {
    id: 'terminal',
    label: 'Terminal',
    desc: 'Terminal Bash connecté au VFS LinuxLab',
    icon: TerminalIcon,
    accentBg: 'bg-[#300A24]',
    defaultW: 780,
    defaultH: 500,
  },
  {
    id: 'editor',
    label: 'Éditeur de texte',
    desc: 'Éditer des scripts, notes et configurations',
    icon: FileEdit,
    accentBg: 'bg-sky-600',
    defaultW: 680,
    defaultH: 450,
  },
  {
    id: 'calculator',
    label: 'Calculatrice',
    desc: 'Calculatrice standard et scientifique GNOME',
    icon: Calculator,
    accentBg: 'bg-emerald-600',
    defaultW: 360,
    defaultH: 490,
  },
  {
    id: 'browser',
    label: 'Navigateur',
    desc: 'Fiches Linux, FHS et aperçu HTML local',
    icon: Globe,
    accentBg: 'bg-orange-500',
    defaultW: 780,
    defaultH: 500,
  },
  {
    id: 'monitor',
    label: 'Moniteur système',
    desc: 'Processus actifs (ps), CPU/RAM et signaux kill',
    icon: Activity,
    accentBg: 'bg-cyan-600',
    defaultW: 720,
    defaultH: 480,
  },
  {
    id: 'settings',
    label: 'Paramètres',
    desc: 'Fond d’écran, apparence, raccourcis et système',
    icon: Settings,
    accentBg: 'bg-slate-600',
    defaultW: 700,
    defaultH: 460,
  },
  {
    id: 'trash',
    label: 'Corbeille',
    desc: 'Récupérer ou supprimer les fichiers effacés',
    icon: Trash2,
    accentBg: 'bg-rose-600',
    defaultW: 700,
    defaultH: 440,
  },
];

function subscribeMinuteClock(cb: () => void) {
  const id = setInterval(cb, 15_000);
  return () => clearInterval(id);
}
function getClientClockSnapshot() {
  return Math.floor(Date.now() / 1000) * 1000;
}
function getServerClockSnapshot() {
  return 0;
}

function loadUbuntuPrefs(): UbuntuDesktopPrefs {
  if (typeof window === 'undefined') return DEFAULT_UBUNTU_PREFS;
  try {
    const raw = window.localStorage.getItem(UBUNTU_PREFS_KEY);
    if (!raw) return DEFAULT_UBUNTU_PREFS;
    return { ...DEFAULT_UBUNTU_PREFS, ...(JSON.parse(raw) as Partial<UbuntuDesktopPrefs>) };
  } catch {
    return DEFAULT_UBUNTU_PREFS;
  }
}

export default function UbuntuDesktop({
  vfs,
  entries,
  onExecute,
  onUpdateVfs,
  onCancelAuth,
  onClearTerminal,
  onResetVfs,
  onCloseSession,
  onAskLia,
  onNavigateTab,
  onExitDesktop,
  initialApp,
}: UbuntuDesktopProps) {
  const homeDir = vfs.env.HOME || `/home/${vfs.currentUser}`;

  const [prefs, setPrefs] = useState<UbuntuDesktopPrefs>(loadUbuntuPrefs);
  const [isFullscreenOs, setIsFullscreenOs] = useState<boolean>(true);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [applicationsMenuOpen, setApplicationsMenuOpen] = useState<boolean>(false);
  const [activitiesOpen, setActivitiesOpen] = useState<boolean>(false);
  const [appGridOpen, setAppGridOpen] = useState<boolean>(false);
  const [appSearch, setAppSearch] = useState<string>('');
  const [quickSettingsOpen, setQuickSettingsOpen] = useState<boolean>(false);
  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const [draggingWindowId, setDraggingWindowId] = useState<string | null>(null);
  const [desktopDropTarget, setDesktopDropTarget] = useState<string | null>(null);

  const [windows, setWindows] = useState<UbuntuWindowState[]>(() => {
    const base: UbuntuWindowState[] = [
      {
        id: 'win-files-init',
        appId: 'files',
        title: 'Fichiers — Dossier courant',
        x: 18,
        y: 22,
        width: 510,
        height: 440,
        minimized: false,
        maximized: false,
        zIndex: initialApp === 'files' ? 16 : 11,
        initialPath: vfs.cwd || homeDir,
      },
      {
        id: 'win-terminal-init',
        appId: 'terminal',
        title: 'Terminal',
        x: 542,
        y: 22,
        width: 540,
        height: 440,
        minimized: false,
        maximized: false,
        zIndex: initialApp === 'terminal' ? 16 : 12,
      },
    ];
    if (initialApp && initialApp !== 'files' && initialApp !== 'terminal') {
      const targetMeta = UBUNTU_APPS.find((a) => a.id === initialApp);
      if (targetMeta) {
        base.push({
          id: `win-${initialApp}-init`,
          appId: initialApp === 'trash' ? 'files' : initialApp,
          title: targetMeta.label,
          x: 140,
          y: 40,
          width: targetMeta.defaultW,
          height: targetMeta.defaultH,
          minimized: false,
          maximized: false,
          zIndex: 16,
          initialPath: initialApp === 'trash' ? 'trash:///' : undefined,
        });
      }
    }
    return base;
  });
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>(() => {
    if (initialApp === 'files') return 'win-files-init';
    if (initialApp && initialApp !== 'terminal') return `win-${initialApp}-init`;
    return 'win-terminal-init';
  });
  const [showDesktopHud, setShowDesktopHud] = useState<boolean>(true);
  const [clipboard, setClipboard] = useState<ClipboardItemState | null>(null);
  const [selectedDesktopPath, setSelectedDesktopPath] = useState<string | null>(null);
  const [desktopContextMenu, setDesktopContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [desktopCreateModal, setDesktopCreateModal] = useState<'folder' | 'file' | null>(null);
  const [desktopCreateName, setDesktopCreateName] = useState<string>('');
  const [terminalPrefill, setTerminalPrefill] = useState<string | null>(null);
  const [terminalFocusCounter, setTerminalFocusCounter] = useState<number>(0);

  const nextZRef = useRef<number>(20);
  const nextWinSeqRef = useRef<number>(1);
  const desktopStageRef = useRef<HTMLDivElement>(null);

  const clockNowMs = useSyncExternalStore(
    subscribeMinuteClock,
    getClientClockSnapshot,
    getServerClockSnapshot
  );

  const formattedTopDateTime = useMemo(() => {
    if (clockNowMs === 0) return 'lun. 1 déc.  09:30';
    const d = new Date(clockNowMs);
    const datePart = d.toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const timePart = d.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart}  ${timePart}`;
  }, [clockNowMs]);

  const formattedLockTime = useMemo(() => {
    if (clockNowMs === 0) return '09:30';
    return new Date(clockNowMs).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [clockNowMs]);

  const updatePrefs = (patch: Partial<UbuntuDesktopPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(UBUNTU_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const bureauItems = useMemo(
    () => listDirectory(vfs, `${homeDir}/Bureau`, prefs.showHiddenFiles),
    [vfs, homeDir, prefs.showHiddenFiles]
  );

  const desktopTpItems = useMemo(
    () => listDirectory(vfs, `${homeDir}/Desktop`, prefs.showHiddenFiles),
    [vfs, homeDir, prefs.showHiddenFiles]
  );

  const cwdItems = useMemo(
    () => listDirectory(vfs, vfs.cwd || homeDir, prefs.showHiddenFiles),
    [vfs, homeDir, prefs.showHiddenFiles]
  );

  const trashItems = useMemo(() => listTrashItems(vfs), [vfs]);

  const bringToFront = (id: string) => {
    nextZRef.current += 1;
    const z = nextZRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, zIndex: z, minimized: false } : w))
    );
    setFocusedWindowId(id);
  };

  const openAppWindow = (
    appId: UbuntuAppId,
    opts?: {
      initialPath?: string;
      initialFilePath?: string;
      initialUrl?: string;
      forceNew?: boolean;
    }
  ) => {
    setApplicationsMenuOpen(false);
    setActivitiesOpen(false);
    setAppGridOpen(false);
    setQuickSettingsOpen(false);
    setCalendarOpen(false);
    setDesktopContextMenu(null);

    if (!opts?.forceNew && !opts?.initialPath && !opts?.initialFilePath && !opts?.initialUrl) {
      const existing = windows.find((w) => w.appId === appId);
      if (existing) {
        bringToFront(existing.id);
        return;
      }
    }

    const appMeta = UBUNTU_APPS.find((a) => a.id === appId) || UBUNTU_APPS[0];
    nextZRef.current += 1;
    const z = nextZRef.current;
    const offset = (windows.length % 5) * 26;
    const stageW = desktopStageRef.current?.clientWidth ?? 960;
    const stageH = desktopStageRef.current?.clientHeight ?? 580;

    const width = Math.min(appMeta.defaultW, Math.max(320, stageW - 40));
    const height = Math.min(appMeta.defaultH, Math.max(300, stageH - 36));
    const x = Math.max(16, Math.min(48 + offset, stageW - width - 16));
    const y = Math.max(12, Math.min(18 + offset, stageH - height - 16));

    nextWinSeqRef.current += 1;
    const winId = `win-${appId}-${nextWinSeqRef.current}`;
    const titleSuffix =
      appId === 'files' && opts?.initialPath
        ? ` — ${opts.initialPath}`
        : appId === 'editor' && opts?.initialFilePath
          ? ` — ${opts.initialFilePath.split('/').pop()}`
          : '';

    const newWin: UbuntuWindowState = {
      id: winId,
      appId,
      title: `${appMeta.label}${titleSuffix}`,
      x,
      y,
      width,
      height,
      minimized: false,
      maximized: false,
      zIndex: z,
      initialPath: appId === 'trash' ? 'trash:///' : opts?.initialPath,
      initialFilePath: opts?.initialFilePath,
      initialUrl: opts?.initialUrl,
    };

    setWindows((prev) => [...prev, newWin]);
    setFocusedWindowId(winId);
  };

  const closeWindow = (id: string) => {
    setWindows((prev) => {
      const remaining = prev.filter((w) => w.id !== id);
      if (focusedWindowId === id) {
        const top = [...remaining].sort((a, b) => b.zIndex - a.zIndex)[0];
        setFocusedWindowId(top ? top.id : null);
      }
      return remaining;
    });
  };

  const toggleMinimizeWindow = (id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, minimized: !w.minimized } : w))
    );
  };

  const toggleMaximizeWindow = (id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, maximized: !w.maximized, minimized: false } : w))
    );
    bringToFront(id);
  };

  // Keep initial / open windows cleanly within the desktop stage on resize
  useEffect(() => {
    const stage = desktopStageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;

    const clampWindowsToStage = () => {
      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      if (stageW < 100 || stageH < 100) return;

      setWindows((prev) =>
        prev.map((w) => {
          if (w.maximized) return w;
          const clampedW = Math.min(w.width, Math.max(280, stageW - 16));
          const clampedH = Math.min(w.height, Math.max(220, stageH - 16));
          const maxX = Math.max(6, stageW - 140);
          const minX = -Math.max(0, clampedW - 160);
          const maxY = Math.max(6, stageH - 44);
          const clampedX = Math.max(minX, Math.min(maxX, w.x));
          const clampedY = Math.max(6, Math.min(maxY, w.y));
          if (
            clampedW === w.width &&
            clampedH === w.height &&
            clampedX === w.x &&
            clampedY === w.y
          ) {
            return w;
          }
          return {
            ...w,
            x: clampedX,
            y: clampedY,
            width: clampedW,
            height: clampedH,
          };
        })
      );
    };

    const observer = new ResizeObserver(() => {
      clampWindowsToStage();
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // Drag & resize window state
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      const stageW = desktopStageRef.current?.clientWidth ?? 1000;
      const stageH = desktopStageRef.current?.clientHeight ?? 600;

      setWindows((prev) =>
        prev.map((w) => {
          if (w.id !== d.id) return w;
          if (d.mode === 'move') {
            const minX = -Math.max(0, w.width - 160);
            const maxX = Math.max(6, stageW - 140);
            const maxY = Math.max(6, stageH - 44);
            return {
              ...w,
              x: Math.round(Math.max(minX, Math.min(maxX, d.origX + dx))),
              y: Math.round(Math.max(4, Math.min(maxY, d.origY + dy))),
            };
          }
          return {
            ...w,
            width: Math.round(Math.max(300, Math.min(stageW - Math.max(0, w.x) - 6, d.origW + dx))),
            height: Math.round(Math.max(240, Math.min(stageH - Math.max(0, w.y) - 6, d.origH + dy))),
          };
        })
      );
    };

    const endDrag = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setDraggingWindowId(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, []);

  // Ubuntu GNOME Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        openAppWindow('terminal', { forceNew: false });
        setTerminalFocusCounter((c) => c + 1);
      } else if (e.altKey && e.key === 'F1') {
        e.preventDefault();
        setActivitiesOpen((a) => !a);
        setAppGridOpen(false);
      } else if (e.altKey && e.key === 'F4' && focusedWindowId) {
        e.preventDefault();
        closeWindow(focusedWindowId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedWindowId, windows.length]);

  const handleOpenPathInTerminal = (dirPath: string) => {
    openAppWindow('terminal');
    onExecute(`cd "${dirPath}" && ls -la`);
    setTerminalFocusCounter((c) => c + 1);
  };

  const handleRunInTerminal = (cmd: string) => {
    openAppWindow('terminal');
    onExecute(cmd);
    setTerminalFocusCounter((c) => c + 1);
  };

  const tileTerminalAndFiles = () => {
    const stageW = desktopStageRef.current?.clientWidth ?? 1100;
    const stageH = desktopStageRef.current?.clientHeight ?? 620;
    const isNarrow = stageW < 740;
    const halfW = Math.max(320, Math.floor((stageW - 28) / 2));
    const halfH = Math.max(240, Math.floor((stageH - 28) / 2));

    nextZRef.current += 2;
    const zFiles = nextZRef.current - 1;
    const zTerm = nextZRef.current;

    setWindows((prev) => {
      const others = prev.filter((w) => w.appId !== 'files' && w.appId !== 'terminal');
      const existingFiles = prev.find((w) => w.appId === 'files');
      const existingTerm = prev.find((w) => w.appId === 'terminal');

      const filesWin: UbuntuWindowState = existingFiles
        ? {
            ...existingFiles,
            x: 10,
            y: 10,
            width: isNarrow ? stageW - 20 : halfW,
            height: isNarrow ? halfH : stageH - 20,
            minimized: false,
            maximized: false,
            zIndex: zFiles,
          }
        : {
            id: `win-files-${++nextWinSeqRef.current}`,
            appId: 'files',
            title: 'Fichiers — Dossier courant',
            x: 10,
            y: 10,
            width: isNarrow ? stageW - 20 : halfW,
            height: isNarrow ? halfH : stageH - 20,
            minimized: false,
            maximized: false,
            zIndex: zFiles,
            initialPath: vfs.cwd || homeDir,
          };

      const termWin: UbuntuWindowState = existingTerm
        ? {
            ...existingTerm,
            x: isNarrow ? 10 : halfW + 18,
            y: isNarrow ? halfH + 18 : 10,
            width: isNarrow ? stageW - 20 : stageW - halfW - 28,
            height: isNarrow ? stageH - halfH - 28 : stageH - 20,
            minimized: false,
            maximized: false,
            zIndex: zTerm,
          }
        : {
            id: `win-terminal-${++nextWinSeqRef.current}`,
            appId: 'terminal',
            title: 'Terminal',
            x: isNarrow ? 10 : halfW + 18,
            y: isNarrow ? halfH + 18 : 10,
            width: isNarrow ? stageW - 20 : stageW - halfW - 28,
            height: isNarrow ? stageH - halfH - 28 : stageH - 20,
            minimized: false,
            maximized: false,
            zIndex: zTerm,
          };

      return [...others, filesWin, termWin];
    });
    setTerminalFocusCounter((c) => c + 1);
  };

  const handleDesktopCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!desktopCreateModal || !desktopCreateName.trim()) return;
    const bureauPath = `${homeDir}/Bureau`;
    const res =
      desktopCreateModal === 'folder'
        ? createDirectoryGui(vfs, bureauPath, desktopCreateName)
        : createFileGui(vfs, bureauPath, desktopCreateName, '');
    if (!res.error) {
      onUpdateVfs(res.nextState);
    }
    setDesktopCreateModal(null);
    setDesktopCreateName('');
  };

  const focusedWindow = windows.find((w) => w.id === focusedWindowId) || null;
  const focusedAppMeta = focusedWindow
    ? UBUNTU_APPS.find((a) => a.id === focusedWindow.appId)
    : null;

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return UBUNTU_APPS;
    return UBUNTU_APPS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q)
    );
  }, [appSearch]);

  const wallpaperBgGradient =
    prefs.wallpaper === 'midnight'
      ? 'bg-gradient-to-br from-[#12121a] via-[#271326] to-[#7c2d12]'
      : prefs.wallpaper === 'jammy'
        ? 'bg-gradient-to-tr from-[#2c001e] via-[#5e2750] to-[#dd4814]'
        : prefs.wallpaper === 'amber'
          ? 'bg-gradient-to-br from-[#1f2937] via-[#4b1d3f] to-[#f97316]'
          : 'bg-gradient-to-br from-[#300A24] via-[#77216F] to-[#E95420]';

  const dockPinnedIds: UbuntuAppId[] = [
    'terminal',
    'files',
    'editor',
    'calculator',
    'browser',
    'monitor',
    'settings',
    'trash',
  ];

  const handleDesktopDrop = (e: React.DragEvent, targetPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDesktopDropTarget(null);
    const sourcePath = e.dataTransfer.getData('application/x-linuxlab-path');
    if (!sourcePath || sourcePath === targetPath) return;
    const res =
      targetPath === 'trash:///'
        ? moveToTrashGui(vfs, sourcePath)
        : moveNodeGui(vfs, sourcePath, targetPath);
    if (!res.error) {
      onUpdateVfs(res.nextState);
    }
  };

  const getDockTitle = (app: AppDescriptor) => {
    if (app.id === 'files') return 'Gestionnaire de fichiers';
    if (app.id === 'settings') return 'Paramètres système';
    if (app.id === 'monitor') return 'Moniteur système';
    if (app.id === 'terminal') return 'Terminal (Ctrl+Alt+T)';
    return app.label;
  };

  return (
    <section
      aria-label="Bureau virtuel Ubuntu GNOME"
      className={
        isFullscreenOs
          ? 'fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#1a0b15] text-white select-none'
          : 'relative flex h-[680px] sm:h-[740px] w-full flex-col overflow-hidden rounded-2xl border border-slate-300 bg-[#1a0b15] text-white shadow-2xl select-none dark:border-slate-700'
      }
    >
      {/* GNOME Top Bar */}
      <div className="relative z-40 flex h-9 shrink-0 items-center justify-between gap-2 bg-[#161616]/95 px-2.5 text-xs font-medium text-white backdrop-blur-md border-b border-white/10">
        {/* Left: Back Arrow + Menu Applications + Activités + Focused App */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          {onExitDesktop && (
            <button
              type="button"
              onClick={onExitDesktop}
              title="Retourner à LinuxLab"
              aria-label="Retourner à LinuxLab"
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-[#E95420] px-2.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-[#d84817] focus:outline-none focus:ring-2 focus:ring-[#E95420]/70"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Retour</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setApplicationsMenuOpen((prev) => !prev);
              setActivitiesOpen(false);
              setAppGridOpen(false);
              setQuickSettingsOpen(false);
              setCalendarOpen(false);
            }}
            aria-expanded={applicationsMenuOpen}
            aria-haspopup="menu"
            className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
              applicationsMenuOpen
                ? 'bg-[#E95420] text-white'
                : 'text-slate-100 hover:bg-white/15'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span>Applications</span>
            <ChevronDown className="h-3 w-3 shrink-0 opacity-80" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActivitiesOpen((prev) => !prev);
              setApplicationsMenuOpen(false);
              setAppGridOpen(false);
              setQuickSettingsOpen(false);
              setCalendarOpen(false);
            }}
            className={`hidden sm:inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
              activitiesOpen
                ? 'bg-white/20 text-white'
                : 'hover:bg-white/10 text-slate-200'
            }`}
          >
            Activités
          </button>

          {focusedAppMeta ? (
            <span className="hidden md:inline-flex items-center gap-1.5 truncate pl-1 text-[11px] text-slate-300">
              <focusedAppMeta.icon className="h-3.5 w-3.5 text-[#E95420]" />
              <span className="truncate font-semibold">{focusedAppMeta.label}</span>
            </span>
          ) : (
            <span className="hidden md:inline-flex items-center truncate pl-1 text-[11px] font-medium text-slate-400">
              Bureau Ubuntu
            </span>
          )}
        </div>

        {/* Center: Date & Clock */}
        <button
          type="button"
          onClick={() => {
            setCalendarOpen((prev) => !prev);
            setApplicationsMenuOpen(false);
            setQuickSettingsOpen(false);
            setActivitiesOpen(false);
            setAppGridOpen(false);
          }}
          className={`rounded-full px-3 py-0.5 text-[11px] font-semibold tabular-nums transition-colors ${
            calendarOpen ? 'bg-white/20' : 'hover:bg-white/10'
          }`}
        >
          {formattedTopDateTime}
        </button>

        {/* Right: GNOME System Indicators + Mosaïque + Fullscreen + Return */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={tileTerminalAndFiles}
            title="Afficher Fichiers et Terminal côte à côte"
            className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] text-slate-200 hover:bg-white/10"
          >
            <Columns2 className="h-3 w-3 text-[#ff8a62]" />
            <span className="hidden lg:inline">Mosaïque</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreenOs((f) => !f)}
            title={isFullscreenOs ? 'Réduire dans LinuxLab' : 'Plein écran Ubuntu'}
            className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] text-slate-200 hover:bg-white/10"
          >
            {isFullscreenOs ? (
              <Minimize2 className="h-3 w-3" />
            ) : (
              <Maximize2 className="h-3 w-3" />
            )}
            <span className="hidden md:inline">
              {isFullscreenOs ? 'Quitter plein écran' : 'Plein écran'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickSettingsOpen((prev) => !prev);
              setApplicationsMenuOpen(false);
              setCalendarOpen(false);
              setActivitiesOpen(false);
              setAppGridOpen(false);
            }}
            aria-label="Paramètres rapides GNOME"
            className={`inline-flex h-6 items-center gap-2 rounded-full px-2.5 text-[11px] transition-colors ${
              quickSettingsOpen ? 'bg-white/20' : 'hover:bg-white/10'
            }`}
          >
            {prefs.wifiEnabled ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-slate-400" />
            )}
            {prefs.volume > 0 ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            <BatteryCharging className="hidden sm:block h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden lg:inline font-mono text-[10px] text-slate-300">
              {vfs.currentUser}
            </span>
          </button>

          {!onExitDesktop && isFullscreenOs && (
            <button
              type="button"
              onClick={() => setIsFullscreenOs(false)}
              className="inline-flex h-6 items-center gap-1 rounded-full bg-[#E95420] px-2.5 text-[11px] font-semibold text-white hover:bg-[#d84817]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>LinuxLab</span>
            </button>
          )}
        </div>

        {/* Top-Left Applications Dropdown Menu */}
        {applicationsMenuOpen && (
          <div
            role="menu"
            aria-label="Menu Applications Ubuntu"
            className="absolute left-2.5 top-9 z-50 w-72 rounded-2xl border border-white/15 bg-[#222222]/95 p-2 text-xs text-white shadow-2xl backdrop-blur-xl space-y-1"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Applications Ubuntu
              </span>
              <span className="font-mono text-[10px] text-[#ff8a62]">GNOME</span>
            </div>

            {UBUNTU_APPS.map((app) => {
              const Icon = app.icon;
              const isOpen = windows.some((w) => w.appId === app.id);
              return (
                <button
                  key={app.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (app.id === 'trash') {
                      openAppWindow('files', { initialPath: 'trash:///' });
                    } else {
                      openAppWindow(app.id);
                    }
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[#E95420]/90 group"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-xs ${app.accentBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{getDockTitle(app)}</span>
                      {app.id === 'terminal' ? (
                        <span className="shrink-0 font-mono text-[10px] text-slate-400 group-hover:text-white/90">
                          Ctrl+Alt+T
                        </span>
                      ) : isOpen ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E95420] group-hover:bg-white" />
                      ) : null}
                    </div>
                    <p className="truncate text-[10px] text-slate-400 group-hover:text-white/85">
                      {app.desc}
                    </p>
                  </div>
                </button>
              );
            })}

            <div className="border-t border-white/10 pt-1.5 mt-1 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setApplicationsMenuOpen(false);
                  setAppGridOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-semibold hover:bg-white/20"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Toutes les apps</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setApplicationsMenuOpen(false);
                  tileTerminalAndFiles();
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-semibold hover:bg-white/20"
              >
                <Columns2 className="h-3.5 w-3.5 text-[#ff8a62]" />
                <span>Côte à côte</span>
              </button>
            </div>
          </div>
        )}

        {/* GNOME Calendar & Notifications Popover */}
        {calendarOpen && (
          <div className="absolute left-1/2 top-9 z-50 w-80 -translate-x-1/2 rounded-2xl border border-white/15 bg-[#242424]/95 p-4 text-xs shadow-2xl backdrop-blur-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-2 font-semibold">
                <Calendar className="h-4 w-4 text-[#E95420]" />
                <span>{formattedTopDateTime}</span>
              </div>
              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <Bell className="h-3.5 w-3.5 text-[#E95420]" />
                <span>Activité récente du système de fichiers</span>
              </div>
              {(!vfs.recentModifiedFiles || vfs.recentModifiedFiles.length === 0) ? (
                <p className="text-[11px] text-slate-400">
                  Aucune modification récente enregistrée.
                </p>
              ) : (
                <div className="max-h-40 space-y-1 overflow-y-auto terminal-scroll">
                  {vfs.recentModifiedFiles.slice(0, 6).map((item, idx) => (
                    <div
                      key={`${item.path}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate font-mono text-slate-200">{item.path}</span>
                      <span className="shrink-0 text-[#ff8a62]">{item.action}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* GNOME Quick Settings Popover */}
        {quickSettingsOpen && (
          <div className="absolute right-2.5 top-9 z-50 w-72 rounded-2xl border border-white/15 bg-[#242424]/95 p-4 text-xs shadow-2xl backdrop-blur-xl space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                Session : <span className="font-mono text-[#ff8a62]">{vfs.currentUser}</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsLocked(true);
                    setQuickSettingsOpen(false);
                  }}
                  title="Verrouiller l’écran"
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openAppWindow('settings');
                    setQuickSettingsOpen(false);
                  }}
                  title="Paramètres système"
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Volume</span>
                  <span className="font-mono tabular-nums">{prefs.volume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.volume}
                  onChange={(e) => updatePrefs({ volume: Number(e.target.value) })}
                  className="w-full accent-[#E95420]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Luminosité écran</span>
                  <span className="font-mono tabular-nums">{prefs.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={100}
                  value={prefs.brightness}
                  onChange={(e) => updatePrefs({ brightness: Number(e.target.value) })}
                  className="w-full accent-[#E95420]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updatePrefs({ wifiEnabled: !prefs.wifiEnabled })}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                  prefs.wifiEnabled ? 'bg-[#E95420] text-white' : 'bg-white/10 text-slate-300'
                }`}
              >
                {prefs.wifiEnabled ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                <span>Wi-Fi {prefs.wifiEnabled ? 'Activé' : 'Coupé'}</span>
              </button>

              <button
                type="button"
                onClick={() => updatePrefs({ gnomeDark: !prefs.gnomeDark })}
                className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-semibold hover:bg-white/20"
              >
                {prefs.gnomeDark ? (
                  <Moon className="h-3.5 w-3.5 text-purple-300" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>{prefs.gnomeDark ? 'Mode sombre' : 'Mode clair'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Workspace: Fixed Left Ubuntu Dock + Desktop Stage */}
      <div
        className="relative flex min-h-0 flex-1 flex-row overflow-hidden"
        style={{ filter: `brightness(${prefs.brightness / 100})` }}
      >
        {/* Fixed Left Sidebar (Ubuntu Dock) */}
        <aside
          aria-label="Dock Ubuntu"
          className={`relative z-30 flex h-full shrink-0 flex-col items-center justify-between gap-2 border-r border-white/10 bg-[#180b14]/90 px-1.5 py-2.5 backdrop-blur-md ${
            prefs.compactDock ? 'w-12' : 'w-14 sm:w-16'
          }`}
        >
          <div className="terminal-scroll flex flex-1 flex-col items-center gap-1.5 overflow-y-auto overflow-x-hidden py-0.5">
            {dockPinnedIds.map((appId) => {
              const app = UBUNTU_APPS.find((a) => a.id === appId)!;
              const Icon = app.icon;
              const appWins = windows.filter((w) => w.appId === appId);
              const isOpen = appWins.length > 0;
              const isFocused = appWins.some((w) => w.id === focusedWindowId && !w.minimized);
              const tooltipTitle = getDockTitle(app);

              return (
                <React.Fragment key={appId}>
                  {appId === 'settings' && (
                    <div className="my-0.5 h-px w-7 bg-white/15 shrink-0" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (appId === 'trash') {
                        openAppWindow('files', { initialPath: 'trash:///', forceNew: false });
                      } else {
                        openAppWindow(appId);
                      }
                    }}
                    onDragOver={(e) => {
                      if (appId === 'trash' && e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                        e.preventDefault();
                        setDesktopDropTarget('dock-trash');
                      }
                    }}
                    onDragLeave={() => {
                      if (desktopDropTarget === 'dock-trash') setDesktopDropTarget(null);
                    }}
                    onDrop={(e) => {
                      if (appId === 'trash') handleDesktopDrop(e, 'trash:///');
                    }}
                    title={tooltipTitle}
                    aria-label={tooltipTitle}
                    className={`group relative flex shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105 ${
                      prefs.compactDock ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
                    } ${
                      appId === 'trash' && desktopDropTarget === 'dock-trash'
                        ? 'bg-rose-500/35 ring-2 ring-rose-400'
                        : isFocused
                          ? 'bg-white/15 ring-1 ring-white/25'
                          : 'hover:bg-white/10'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm ${app.accentBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    {appId === 'trash' && trashItems.length > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E95420] px-1 font-mono text-[9px] font-bold text-white">
                        {trashItems.length}
                      </span>
                    )}
                    {isOpen && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0.5 h-2.5 w-1 rounded-full bg-[#E95420]"
                      />
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setAppGridOpen((prev) => !prev);
              setApplicationsMenuOpen(false);
              setActivitiesOpen(false);
              setQuickSettingsOpen(false);
              setCalendarOpen(false);
            }}
            title="Afficher les applications"
            aria-label="Afficher les applications"
            className={`flex shrink-0 items-center justify-center rounded-xl transition-colors ${
              prefs.compactDock ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
            } ${appGridOpen ? 'bg-[#E95420] text-white' : 'text-slate-200 hover:bg-white/15'}`}
          >
            <LayoutGrid className="h-5 w-5" />
          </button>
        </aside>

        {/* Desktop Canvas Stage */}
        <div
          ref={desktopStageRef}
          className={`relative min-h-0 flex-1 overflow-hidden ${wallpaperBgGradient}`}
          onClick={() => {
            setSelectedDesktopPath(null);
            setDesktopContextMenu(null);
            setApplicationsMenuOpen(false);
            setQuickSettingsOpen(false);
            setCalendarOpen(false);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            setApplicationsMenuOpen(false);
            const rect = desktopStageRef.current?.getBoundingClientRect();
            const x = rect ? Math.min(rect.width - 210, Math.max(12, e.clientX - rect.left)) : 24;
            const y = rect ? Math.min(rect.height - 170, Math.max(12, e.clientY - rect.top)) : 24;
            setDesktopContextMenu({ x, y });
          }}
        >
          {/* Wallpaper Image Layer */}
          {prefs.wallpaper === 'aubergine' && (
            <Image
              src={ubuntuGnomeWallpaper}
              alt="Fond d'écran Ubuntu GNOME"
              fill
              priority
              referrerPolicy="no-referrer"
              className="pointer-events-none object-cover"
            />
          )}
          {prefs.wallpaper === 'midnight' && (
            <Image
              src={ubuntuMidnightWallpaper}
              alt="Fond d'écran Ubuntu Midnight"
              fill
              referrerPolicy="no-referrer"
              className="pointer-events-none object-cover"
            />
          )}

          {/* Desktop Icons Grid */}
          {prefs.showDesktopIcons && (
            <div className="relative z-10 flex h-full flex-col flex-wrap content-start gap-2 p-3 sm:p-4">
              {/* System Desktop Icons */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopPath('__home__');
                }}
                onDoubleClick={() => openAppWindow('files', { initialPath: homeDir })}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                    e.preventDefault();
                    setDesktopDropTarget(homeDir);
                  }
                }}
                onDragLeave={() => {
                  if (desktopDropTarget === homeDir) setDesktopDropTarget(null);
                }}
                onDrop={(e) => handleDesktopDrop(e, homeDir)}
                className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                  desktopDropTarget === homeDir
                    ? 'bg-emerald-500/30 ring-2 ring-emerald-400'
                    : selectedDesktopPath === '__home__'
                      ? 'bg-white/20 ring-1 ring-white/40'
                      : 'hover:bg-white/10'
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E95420]/90 text-white shadow-md">
                  <Home className="h-5 w-5" />
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                  Dossier perso
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopPath('__terminal__');
                }}
                onDoubleClick={() => openAppWindow('terminal')}
                className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                  selectedDesktopPath === '__terminal__'
                    ? 'bg-white/20 ring-1 ring-white/40'
                    : 'hover:bg-white/10'
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#300A24]/95 text-white shadow-md ring-1 ring-white/15">
                  <TerminalIcon className="h-5 w-5 text-emerald-300" />
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                  Terminal
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopPath('__trash__');
                }}
                onDoubleClick={() => openAppWindow('files', { initialPath: 'trash:///' })}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                    e.preventDefault();
                    setDesktopDropTarget('trash:///');
                  }
                }}
                onDragLeave={() => {
                  if (desktopDropTarget === 'trash:///') setDesktopDropTarget(null);
                }}
                onDrop={(e) => handleDesktopDrop(e, 'trash:///')}
                className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                  desktopDropTarget === 'trash:///'
                    ? 'bg-rose-500/30 ring-2 ring-rose-400'
                    : selectedDesktopPath === '__trash__'
                      ? 'bg-white/20 ring-1 ring-white/40'
                      : 'hover:bg-white/10'
                }`}
              >
                <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800/85 text-white shadow-md ring-1 ring-white/15">
                  <Trash2 className="h-5 w-5 text-rose-300" />
                  {trashItems.length > 0 && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-[#E95420] px-1.5 font-mono text-[9px] font-bold">
                      {trashItems.length}
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                  Corbeille
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopPath('__desktop_tp__');
                }}
                onDoubleClick={() => openAppWindow('files', { initialPath: `${homeDir}/Desktop`, forceNew: true })}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-linuxlab-path')) {
                    e.preventDefault();
                    setDesktopDropTarget(`${homeDir}/Desktop`);
                  }
                }}
                onDragLeave={() => {
                  if (desktopDropTarget === `${homeDir}/Desktop`) setDesktopDropTarget(null);
                }}
                onDrop={(e) => handleDesktopDrop(e, `${homeDir}/Desktop`)}
                className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                  desktopDropTarget === `${homeDir}/Desktop`
                    ? 'bg-emerald-500/30 ring-2 ring-emerald-400'
                    : selectedDesktopPath === '__desktop_tp__'
                      ? 'bg-white/20 ring-1 ring-white/40'
                      : 'hover:bg-white/10'
                }`}
              >
                <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-sky-900/85 text-white shadow-md ring-1 ring-white/15">
                  <Folder className="h-5 w-5 text-sky-300" />
                  <span className="absolute -right-1 -top-1 rounded-full bg-sky-600 px-1.5 font-mono text-[9px] font-bold">
                    {desktopTpItems.length}
                  </span>
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                  Desktop TP
                </span>
              </button>

              {/* Live ~/Bureau files & folders synced with VFS */}
              {bureauItems.map((item) => {
                const selected = selectedDesktopPath === item.path;
                const isDir = item.node.type === 'dir';
                const isDropTarget = isDir && desktopDropTarget === item.path;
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
                        setDesktopDropTarget(item.path);
                      }
                    }}
                    onDragLeave={() => {
                      if (desktopDropTarget === item.path) setDesktopDropTarget(null);
                    }}
                    onDrop={(e) => {
                      if (isDir) handleDesktopDrop(e, item.path);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDesktopPath(item.path);
                    }}
                    onDoubleClick={() => {
                      if (item.node.type === 'dir') {
                        openAppWindow('files', { initialPath: item.path, forceNew: true });
                      } else {
                        openAppWindow('editor', {
                          initialFilePath: item.path,
                          forceNew: true,
                        });
                      }
                    }}
                    className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                      isDropTarget
                        ? 'bg-emerald-500/30 ring-2 ring-emerald-400'
                        : selected
                          ? 'bg-white/20 ring-1 ring-white/40'
                          : 'hover:bg-white/10'
                    }`}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/35 text-white shadow-md backdrop-blur-xs ring-1 ring-white/15">
                      {item.node.type === 'dir' ? (
                        <Folder className="h-5 w-5 text-[#ff865c]" />
                      ) : (
                        <FileText className="h-5 w-5 text-sky-300" />
                      )}
                    </span>
                    <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                      {item.name}
                    </span>
                  </button>
                );
              })}

              {/* User-created ~/Desktop items also surfaced directly on Desktop */}
              {desktopTpItems
                .filter((item) => item.name !== 'tuto.txt')
                .map((item) => {
                  const selected = selectedDesktopPath === item.path;
                  const isDir = item.node.type === 'dir';
                  const isDropTarget = isDir && desktopDropTarget === item.path;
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
                          setDesktopDropTarget(item.path);
                        }
                      }}
                      onDragLeave={() => {
                        if (desktopDropTarget === item.path) setDesktopDropTarget(null);
                      }}
                      onDrop={(e) => {
                        if (isDir) handleDesktopDrop(e, item.path);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDesktopPath(item.path);
                      }}
                      onDoubleClick={() => {
                        if (item.node.type === 'dir') {
                          openAppWindow('files', { initialPath: item.path, forceNew: true });
                        } else {
                          openAppWindow('editor', {
                            initialFilePath: item.path,
                            forceNew: true,
                          });
                        }
                      }}
                      className={`flex w-20 flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors ${
                        isDropTarget
                          ? 'bg-emerald-500/30 ring-2 ring-emerald-400'
                          : selected
                            ? 'bg-white/20 ring-1 ring-white/40'
                            : 'hover:bg-white/10'
                      }`}
                    >
                      <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-black/35 text-white shadow-md backdrop-blur-xs ring-1 ring-sky-400/35">
                        {item.node.type === 'dir' ? (
                          <Folder className="h-5 w-5 text-sky-300" />
                        ) : (
                          <FileText className="h-5 w-5 text-emerald-300" />
                        )}
                        <span className="absolute -bottom-1 rounded bg-sky-600 px-1 text-[8px] font-bold uppercase">
                          TP
                        </span>
                      </span>
                      <span className="w-full truncate text-[11px] font-semibold text-white drop-shadow">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}

          {/* Live Terminal ↔ Desktop Conky-style Sync HUD */}
          {showDesktopHud ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="hidden md:flex absolute right-3 top-3 z-10 w-72 flex-col gap-2.5 rounded-2xl border border-white/15 bg-[#190c16]/75 p-3 text-[11px] text-white shadow-xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Activity className="h-3.5 w-3.5 text-[#E95420]" />
                  <span>Terminal ↔ Bureau en direct</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDesktopHud(false)}
                  aria-label="Masquer le moniteur bureau"
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Répertoire actif (cwd)</span>
                  <span className="font-mono text-[#ff8a62]">{vfs.currentUser}</span>
                </div>
                <button
                  type="button"
                  onClick={() => openAppWindow('files', { initialPath: vfs.cwd, forceNew: true })}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-1.5 text-left font-mono text-[11px] text-emerald-300 hover:bg-black/45"
                  title="Ouvrir ce dossier dans Fichiers"
                >
                  <span className="truncate">{vfs.cwd}</span>
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#E95420]" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Contenu actuel ({cwdItems.length})</span>
                  <button
                    type="button"
                    onClick={tileTerminalAndFiles}
                    className="text-[#ff8a62] hover:underline"
                  >
                    Côte à côte
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto terminal-scroll">
                  {cwdItems.slice(0, 12).map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() =>
                        item.node.type === 'dir'
                          ? openAppWindow('files', { initialPath: item.path, forceNew: true })
                          : openAppWindow('editor', { initialFilePath: item.path, forceNew: true })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] hover:border-[#E95420] hover:bg-white/15"
                    >
                      {item.node.type === 'dir' ? (
                        <Folder className="h-2.5 w-2.5 text-[#ff865c]" />
                      ) : (
                        <FileText className="h-2.5 w-2.5 text-sky-300" />
                      )}
                      <span className="max-w-[100px] truncate">{item.name}</span>
                    </button>
                  ))}
                  {cwdItems.length === 0 && (
                    <span className="text-[10px] text-slate-400">Dossier vide</span>
                  )}
                </div>
              </div>

              {vfs.recentModifiedFiles && vfs.recentModifiedFiles.length > 0 && (
                <div className="space-y-1 border-t border-white/10 pt-2">
                  <div className="text-[10px] text-slate-300">Dernières actions VFS</div>
                  <div className="space-y-1 max-h-24 overflow-y-auto terminal-scroll">
                    {vfs.recentModifiedFiles.slice(0, 4).map((rec, i) => (
                      <div
                        key={`${rec.path}-${i}`}
                        className="flex items-center justify-between gap-2 rounded bg-white/5 px-2 py-1 text-[10px]"
                      >
                        <span className="truncate font-mono text-slate-200">{rec.path}</span>
                        <span className="shrink-0 rounded bg-[#E95420]/25 px-1.5 py-0.5 font-semibold text-[#ff9f7d]">
                          {rec.action}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDesktopHud(true);
              }}
              className="hidden md:inline-flex absolute right-3 top-3 z-10 items-center gap-1.5 rounded-full border border-white/15 bg-[#190c16]/80 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg backdrop-blur-md hover:bg-[#190c16]"
            >
              <Activity className="h-3.5 w-3.5 text-[#E95420]" />
              <span>Moniteur Terminal</span>
            </button>
          )}

          {/* Selected desktop item mobile/quick action pill */}
          {selectedDesktopPath && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-xl border border-white/15 bg-[#1d1d1d]/90 px-3 py-1.5 text-[11px] shadow-xl backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => {
                  if (selectedDesktopPath === '__home__') {
                    openAppWindow('files', { initialPath: homeDir });
                  } else if (selectedDesktopPath === '__terminal__') {
                    openAppWindow('terminal');
                  } else if (selectedDesktopPath === '__trash__') {
                    openAppWindow('files', { initialPath: 'trash:///' });
                  } else if (selectedDesktopPath === '__desktop_tp__') {
                    openAppWindow('files', { initialPath: `${homeDir}/Desktop`, forceNew: true });
                  } else {
                    const found =
                      bureauItems.find((i) => i.path === selectedDesktopPath) ||
                      desktopTpItems.find((i) => i.path === selectedDesktopPath);
                    if (found?.node.type === 'dir') {
                      openAppWindow('files', { initialPath: found.path, forceNew: true });
                    } else if (found) {
                      openAppWindow('editor', { initialFilePath: found.path, forceNew: true });
                    }
                  }
                }}
                className="rounded-md bg-[#E95420] px-2.5 py-1 font-semibold text-white hover:bg-[#d84817]"
              >
                Ouvrir
              </button>
              {!selectedDesktopPath.startsWith('__') && (
                <button
                  type="button"
                  onClick={() => {
                    const res = moveToTrashGui(vfs, selectedDesktopPath);
                    if (!res.error) {
                      onUpdateVfs(res.nextState);
                      setSelectedDesktopPath(null);
                    }
                  }}
                  className="rounded-md border border-rose-400/40 px-2 py-1 text-rose-300 hover:bg-rose-500/20"
                >
                  Corbeille
                </button>
              )}
            </div>
          )}

          {/* Desktop Right-Click Context Menu */}
          {desktopContextMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ left: desktopContextMenu.x, top: desktopContextMenu.y }}
              className="absolute z-40 w-52 rounded-xl border border-white/15 bg-[#252525]/95 p-1.5 text-xs text-white shadow-2xl backdrop-blur-xl"
            >
              <button
                type="button"
                onClick={() => {
                  setDesktopCreateModal('folder');
                  setDesktopCreateName('');
                  setDesktopContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#E95420]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Nouveau dossier</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDesktopCreateModal('file');
                  setDesktopCreateName('');
                  setDesktopContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#E95420]"
              >
                <FilePlus className="h-3.5 w-3.5" />
                <span>Nouveau fichier texte</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleOpenPathInTerminal(`${homeDir}/Bureau`);
                  setDesktopContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#E95420]"
              >
                <TerminalIcon className="h-3.5 w-3.5" />
                <span>Ouvrir dans le Terminal</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openAppWindow('settings');
                  setDesktopContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#E95420]"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Changer l’arrière-plan…</span>
              </button>
            </div>
          )}

          {/* Desktop Create Modal */}
          {desktopCreateModal && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
            >
              <form
                onSubmit={handleDesktopCreateSubmit}
                className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#252525] p-4 space-y-3 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-bold">
                    {desktopCreateModal === 'folder'
                      ? 'Nouveau dossier sur le Bureau'
                      : 'Nouveau fichier sur le Bureau'}
                  </h4>
                  <button type="button" onClick={() => setDesktopCreateModal(null)}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={desktopCreateName}
                  onChange={(e) => setDesktopCreateName(e.target.value)}
                  placeholder={desktopCreateModal === 'folder' ? 'ex: Projets' : 'ex: notes.txt'}
                  className="w-full rounded-lg border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#E95420] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDesktopCreateModal(null)}
                    className="rounded-lg px-3 py-1.5 text-xs hover:bg-white/10"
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

          {/* Open Windows */}
          {windows.map((win) => {
            if (win.minimized) return null;
            const isFocused = win.id === focusedWindowId;
            const isDragging = draggingWindowId === win.id;
            const appMeta = UBUNTU_APPS.find((a) => a.id === win.appId);
            const WinIcon = appMeta?.icon || FolderOpen;

            return (
              <div
                key={win.id}
                data-ubuntu-window={win.id}
                onPointerDownCapture={() => {
                  if (focusedWindowId !== win.id) {
                    bringToFront(win.id);
                  }
                }}
                style={
                  win.maximized
                    ? { zIndex: win.zIndex, left: 6, top: 6, right: 6, bottom: 6 }
                    : {
                        zIndex: win.zIndex,
                        left: win.x,
                        top: win.y,
                        width: win.width,
                        height: win.height,
                      }
                }
                className={`absolute flex flex-col overflow-hidden rounded-xl border shadow-2xl ${
                  isDragging ? 'transition-none' : 'transition-shadow'
                } ${
                  isDragging
                    ? 'ring-2 ring-[#E95420]/70 border-[#E95420]/80'
                    : isFocused
                      ? prefs.gnomeDark
                        ? 'border-white/25 ring-1 ring-black/40'
                        : 'border-slate-300 ring-1 ring-black/15'
                      : prefs.gnomeDark
                        ? 'border-white/10 opacity-95'
                        : 'border-slate-300 opacity-95'
                }`}
              >
                {/* GNOME Window Titlebar (Draggable Handle) */}
                <div
                  onPointerDown={(e) => {
                    if (win.maximized) return;
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    if ((e.target as HTMLElement).closest('button')) return;
                    e.preventDefault();
                    bringToFront(win.id);
                    const winEl = e.currentTarget.closest('[data-ubuntu-window]') as HTMLElement | null;
                    const origX = winEl ? winEl.offsetLeft : win.x;
                    const origY = winEl ? winEl.offsetTop : win.y;
                    setDraggingWindowId(win.id);
                    dragRef.current = {
                      id: win.id,
                      mode: 'move',
                      startX: e.clientX,
                      startY: e.clientY,
                      origX,
                      origY,
                      origW: win.width,
                      origH: win.height,
                    };
                  }}
                  onDoubleClick={() => toggleMaximizeWindow(win.id)}
                  title={win.maximized ? 'Double-cliquer pour restaurer' : 'Glisser pour déplacer la fenêtre'}
                  className={`flex h-9 shrink-0 touch-none cursor-grab items-center justify-between gap-2 border-b px-3 active:cursor-grabbing ${
                    prefs.gnomeDark
                      ? isFocused
                        ? 'border-[#3a3a3a] bg-[#2c2c2c] text-white'
                        : 'border-[#333333] bg-[#242424] text-slate-400'
                      : isFocused
                        ? 'border-slate-200 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2 pointer-events-none">
                    <WinIcon className="h-3.5 w-3.5 shrink-0 text-[#E95420]" />
                    <span className="truncate text-xs font-semibold">{win.title}</span>
                  </div>

                  {/* Ubuntu Yaru Window Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleMinimizeWindow(win.id)}
                      aria-label="Réduire"
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMaximizeWindow(win.id)}
                      aria-label={win.maximized ? 'Restaurer' : 'Agrandir'}
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                    >
                      <Square className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => closeWindow(win.id)}
                      aria-label="Fermer"
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E95420] text-white hover:bg-[#c94112]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Window Content Body */}
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  {draggingWindowId !== null && (
                    <div className="absolute inset-0 z-30 bg-transparent" aria-hidden="true" />
                  )}
                  {win.appId === 'files' && (
                    <UbuntuFileManager
                      vfs={vfs}
                      onUpdateVfs={onUpdateVfs}
                      initialPath={win.initialPath}
                      gnomeDark={prefs.gnomeDark}
                      defaultShowHidden={prefs.showHiddenFiles}
                      clipboard={clipboard}
                      onSetClipboard={setClipboard}
                      onOpenFileInEditor={(fp) =>
                        openAppWindow('editor', { initialFilePath: fp, forceNew: true })
                      }
                      onOpenFileInBrowser={(fp) =>
                        openAppWindow('browser', {
                          initialUrl: `file://${fp}`,
                          forceNew: true,
                        })
                      }
                      onOpenPathInTerminal={handleOpenPathInTerminal}
                      onSyncTerminalCwd={(dirPath) => onExecute(`cd "${dirPath}"`)}
                      onRunScriptInTerminal={(fp) => handleRunInTerminal(`bash "${fp}"`)}
                    />
                  )}

                  {win.appId === 'terminal' && (
                    <div className="terminal-scroll h-full overflow-y-auto bg-[#300A24] p-2">
                      <LinuxTerminal
                        vfs={vfs}
                        entries={entries}
                        onExecute={onExecute}
                        onCancelAuth={onCancelAuth}
                        onClear={onClearTerminal}
                        onReset={onResetVfs}
                        onCloseSession={onCloseSession}
                        prefillCommand={terminalPrefill}
                        onConsumePrefill={() => setTerminalPrefill(null)}
                        onAskLia={onAskLia}
                        compact
                        disableGlobalShortcuts
                        focusSignal={terminalFocusCounter}
                      />
                    </div>
                  )}

                  {win.appId === 'editor' && (
                    <UbuntuTextEditor
                      vfs={vfs}
                      onUpdateVfs={onUpdateVfs}
                      initialFilePath={win.initialFilePath}
                      gnomeDark={prefs.gnomeDark}
                    />
                  )}

                  {win.appId === 'calculator' && (
                    <UbuntuCalculator gnomeDark={prefs.gnomeDark} />
                  )}

                  {win.appId === 'browser' && (
                    <UbuntuBrowser
                      vfs={vfs}
                      gnomeDark={prefs.gnomeDark}
                      initialUrl={win.initialUrl}
                      onRunInTerminal={handleRunInTerminal}
                      onNavigateLinuxLabTab={onNavigateTab}
                    />
                  )}

                  {win.appId === 'monitor' && (
                    <UbuntuSystemMonitor
                      vfs={vfs}
                      onExecute={onExecute}
                      gnomeDark={prefs.gnomeDark}
                    />
                  )}

                  {win.appId === 'settings' && (
                    <UbuntuSettings
                      prefs={prefs}
                      onUpdatePrefs={updatePrefs}
                      vfs={vfs}
                      onResetVfs={onResetVfs}
                    />
                  )}
                </div>

                {/* Resize Handle (bottom-right) */}
                {!win.maximized && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      bringToFront(win.id);
                      setDraggingWindowId(win.id);
                      dragRef.current = {
                        id: win.id,
                        mode: 'resize',
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: win.x,
                        origY: win.y,
                        origW: win.width,
                        origH: win.height,
                      };
                    }}
                    className="absolute bottom-0 right-0 z-20 h-4 w-4 touch-none cursor-nwse-resize"
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}

          {/* GNOME Activities Overview Overlay */}
          {activitiesOpen && (
            <div
              onClick={() => setActivitiesOpen(false)}
              className="absolute inset-0 z-40 flex flex-col bg-[#1b0c16]/85 p-5 backdrop-blur-lg space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">
                  Vue d’ensemble Activités ({windows.length} fenêtre{windows.length > 1 ? 's' : ''})
                </h3>
                <button
                  type="button"
                  onClick={() => setActivitiesOpen(false)}
                  className="rounded-lg bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
                >
                  Fermer
                </button>
              </div>

              {windows.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-300">
                  <p>Aucune fenêtre ouverte.</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivitiesOpen(false);
                      setAppGridOpen(true);
                    }}
                    className="rounded-lg bg-[#E95420] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Ouvrir une application
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {windows.map((win) => {
                    const meta = UBUNTU_APPS.find((a) => a.id === win.appId);
                    const Icon = meta?.icon || FolderOpen;
                    return (
                      <div
                        key={win.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          bringToFront(win.id);
                          setActivitiesOpen(false);
                        }}
                        className="group cursor-pointer rounded-2xl border border-white/15 bg-white/10 p-4 transition-colors hover:border-[#E95420] hover:bg-white/15"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-semibold">
                            <Icon className="h-4 w-4 text-[#ff865c]" />
                            <span className="truncate">{win.title}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              closeWindow(win.id);
                            }}
                            className="rounded-full bg-black/30 p-1 hover:bg-[#E95420]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-300">
                          {win.minimized ? 'Réduite · Cliquer pour restaurer' : 'Cliquer pour basculer'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* GNOME Applications Launcher Grid */}
          {appGridOpen && (
            <div
              onClick={() => setAppGridOpen(false)}
              className="terminal-scroll absolute inset-0 z-40 overflow-y-auto bg-[#180a13]/90 p-5 backdrop-blur-xl space-y-5"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-auto flex max-w-md items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2"
              >
                <Search className="h-4 w-4 text-slate-300" />
                <input
                  type="text"
                  autoFocus
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Rechercher une application Ubuntu..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-auto max-w-3xl space-y-5"
              >
                <div>
                  <p className="mb-3 text-xs font-semibold text-slate-300">
                    Applications Ubuntu GNOME
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {filteredApps.map((app) => {
                      const Icon = app.icon;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() =>
                            app.id === 'trash'
                              ? openAppWindow('files', { initialPath: 'trash:///' })
                              : openAppWindow(app.id)
                          }
                          className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center transition-colors hover:border-[#E95420] hover:bg-white/15"
                        >
                          <span
                            className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg ${app.accentBg}`}
                          >
                            <Icon className="h-6 w-6" />
                          </span>
                          <span className="text-xs font-semibold">{app.label}</span>
                          <span className="line-clamp-2 text-[10px] text-slate-300">
                            {app.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Integrated LinuxLab Learning Shortcuts */}
                <div className="border-t border-white/10 pt-4">
                  <p className="mb-3 text-xs font-semibold text-slate-300">
                    Passerelles pédagogiques LinuxLab
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { id: 'cours' as const, label: 'Cours Linux', icon: BookOpen },
                      { id: 'exercices' as const, label: 'Atelier TP', icon: CheckSquare },
                      { id: 'commandes' as const, label: 'Atlas Commandes', icon: Compass },
                      { id: 'simulateurs' as const, label: 'Simulateurs', icon: Sliders },
                    ].map((shortcut) => {
                      const Icon = shortcut.icon;
                      return (
                        <button
                          key={shortcut.id}
                          type="button"
                          onClick={() => {
                            setIsFullscreenOs(false);
                            onNavigateTab(shortcut.id);
                          }}
                          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left text-xs font-semibold hover:border-[#E95420] hover:bg-white/15"
                        >
                          <Icon className="h-4 w-4 text-[#ff865c]" />
                          <span>{shortcut.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GDM Ubuntu Lock Screen */}
          {isLocked && (
            <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#2c001e]/95 p-6 text-center backdrop-blur-xl space-y-5">
              <div className="font-mono text-5xl font-bold tabular-nums">{formattedLockTime}</div>
              <div className="space-y-2">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E95420] text-xl font-bold text-white shadow-lg">
                  {vfs.currentUser.slice(0, 2).toUpperCase()}
                </div>
                <div className="font-display text-lg font-bold">{vfs.currentUser}</div>
                <p className="text-xs text-slate-300">Session Ubuntu GNOME verrouillée</p>
              </div>
              <button
                type="button"
                onClick={() => setIsLocked(false)}
                className="rounded-full bg-[#E95420] px-6 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#d84817]"
              >
                Déverrouiller la session
              </button>
              {onExitDesktop && (
                <button
                  type="button"
                  onClick={onExitDesktop}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/20"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Retourner à LinuxLab</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
