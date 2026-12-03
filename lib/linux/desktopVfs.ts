import {
  cloneVfs,
  ensureUbuntuUserFolders,
  formatMode,
  formatOctal,
  getNodeAtPath,
  resolvePath,
  VfsNode,
  VfsState,
} from '@/lib/linux/vfs';

export interface DirectoryEntryItem {
  name: string;
  path: string;
  node: VfsNode;
  formattedMode: string;
  octalMode: string;
}

export interface TrashEntryItem {
  id: string;
  name: string;
  originalPath: string;
  originalParent: string;
  deletedAt: string;
  type: VfsNode['type'];
  size: number;
}

export interface GuiVfsResult {
  nextState: VfsState;
  error?: string;
  targetPath?: string;
}

function getUserHome(vfs: VfsState): string {
  return vfs.env.HOME || (vfs.currentUser === 'root' ? '/root' : `/home/${vfs.currentUser}`);
}

function getTrashRootPath(vfs: VfsState): string {
  const home = getUserHome(vfs);
  return `${home === '/' ? '' : home}/.local/share/Trash`;
}

function cloneNodeDeep(node: VfsNode): VfsNode {
  const copy: VfsNode = { ...node };
  if (node.children) {
    copy.children = {};
    for (const k of Object.keys(node.children)) {
      copy.children[k] = cloneNodeDeep(node.children[k]);
    }
  }
  return copy;
}

function nowTimeString(): string {
  try {
    return new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '00:00:00';
  }
}

function recordGuiAction(
  state: VfsState,
  path: string,
  action: 'créé' | 'modifié' | 'droits' | 'supprimé'
): void {
  const next = [{ path, action, at: nowTimeString() }, ...(state.recentModifiedFiles || [])].slice(
    0,
    15
  );
  state.recentModifiedFiles = next;
}

function splitParentAndName(absPath: string): { parentPath: string; name: string } {
  if (absPath === '/') return { parentPath: '/', name: '/' };
  const idx = absPath.lastIndexOf('/');
  return {
    parentPath: idx <= 0 ? '/' : absPath.slice(0, idx),
    name: absPath.slice(idx + 1),
  };
}

function ensureTrashStructure(state: VfsState): {
  filesDir: VfsNode;
  manifestFile: VfsNode;
} {
  const home = getUserHome(state);
  const ensured = ensureUbuntuUserFolders(state);
  if (ensured !== state) {
    state.root = ensured.root;
    state.nextInode = ensured.nextInode;
  }

  let nextInode = state.nextInode || 1400;
  const ensureDir = (parent: VfsNode, name: string, mode = 0o755): VfsNode => {
    if (!parent.children) parent.children = {};
    if (!parent.children[name] || parent.children[name].type !== 'dir') {
      parent.children[name] = {
        name,
        type: 'dir',
        mode,
        owner: state.currentUser,
        group: state.currentUser,
        size: 4096,
        inode: ++nextInode,
        links: 2,
        mtime: 'Déc 01 09:30',
        children: {},
      };
    }
    return parent.children[name];
  };

  const homeNode = getNodeAtPath(state, home, false) || getNodeAtPath(state, '/home/etudiant', false)!;
  const localDir = ensureDir(homeNode, '.local', 0o755);
  const shareDir = ensureDir(localDir, 'share', 0o755);
  const trashDir = ensureDir(shareDir, 'Trash', 0o700);
  const filesDir = ensureDir(trashDir, 'files', 0o700);
  ensureDir(trashDir, 'info', 0o700);

  if (!trashDir.children!['manifest.json']) {
    trashDir.children!['manifest.json'] = {
      name: 'manifest.json',
      type: 'file',
      mode: 0o600,
      owner: state.currentUser,
      group: state.currentUser,
      size: 2,
      inode: ++nextInode,
      links: 1,
      mtime: 'Déc 01 09:30',
      content: '[]',
    };
  }
  state.nextInode = nextInode + 1;
  return { filesDir, manifestFile: trashDir.children!['manifest.json'] };
}

function readTrashManifest(state: VfsState): TrashEntryItem[] {
  const trashRoot = getTrashRootPath(state);
  const manifestNode = getNodeAtPath(state, `${trashRoot}/manifest.json`, false);
  if (!manifestNode || manifestNode.type !== 'file' || !manifestNode.content) return [];
  try {
    const parsed = JSON.parse(manifestNode.content);
    return Array.isArray(parsed) ? (parsed as TrashEntryItem[]) : [];
  } catch {
    return [];
  }
}

function writeTrashManifest(manifestFile: VfsNode, items: TrashEntryItem[]): void {
  const text = JSON.stringify(items);
  manifestFile.content = text;
  manifestFile.size = text.length;
}

export function listDirectory(
  vfs: VfsState,
  dirPath: string,
  showHidden = false
): DirectoryEntryItem[] {
  const resolved = resolvePath(vfs, dirPath);
  const dirNode = getNodeAtPath(vfs, resolved, true);
  if (!dirNode || dirNode.type !== 'dir' || !dirNode.children) return [];

  return Object.keys(dirNode.children)
    .filter((name) => showHidden || !name.startsWith('.'))
    .map((name) => {
      const node = dirNode.children![name];
      const fullPath = resolved === '/' ? `/${name}` : `${resolved}/${name}`;
      return {
        name,
        path: fullPath,
        node,
        formattedMode: formatMode(node),
        octalMode: formatOctal(node.mode),
      };
    })
    .sort((a, b) => {
      if (a.node.type === 'dir' && b.node.type !== 'dir') return -1;
      if (a.node.type !== 'dir' && b.node.type === 'dir') return 1;
      return a.name.localeCompare(b.name, 'fr');
    });
}

export function listTrashItems(vfs: VfsState): TrashEntryItem[] {
  const trashRoot = getTrashRootPath(vfs);
  const filesDir = getNodeAtPath(vfs, `${trashRoot}/files`, false);
  const items = readTrashManifest(vfs);
  if (!filesDir || filesDir.type !== 'dir' || !filesDir.children) return [];
  return items.filter((item) => Boolean(filesDir.children![item.id]));
}

export function createDirectoryGui(
  vfs: VfsState,
  parentPath: string,
  folderName: string
): GuiVfsResult {
  const cleanName = folderName.trim().replace(/\//g, '');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    return { nextState: vfs, error: 'Nom de dossier invalide.' };
  }

  const nextState = cloneVfs(vfs);
  const resolvedParent = resolvePath(nextState, parentPath);
  const parent = getNodeAtPath(nextState, resolvedParent, true);
  if (!parent || parent.type !== 'dir' || !parent.children) {
    return { nextState: vfs, error: 'Répertoire parent introuvable.' };
  }
  if (parent.children[cleanName]) {
    return { nextState: vfs, error: `« ${cleanName} » existe déjà.` };
  }

  const inode = ++nextState.nextInode;
  parent.children[cleanName] = {
    name: cleanName,
    type: 'dir',
    mode: 0o755 & ~nextState.umask,
    owner: nextState.currentUser,
    group: nextState.currentUser,
    size: 4096,
    inode,
    links: 2,
    mtime: 'Déc 01 09:45',
    children: {},
  };

  const createdPath =
    resolvedParent === '/' ? `/${cleanName}` : `${resolvedParent}/${cleanName}`;
  recordGuiAction(nextState, createdPath, 'créé');
  return { nextState, targetPath: createdPath };
}

export function createFileGui(
  vfs: VfsState,
  parentPath: string,
  fileName: string,
  content = ''
): GuiVfsResult {
  const cleanName = fileName.trim().replace(/\//g, '');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    return { nextState: vfs, error: 'Nom de fichier invalide.' };
  }

  const nextState = cloneVfs(vfs);
  const resolvedParent = resolvePath(nextState, parentPath);
  const parent = getNodeAtPath(nextState, resolvedParent, true);
  if (!parent || parent.type !== 'dir' || !parent.children) {
    return { nextState: vfs, error: 'Répertoire parent introuvable.' };
  }
  if (parent.children[cleanName]) {
    return { nextState: vfs, error: `« ${cleanName} » existe déjà.` };
  }

  const inode = ++nextState.nextInode;
  parent.children[cleanName] = {
    name: cleanName,
    type: 'file',
    mode: 0o666 & ~nextState.umask,
    owner: nextState.currentUser,
    group: nextState.currentUser,
    size: content.length,
    inode,
    links: 1,
    mtime: 'Déc 01 09:45',
    content,
  };

  const createdPath =
    resolvedParent === '/' ? `/${cleanName}` : `${resolvedParent}/${cleanName}`;
  recordGuiAction(nextState, createdPath, 'créé');
  return { nextState, targetPath: createdPath };
}

export function writeFileContentGui(
  vfs: VfsState,
  filePath: string,
  content: string
): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const resolved = resolvePath(nextState, filePath);
  const existing = getNodeAtPath(nextState, resolved, true);

  if (existing) {
    if (existing.type !== 'file') {
      return { nextState: vfs, error: 'Impossible d’écrire sur un répertoire.' };
    }
    existing.content = content;
    existing.size = content.length;
    existing.mtime = 'Déc 01 09:50';
    recordGuiAction(nextState, resolved, 'modifié');
    return { nextState, targetPath: resolved };
  }

  const { parentPath, name } = splitParentAndName(resolved);
  return createFileGui(vfs, parentPath, name, content);
}

export function renameNodeGui(
  vfs: VfsState,
  itemPath: string,
  newName: string
): GuiVfsResult {
  const cleanName = newName.trim().replace(/\//g, '');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    return { nextState: vfs, error: 'Nouveau nom invalide.' };
  }

  const nextState = cloneVfs(vfs);
  const abs = resolvePath(nextState, itemPath);
  const { parentPath, name: oldName } = splitParentAndName(abs);
  if (abs === '/' || cleanName === oldName) {
    return { nextState: vfs };
  }

  const parent = getNodeAtPath(nextState, parentPath, true);
  if (!parent || parent.type !== 'dir' || !parent.children || !parent.children[oldName]) {
    return { nextState: vfs, error: 'Élément introuvable.' };
  }
  if (parent.children[cleanName]) {
    return { nextState: vfs, error: `« ${cleanName} » existe déjà.` };
  }

  const node = parent.children[oldName];
  delete parent.children[oldName];
  node.name = cleanName;
  parent.children[cleanName] = node;

  const newPath = parentPath === '/' ? `/${cleanName}` : `${parentPath}/${cleanName}`;
  recordGuiAction(nextState, newPath, 'modifié');
  return { nextState, targetPath: newPath };
}

function getUniqueName(parent: VfsNode, baseName: string): string {
  if (!parent.children || !parent.children[baseName]) return baseName;
  const dotIdx = baseName.lastIndexOf('.');
  const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const ext = dotIdx > 0 ? baseName.slice(dotIdx) : '';
  let candidate = `${stem} (copie)${ext}`;
  let idx = 2;
  while (parent.children[candidate]) {
    candidate = `${stem} (copie ${idx})${ext}`;
    idx += 1;
  }
  return candidate;
}

export function copyNodeGui(
  vfs: VfsState,
  sourcePath: string,
  targetDirPath: string
): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const absSrc = resolvePath(nextState, sourcePath);
  const absDstDir = resolvePath(nextState, targetDirPath);

  const srcNode = getNodeAtPath(nextState, absSrc, false);
  const dstDir = getNodeAtPath(nextState, absDstDir, true);
  if (!srcNode) return { nextState: vfs, error: 'Source introuvable.' };
  if (!dstDir || dstDir.type !== 'dir' || !dstDir.children) {
    return { nextState: vfs, error: 'Dossier de destination invalide.' };
  }
  if (absDstDir === absSrc || absDstDir.startsWith(`${absSrc}/`)) {
    return { nextState: vfs, error: 'Impossible de copier un dossier dans lui-même.' };
  }

  const targetName = getUniqueName(dstDir, srcNode.name);
  const cloned = cloneNodeDeep(srcNode);
  cloned.name = targetName;
  cloned.inode = ++nextState.nextInode;
  dstDir.children[targetName] = cloned;

  const newPath = absDstDir === '/' ? `/${targetName}` : `${absDstDir}/${targetName}`;
  recordGuiAction(nextState, newPath, 'créé');
  return { nextState, targetPath: newPath };
}

export function moveNodeGui(
  vfs: VfsState,
  sourcePath: string,
  targetDirPath: string
): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const absSrc = resolvePath(nextState, sourcePath);
  const absDstDir = resolvePath(nextState, targetDirPath);
  const { parentPath: srcParentPath, name: srcName } = splitParentAndName(absSrc);

  if (srcParentPath === absDstDir) {
    return { nextState: vfs, targetPath: absSrc };
  }
  if (absDstDir === absSrc || absDstDir.startsWith(`${absSrc}/`)) {
    return { nextState: vfs, error: 'Impossible de déplacer un dossier dans lui-même.' };
  }

  const srcParent = getNodeAtPath(nextState, srcParentPath, true);
  const dstDir = getNodeAtPath(nextState, absDstDir, true);
  if (!srcParent || !srcParent.children || !srcParent.children[srcName]) {
    return { nextState: vfs, error: 'Élément source introuvable.' };
  }
  if (!dstDir || dstDir.type !== 'dir' || !dstDir.children) {
    return { nextState: vfs, error: 'Dossier de destination invalide.' };
  }

  const movedNode = srcParent.children[srcName];
  delete srcParent.children[srcName];
  const targetName = getUniqueName(dstDir, movedNode.name);
  movedNode.name = targetName;
  dstDir.children[targetName] = movedNode;

  const newPath = absDstDir === '/' ? `/${targetName}` : `${absDstDir}/${targetName}`;
  recordGuiAction(nextState, newPath, 'modifié');
  return { nextState, targetPath: newPath };
}

export function moveToTrashGui(vfs: VfsState, itemPath: string): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const abs = resolvePath(nextState, itemPath);
  const { parentPath, name } = splitParentAndName(abs);
  if (abs === '/' || abs === '/home' || abs === '/home/etudiant') {
    return { nextState: vfs, error: 'Ce répertoire système ne peut pas être supprimé.' };
  }

  const parent = getNodeAtPath(nextState, parentPath, true);
  if (!parent || parent.type !== 'dir' || !parent.children || !parent.children[name]) {
    return { nextState: vfs, error: 'Élément introuvable.' };
  }

  const targetNode = parent.children[name];
  const { filesDir, manifestFile } = ensureTrashStructure(nextState);
  const trashId = `trash-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  delete parent.children[name];
  const storedNode = cloneNodeDeep(targetNode);
  storedNode.name = trashId;
  filesDir.children![trashId] = storedNode;

  const manifest = readTrashManifest(nextState);
  manifest.unshift({
    id: trashId,
    name,
    originalPath: abs,
    originalParent: parentPath,
    deletedAt: nowTimeString(),
    type: targetNode.type,
    size: targetNode.size,
  });
  writeTrashManifest(manifestFile, manifest);
  recordGuiAction(nextState, abs, 'supprimé');

  return { nextState };
}

export function restoreFromTrashGui(vfs: VfsState, trashId: string): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const { filesDir, manifestFile } = ensureTrashStructure(nextState);
  const manifest = readTrashManifest(nextState);
  const entry = manifest.find((m) => m.id === trashId);
  const storedNode = filesDir.children?.[trashId];

  if (!entry || !storedNode) {
    return { nextState: vfs, error: 'Élément introuvable dans la corbeille.' };
  }

  const home = getUserHome(nextState);
  let targetParent = getNodeAtPath(nextState, entry.originalParent, true);
  let targetParentPath = entry.originalParent;
  if (!targetParent || targetParent.type !== 'dir' || !targetParent.children) {
    targetParent = getNodeAtPath(nextState, home, true);
    targetParentPath = home;
  }
  if (!targetParent || !targetParent.children) {
    return { nextState: vfs, error: 'Impossible de restaurer cet élément.' };
  }

  const restoredName = getUniqueName(targetParent, entry.name);
  const restoredNode = cloneNodeDeep(storedNode);
  restoredNode.name = restoredName;
  targetParent.children[restoredName] = restoredNode;

  delete filesDir.children![trashId];
  writeTrashManifest(
    manifestFile,
    manifest.filter((m) => m.id !== trashId)
  );

  const restoredPath =
    targetParentPath === '/' ? `/${restoredName}` : `${targetParentPath}/${restoredName}`;
  recordGuiAction(nextState, restoredPath, 'créé');
  return { nextState, targetPath: restoredPath };
}

export function deleteFromTrashPermanentlyGui(
  vfs: VfsState,
  trashId: string
): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const { filesDir, manifestFile } = ensureTrashStructure(nextState);
  const manifest = readTrashManifest(nextState);
  if (filesDir.children?.[trashId]) {
    delete filesDir.children[trashId];
  }
  writeTrashManifest(
    manifestFile,
    manifest.filter((m) => m.id !== trashId)
  );
  return { nextState };
}

export function emptyTrashGui(vfs: VfsState): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const { filesDir, manifestFile } = ensureTrashStructure(nextState);
  filesDir.children = {};
  writeTrashManifest(manifestFile, []);
  return { nextState };
}

export function chmodNodeGui(
  vfs: VfsState,
  itemPath: string,
  modeOctal: number
): GuiVfsResult {
  const nextState = cloneVfs(vfs);
  const abs = resolvePath(nextState, itemPath);
  const node = getNodeAtPath(nextState, abs, false);
  if (!node) return { nextState: vfs, error: 'Élément introuvable.' };
  node.mode = modeOctal & 0o7777;
  recordGuiAction(nextState, abs, 'droits');
  return { nextState, targetPath: abs };
}
