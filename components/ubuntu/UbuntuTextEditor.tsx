'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Save,
  FilePlus,
  FolderOpen,
  X,
  Check,
  FileText,
} from 'lucide-react';
import { VfsState, getNodeAtPath } from '@/lib/linux/vfs';
import { writeFileContentGui, listDirectory } from '@/lib/linux/desktopVfs';

interface EditorDocTab {
  id: string;
  filePath: string | null;
  title: string;
  content: string;
  savedContent: string;
}

interface UbuntuTextEditorProps {
  vfs: VfsState;
  onUpdateVfs: (nextVfs: VfsState) => void;
  initialFilePath?: string;
  gnomeDark: boolean;
}

function makeDocFromPath(vfs: VfsState, filePath?: string): EditorDocTab {
  if (filePath) {
    const node = getNodeAtPath(vfs, filePath, true);
    if (node && node.type === 'file') {
      const content = node.content || '';
      return {
        id: `doc-${filePath}`,
        filePath,
        title: node.name,
        content,
        savedContent: content,
      };
    }
  }
  return {
    id: 'doc-untitled-1',
    filePath: null,
    title: 'Sans titre.txt',
    content: '',
    savedContent: '',
  };
}

export default function UbuntuTextEditor({
  vfs,
  onUpdateVfs,
  initialFilePath,
  gnomeDark,
}: UbuntuTextEditorProps) {
  const homeDir = vfs.env.HOME || `/home/${vfs.currentUser}`;
  const [tabs, setTabs] = useState<EditorDocTab[]>(() => [
    makeDocFromPath(vfs, initialFilePath || `${homeDir}/Bureau/Bienvenue-Ubuntu.txt`),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(
    () =>
      makeDocFromPath(vfs, initialFilePath || `${homeDir}/Bureau/Bienvenue-Ubuntu.txt`).id
  );
  const [showOpenPicker, setShowOpenPicker] = useState(false);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState(`${homeDir}/Documents`);
  const [saveAsName, setSaveAsName] = useState('nouveau-document.txt');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const nextDocSeqRef = useRef<number>(2);

  const activeDoc = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const availableFiles = useMemo(() => {
    const dirs = Array.from(
      new Set([
        vfs.cwd,
        homeDir,
        `${homeDir}/Bureau`,
        `${homeDir}/Documents`,
        `${homeDir}/Téléchargements`,
        `${homeDir}/Desktop`,
      ].filter(Boolean))
    );
    const seen = new Set<string>();
    return dirs
      .flatMap((d) =>
        listDirectory(vfs, d, false).filter((item) => item.node.type === 'file')
      )
      .filter((item) => {
        if (seen.has(item.path)) return false;
        seen.add(item.path);
        return true;
      });
  }, [vfs, homeDir]);

  const handleOpenFile = (path: string) => {
    const existing = tabs.find((t) => t.filePath === path);
    if (existing) {
      setActiveTabId(existing.id);
      setShowOpenPicker(false);
      return;
    }
    const nextDoc = makeDocFromPath(vfs, path);
    setTabs((prev) => [...prev, nextDoc]);
    setActiveTabId(nextDoc.id);
    setShowOpenPicker(false);
    setStatusMsg(null);
  };

  const handleNewTab = () => {
    nextDocSeqRef.current += 1;
    const id = `doc-${nextDocSeqRef.current}`;
    const newDoc: EditorDocTab = {
      id,
      filePath: null,
      title: `Document-${tabs.length + 1}.txt`,
      content: '',
      savedContent: '',
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(id);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length === 1) {
      nextDocSeqRef.current += 1;
      const fresh: EditorDocTab = {
        id: `doc-${nextDocSeqRef.current}`,
        filePath: null,
        title: 'Sans titre.txt',
        content: '',
        savedContent: '',
      };
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      return;
    }
    const filtered = tabs.filter((t) => t.id !== tabId);
    setTabs(filtered);
    if (activeTabId === tabId) {
      setActiveTabId(filtered[filtered.length - 1].id);
    }
  };

  const handleSave = () => {
    if (!activeDoc) return;
    const textToSave = getLiveTabContent(activeDoc);
    if (!activeDoc.filePath) {
      setSaveAsName(activeDoc.title);
      setShowSaveAs(true);
      return;
    }
    const res = writeFileContentGui(vfs, activeDoc.filePath, textToSave);
    if (res.error) {
      setStatusMsg(res.error);
      return;
    }
    onUpdateVfs(res.nextState);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeDoc.id
          ? { ...t, content: textToSave, savedContent: textToSave }
          : t
      )
    );
    setStatusMsg(`Enregistré dans ${activeDoc.filePath}`);
  };

  const handleSaveAsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !saveAsName.trim()) return;
    const textToSave = getLiveTabContent(activeDoc);
    const cleanName = saveAsName.trim().replace(/\//g, '');
    const fullPath = `${saveAsDir === '/' ? '' : saveAsDir}/${cleanName}`;
    const res = writeFileContentGui(vfs, fullPath, textToSave);
    if (res.error) {
      setStatusMsg(res.error);
      return;
    }
    onUpdateVfs(res.nextState);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeDoc.id
          ? {
              ...t,
              filePath: fullPath,
              title: cleanName,
              content: textToSave,
              savedContent: textToSave,
            }
          : t
      )
    );
    setShowSaveAs(false);
    setStatusMsg(`Enregistré sous ${fullPath}`);
  };

  const getLiveTabContent = (tab: EditorDocTab): string => {
    if (tab.content !== tab.savedContent || !tab.filePath) {
      return tab.content;
    }
    const vfsNode = getNodeAtPath(vfs, tab.filePath, true);
    if (vfsNode && vfsNode.type === 'file') {
      return vfsNode.content || '';
    }
    return tab.content;
  };

  const activeContent = activeDoc ? getLiveTabContent(activeDoc) : '';
  const lineCount = activeContent.split('\n').length || 1;
  const isDirty = activeDoc ? activeDoc.content !== activeDoc.savedContent : false;
  const isDeletedExternally = Boolean(
    activeDoc?.filePath && !getNodeAtPath(vfs, activeDoc.filePath, true)
  );

  const surfaceCls = gnomeDark
    ? 'bg-[#1e1e1e] text-slate-100'
    : 'bg-white text-slate-900';
  const barCls = gnomeDark
    ? 'bg-[#2c2c2c] border-[#3c3c3c]'
    : 'bg-slate-100 border-slate-200';

  return (
    <div
      className={`relative flex h-full min-h-0 flex-col overflow-hidden text-xs ${surfaceCls}`}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleSave();
        }
      }}
    >
      {/* Toolbar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 ${barCls}`}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowOpenPicker((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
              gnomeDark
                ? 'border-[#444] bg-[#363636] hover:bg-[#404040]'
                : 'border-slate-300 bg-white hover:bg-slate-50'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#E95420]" />
            <span>Ouvrir</span>
          </button>
          <button
            type="button"
            onClick={handleNewTab}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
              gnomeDark
                ? 'border-[#444] bg-[#363636] hover:bg-[#404040]'
                : 'border-slate-300 bg-white hover:bg-slate-50'
            }`}
          >
            <FilePlus className="h-3.5 w-3.5" />
            <span>Nouveau</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#E95420] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#d84817]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Enregistrer{isDirty ? ' *' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveAsName(activeDoc?.title || 'document.txt');
              setShowSaveAs(true);
            }}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
              gnomeDark
                ? 'border-[#444] bg-[#363636] hover:bg-[#404040]'
                : 'border-slate-300 bg-white hover:bg-slate-50'
            }`}
          >
            Enregistrer sous…
          </button>
        </div>
      </div>

      {/* Document Tabs */}
      <div
        className={`terminal-scroll flex items-center gap-1 overflow-x-auto border-b px-2 py-1 ${
          gnomeDark ? 'border-[#333] bg-[#242424]' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {tabs.map((tab) => {
          const active = tab.id === activeDoc?.id;
          const dirty = tab.content !== tab.savedContent;
          return (
            <div
              key={tab.id}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] ${
                active
                  ? gnomeDark
                    ? 'bg-[#1e1e1e] font-semibold text-white ring-1 ring-white/15'
                    : 'bg-white font-semibold text-slate-900 shadow-2xs ring-1 ring-slate-200'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className="flex items-center gap-1.5"
              >
                <FileText className="h-3 w-3 text-[#E95420]" />
                <span>
                  {tab.title}
                  {dirty ? ' •' : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleCloseTab(tab.id)}
                className="rounded p-0.5 hover:bg-black/15 dark:hover:bg-white/15"
                aria-label={`Fermer ${tab.title}`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Editor Area with Line Numbers */}
      <div className="flex min-h-0 flex-1 overflow-hidden font-mono text-xs">
        <div
          aria-hidden="true"
          className={`select-none border-r px-2.5 py-3 text-right leading-relaxed opacity-45 tabular-nums ${
            gnomeDark ? 'border-[#333] bg-[#1a1a1a]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          value={activeContent}
          onChange={(e) => {
            const val = e.target.value;
            setTabs((prev) =>
              prev.map((t) => (t.id === activeDoc?.id ? { ...t, content: val } : t))
            );
          }}
          spellCheck={false}
          placeholder="Saisissez votre texte, script shell (#!/bin/bash) ou note..."
          className="terminal-scroll min-h-0 flex-1 resize-none bg-transparent p-3 leading-relaxed focus:outline-none"
        />
      </div>

      {/* Status Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1 text-[11px] opacity-80 ${barCls}`}>
        <span className="truncate font-mono">
          {activeDoc?.filePath || 'Nouveau fichier non enregistré'}
          {isDeletedExternally ? ' (supprimé dans le VFS)' : ''} · {lineCount} lignes ·{' '}
          {activeContent.length} car.
        </span>
        {statusMsg && (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
            <Check className="h-3 w-3" />
            <span>{statusMsg}</span>
          </span>
        )}
      </div>

      {/* Open File Picker Overlay */}
      {showOpenPicker && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
          <div
            className={`w-full max-w-md rounded-xl border p-4 shadow-xl space-y-3 ${
              gnomeDark ? 'border-[#444] bg-[#282828]' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Ouvrir un fichier du système VFS</h4>
              <button type="button" onClick={() => setShowOpenPicker(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="terminal-scroll max-h-64 space-y-1 overflow-y-auto">
              {availableFiles.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleOpenFile(item.path)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-[#E95420] hover:text-white"
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="font-mono text-[10px] opacity-75">{item.path}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Save As Overlay */}
      {showSaveAs && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveAsSubmit}
            className={`w-full max-w-sm rounded-xl border p-4 shadow-xl space-y-3 ${
              gnomeDark ? 'border-[#444] bg-[#282828]' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Enregistrer dans le système Linux</h4>
              <button type="button" onClick={() => setShowSaveAs(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Dossier cible</label>
              <select
                value={saveAsDir}
                onChange={(e) => setSaveAsDir(e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${
                  gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
                }`}
              >
                <option value={`${homeDir}/Bureau`}>Bureau ({homeDir}/Bureau)</option>
                <option value={`${homeDir}/Documents`}>Documents ({homeDir}/Documents)</option>
                <option value={`${homeDir}/Téléchargements`}>Téléchargements</option>
                <option value={homeDir}>Accueil ({homeDir})</option>
                <option value={`${homeDir}/Desktop`}>Desktop (TP)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Nom du fichier</label>
              <input
                type="text"
                autoFocus
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                  gnomeDark ? 'border-[#444] bg-[#1a1a1a] text-white' : 'border-slate-300 bg-white'
                }`}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveAs(false)}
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
    </div>
  );
}
