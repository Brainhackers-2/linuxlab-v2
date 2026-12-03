export type NodeType = 'dir' | 'file' | 'symlink' | 'block' | 'char';

export interface VfsNode {
  name: string;
  type: NodeType;
  mode: number; // e.g. 0o755, 0o1777, 0o4755
  owner: string;
  group: string;
  size: number;
  inode: number;
  links: number;
  mtime: string;
  content?: string;
  target?: string; // for symlinks
  children?: Record<string, VfsNode>;
  majorMinor?: string; // for block/char devices
}

export interface LinuxUser {
  username: string;
  uid: number;
  gid: number;
  info: string;
  home: string;
  shell: string;
  passwordState: 'x' | '!' | '!!' | '*' | '';
  passwordHash: string;
  expiry?: string;
}

export interface LinuxGroup {
  name: string;
  gid: number;
  members: string[];
}

export interface LinuxProcess {
  user: string;
  pid: number;
  ppid: number;
  cpu: string;
  mem: string;
  vsz: number;
  rss: number;
  tty: string;
  stat: string;
  start: string;
  time: string;
  command: string;
}

export interface PendingAuthState {
  kind: 'su' | 'sudo' | 'passwd_new' | 'passwd_confirm';
  targetUser: string;
  prompt: string;
  loginShell?: boolean;
  pendingCommand?: string;
  tempPassword?: string;
}

export interface UserSessionFrame {
  username: string;
  cwd: string;
  home: string;
}

export interface ModifiedFileRecord {
  path: string;
  action: 'créé' | 'modifié' | 'droits' | 'supprimé';
  at: string;
}

export interface VfsState {
  root: VfsNode;
  cwd: string;
  previousCwd: string;
  currentUser: string;
  umask: number;
  nextInode: number;
  users: LinuxUser[];
  groups: LinuxGroup[];
  processes: LinuxProcess[];
  env: Record<string, string>;
  history: string[];
  aliases: Record<string, string>;
  userPasswords: Record<string, string>;
  sessionStack: UserSessionFrame[];
  sudoAuthenticated: boolean;
  pendingAuth: PendingAuthState | null;
  recentModifiedFiles: ModifiedFileRecord[];
  crontabs?: Record<string, string[]>;
}

export interface CommandResult {
  output: string;
  error?: string;
  clear?: boolean;
  exit?: boolean;
  nextState: VfsState;
}

function cloneNode(node: VfsNode): VfsNode {
  const copy: VfsNode = { ...node };
  if (node.children) {
    copy.children = {};
    for (const key of Object.keys(node.children)) {
      copy.children[key] = cloneNode(node.children[key]);
    }
  }
  return copy;
}

export function cloneVfs(state: VfsState): VfsState {
  return {
    root: cloneNode(state.root),
    cwd: state.cwd,
    previousCwd: state.previousCwd,
    currentUser: state.currentUser,
    umask: state.umask,
    nextInode: state.nextInode,
    users: state.users.map((u) => ({ ...u })),
    groups: state.groups.map((g) => ({ ...g, members: [...g.members] })),
    processes: state.processes.map((p) => ({ ...p })),
    env: { ...state.env },
    history: [...state.history],
    aliases: { ...state.aliases },
    userPasswords: { ...state.userPasswords },
    sessionStack: state.sessionStack.map((s) => ({ ...s })),
    sudoAuthenticated: state.sudoAuthenticated,
    pendingAuth: state.pendingAuth ? { ...state.pendingAuth } : null,
    recentModifiedFiles: (state.recentModifiedFiles || []).map((f) => ({ ...f })),
    crontabs: state.crontabs
      ? Object.fromEntries(Object.entries(state.crontabs).map(([k, v]) => [k, [...v]]))
      : {},
  };
}

function makeDir(name: string, owner = 'root', group = 'root', mode = 0o755, inode = 100): VfsNode {
  return {
    name,
    type: 'dir',
    mode,
    owner,
    group,
    size: 4096,
    inode,
    links: 2,
    mtime: 'Nov 28 09:30',
    children: {},
  };
}

function makeFile(
  name: string,
  content = '',
  owner = 'etudiant',
  group = 'etudiant',
  mode = 0o644,
  inode = 200,
  customSize?: number
): VfsNode {
  return {
    name,
    type: 'file',
    mode,
    owner,
    group,
    size: customSize ?? content.length,
    inode,
    links: 1,
    mtime: 'Nov 28 09:45',
    content,
  };
}

function makeDevice(
  name: string,
  type: 'block' | 'char',
  majorMinor: string,
  inode = 300
): VfsNode {
  return {
    name,
    type,
    mode: 0o660,
    owner: 'root',
    group: type === 'block' ? 'disk' : 'tty',
    size: 0,
    inode,
    links: 1,
    mtime: 'Nov 28 08:00',
    majorMinor,
  };
}

function syncSystemFiles(state: VfsState): void {
  const etc = getNodeAtPath(state, '/etc');
  if (!etc || etc.type !== 'dir' || !etc.children) return;

  const passwdContent = state.users
    .map(
      (u) =>
        `${u.username}:${u.passwordState}:${u.uid}:${u.gid}:${u.info}:${u.home}:${u.shell}`
    )
    .join('\n');

  const shadowContent = state.users
    .map(
      (u) =>
        `${u.username}:${u.passwordHash}:19850:0:99999:7::${u.expiry ?? ''}:`
    )
    .join('\n');

  const groupContent = state.groups
    .map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`)
    .join('\n');

  etc.children['passwd'] = makeFile('passwd', passwdContent + '\n', 'root', 'root', 0o644, 150);
  etc.children['shadow'] = makeFile('shadow', shadowContent + '\n', 'root', 'shadow', 0o640, 151);
  etc.children['group'] = makeFile('group', groupContent + '\n', 'root', 'root', 0o644, 152);
}

export function createInitialVfs(): VfsState {
  let inode = 1000;
  const next = () => ++inode;

  const root = makeDir('/', 'root', 'root', 0o755, 2);

  const bin = makeDir('bin', 'root', 'root', 0o755, next());
  bin.children!['bash'] = makeFile('bash', '#!/bin/sh\n# GNU Bash binary', 'root', 'root', 0o755, next(), 1234376);
  bin.children!['ls'] = makeFile('ls', '# ELF binary ls', 'root', 'root', 0o755, next(), 142144);
  bin.children!['passwd'] = makeFile('passwd', '# ELF SUID binary passwd', 'root', 'root', 0o4755, next(), 68208);

  const dev = makeDir('dev', 'root', 'root', 0o755, next());
  dev.children!['sda'] = makeDevice('sda', 'block', '8, 0', next());
  dev.children!['sda1'] = makeDevice('sda1', 'block', '8, 1', next());
  dev.children!['sda2'] = makeDevice('sda2', 'block', '8, 2', next());
  dev.children!['hda1'] = makeDevice('hda1', 'block', '3, 1', next());
  dev.children!['tty1'] = makeDevice('tty1', 'char', '4, 1', next());
  dev.children!['tty2'] = makeDevice('tty2', 'char', '4, 2', next());
  dev.children!['null'] = makeDevice('null', 'char', '1, 3', next());
  dev.children!['zero'] = makeDevice('zero', 'char', '1, 5', next());
  dev.children!['random'] = makeDevice('random', 'char', '1, 8', next());
  // Files matching Slide 67 exercise: /dev/*.C
  dev.children!['pilote.C'] = makeFile('pilote.C', '/* pilote peripherique */\nint init_drv() { return 0; }\n', 'root', 'root', 0o644, next());
  dev.children!['clavier.C'] = makeFile('clavier.C', '/* driver clavier */\nvoid read_key() {}\n', 'root', 'root', 0o644, next());

  const etc = makeDir('etc', 'root', 'root', 0o755, next());
  etc.children!['fstab'] = makeFile(
    'fstab',
    '/dev/sda1   /       ext4    defaults,errors=remount-ro   0   1\n/dev/sda2   none    swap    sw                           0   0\nproc        /proc   proc    defaults                     0   0\n',
    'root',
    'root',
    0o644,
    next()
  );
  etc.children!['inittab'] = makeFile(
    'inittab',
    '# Niveau d execution par defaut (SysVinit)\nid:5:initdefault:\nsi::sysinit:/etc/rc.d/rc.sysinit\nl0:0:wait:/etc/rc.d/rc 0\nl3:3:wait:/etc/rc.d/rc 3\nl5:5:wait:/etc/rc.d/rc 5\nl6:6:wait:/etc/rc.d/rc 6\n',
    'root',
    'root',
    0o644,
    next()
  );
  etc.children!['hosts'] = makeFile(
    'hosts',
    '127.0.0.1   localhost\n127.0.1.1   linuxlab-station\n',
    'root',
    'root',
    0o644,
    next()
  );
  const rcd = makeDir('rc.d', 'root', 'root', 0o755, next());
  rcd.children!['rc.sysinit'] = makeFile('rc.sysinit', '#!/bin/bash\nmount -a\nhostname linuxlab-station\n', 'root', 'root', 0o755, next());
  etc.children!['rc.d'] = rcd;

  const home = makeDir('home', 'root', 'root', 0o755, next());
  const etudiant = makeDir('etudiant', 'etudiant', 'etudiant', 0o755, next());

  const desktop = makeDir('Desktop', 'etudiant', 'etudiant', 0o755, next());
  const tutoLines = Array.from({ length: 25 }, (_, i) => {
    const n = i + 1;
    return `Ligne ${String(n).padStart(2, '0')} : Commandes Linux fondamentales - section ${Math.ceil(n / 5)}`;
  }).join('\n');
  desktop.children!['tuto.txt'] = makeFile('tuto.txt', tutoLines + '\n', 'etudiant', 'etudiant', 0o644, next());
  etudiant.children!['Desktop'] = desktop;

  const bureau = makeDir('Bureau', 'etudiant', 'etudiant', 0o755, next());
  bureau.children!['Bienvenue-Ubuntu.txt'] = makeFile(
    'Bienvenue-Ubuntu.txt',
    'Bienvenue sur votre bureau virtuel Ubuntu GNOME intégré à LinuxLab !\n\nAstuce : Tous les fichiers créés ici dans ~/Bureau ou dans ~/Documents sont synchronisés en temps réel avec le Terminal Bash.\nEssayez : ls -la ~/Bureau\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  bureau.children!['Commandes-utiles.txt'] = makeFile(
    'Commandes-utiles.txt',
    '# Aide-mémoire rapide\nls -la        # Lister les fichiers avec permissions\nmkdir dossier # Créer un répertoire\ntouch fichier # Créer un fichier vide\ncp src dst    # Copier un fichier\nmv src dst    # Renommer ou déplacer\nrm fichier    # Supprimer\nchmod 755 f   # Rendre exécutable\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Bureau'] = bureau;

  const documents = makeDir('Documents', 'etudiant', 'etudiant', 0o755, next());
  documents.children!['Cours-Linux.md'] = makeFile(
    'Cours-Linux.md',
    '# Architecture GNU/Linux & GNOME\n\n- Noyau Linux 6.8.0-generic\n- Shell interactif : GNU Bash\n- Environnement graphique : GNOME 46 (Ubuntu)\n- Arborescence standard FHS : /, /bin, /etc, /home, /usr, /var, /tmp\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  documents.children!['Notes-Permissions.txt'] = makeFile(
    'Notes-Permissions.txt',
    'r (4) = lecture | w (2) = écriture | x (1) = exécution / traversée\nExemple : chmod 755 script.sh -> rwxr-xr-x\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Documents'] = documents;

  const downloads = makeDir('Téléchargements', 'etudiant', 'etudiant', 0o755, next());
  downloads.children!['exercice-script.sh'] = makeFile(
    'exercice-script.sh',
    '#!/bin/bash\necho "Bonjour depuis Ubuntu GNOME LinuxLab !"\nuname -a\n',
    'etudiant',
    'etudiant',
    0o755,
    next()
  );
  downloads.children!['page-locale.html'] = makeFile(
    'page-locale.html',
    '<h1>Atelier Web Local LinuxLab</h1>\n<p>Ce fichier HTML provient de <strong>~/Téléchargements/page-locale.html</strong> dans votre système de fichiers virtuel.</p>\n<p>Modifiez-le avec l’Éditeur de texte ou <code>echo</code> dans le Terminal !</p>\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Téléchargements'] = downloads;

  const images = makeDir('Images', 'etudiant', 'etudiant', 0o755, next());
  images.children!['architecture-linux.svg'] = makeFile(
    'architecture-linux.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180"><rect width="360" height="180" rx="12" fill="#300A24"/><rect x="24" y="24" width="312" height="36" rx="8" fill="#E95420"/><text x="180" y="47" fill="#fff" font-size="14" text-anchor="middle" font-family="sans-serif">Applications &amp; GNOME Shell</text><rect x="24" y="72" width="312" height="36" rx="8" fill="#5E2750"/><text x="180" y="95" fill="#fff" font-size="14" text-anchor="middle" font-family="sans-serif">Shell Bash &amp; Bibliothèques GNU</text><rect x="24" y="120" width="312" height="36" rx="8" fill="#77216F"/><text x="180" y="143" fill="#fff" font-size="14" text-anchor="middle" font-family="sans-serif">Noyau Linux (Processus · VFS · Pilotes)</text></svg>',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  images.children!['schema-inodes.txt'] = makeFile(
    'schema-inodes.txt',
    '[Répertoire] --(nom + n° inode)--> [Inode] --(blocs de données)--> [Contenu]\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Images'] = images;

  const musique = makeDir('Musique', 'etudiant', 'etudiant', 0o755, next());
  musique.children!['playlist-focus.m3u'] = makeFile(
    'playlist-focus.m3u',
    '#EXTM3U\n#EXTINF:240,Terminal Lo-Fi - Session Bash\n#EXTINF:310,Kernel Ambient - Deep Focus\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Musique'] = musique;

  const videos = makeDir('Vidéos', 'etudiant', 'etudiant', 0o755, next());
  videos.children!['notes-capture.txt'] = makeFile(
    'notes-capture.txt',
    'Dossier Vidéos Ubuntu : stockez ici vos scripts et notes de démonstration.\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['Vidéos'] = videos;

  const localDir = makeDir('.local', 'etudiant', 'etudiant', 0o755, next());
  const shareDir = makeDir('share', 'etudiant', 'etudiant', 0o755, next());
  const trashDir = makeDir('Trash', 'etudiant', 'etudiant', 0o700, next());
  trashDir.children!['files'] = makeDir('files', 'etudiant', 'etudiant', 0o700, next());
  trashDir.children!['info'] = makeDir('info', 'etudiant', 'etudiant', 0o700, next());
  trashDir.children!['manifest.json'] = makeFile('manifest.json', '[]', 'etudiant', 'etudiant', 0o600, next());
  shareDir.children!['Trash'] = trashDir;
  localDir.children!['share'] = shareDir;
  etudiant.children!['.local'] = localDir;

  etudiant.children!['carnet-adresse'] = makeFile(
    'carnet-adresse',
    [
      'Sow Cheikhou    775431209   Dakar      cheikhou@univ-zig.sn',
      'Diallo Aminata  781234567   Ziguinchor aminata@tal.sn',
      'Ndiaye Moussa   769876543   Thies      moussa@linux.org',
      'Fall Fatou      774561122   Dakar      fatou.fall@mail.sn',
      'Ba Ibrahima     701122334   Saint-Louis ibrahima@edu.sn',
      'Toure Karim     778889900   Ziguinchor karim@lab.sn',
      'Sarr Mariama    783344556   Kaolack    mariama@sys.sn',
    ].join('\n') + '\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );

  etudiant.children!['test.txt'] = makeFile(
    'test.txt',
    'linux est puissant\nunix a inspire linux\ngnu/linux est libre\nubuntu debian fedora\nshell bash terminal\nlinux kernel 6.8\n',
    'etudiant',
    'etudiant',
    0o644,
    next()
  );
  etudiant.children!['app.php'] = makeFile('app.php', '<?php\necho "Bienvenue sur LinuxLab";\n?>\n', 'etudiant', 'etudiant', 0o644, next());
  etudiant.children!['notes.php'] = makeFile('notes.php', '<?php\n$cours = "GNU/Linux";\n?>\n', 'etudiant', 'etudiant', 0o644, next());

  // Globbing lab files matching Slide 66
  const globDir = makeDir('globbing', 'etudiant', 'etudiant', 0o755, next());
  for (const fname of ['Ita1', 'ita1', 'Ita2', 'ita2', 'ita', 'Ita', 'itaadarissa', 'istaadarissa']) {
    globDir.children![fname] = makeFile(fname, `Contenu de ${fname}\n`, 'etudiant', 'etudiant', 0o644, next());
  }
  etudiant.children!['globbing'] = globDir;

  // Directories for Slide 66 permissions table
  const d1 = makeDir('Dossier1', 'etudiant', 'etudiant', 0o700, next());
  const d2 = makeDir('Dossier2', 'etudiant', 'etudiant', 0o550, next());
  const d3 = makeDir('Dossier3', 'etudiant', 'etudiant', 0o755, next());
  etudiant.children!['Dossier1'] = d1;
  etudiant.children!['Dossier2'] = d2;
  etudiant.children!['Dossier3'] = d3;

  const karim = makeDir('karim', 'karim', 'karim', 0o755, next());
  karim.children!['notes.txt'] = makeFile('notes.txt', 'Notes de cours de Karim\n', 'karim', 'karim', 0o644, next());

  const toure = makeDir('toure', 'toure', 'toure', 0o755, next());
  toure.children!['bigdata.bin'] = makeFile('bigdata.bin', 'BINARY_DATASET_ARCHIVE', 'toure', 'toure', 0o644, next(), 2048000);
  toure.children!['petit.txt'] = makeFile('petit.txt', 'Petit fichier de test\n', 'toure', 'toure', 0o644, next());

  home.children!['etudiant'] = etudiant;
  home.children!['karim'] = karim;
  home.children!['toure'] = toure;

  const rootHome = makeDir('root', 'root', 'root', 0o700, next());
  rootHome.children!['secret.conf'] = makeFile('secret.conf', '# Configuration root confidentielle\nadmin_token=enabled\n', 'root', 'root', 0o600, next());

  const tmp = makeDir('tmp', 'root', 'root', 0o1777, next());
  tmp.children!['session.tmp'] = makeFile('session.tmp', 'temp lock\n', 'etudiant', 'etudiant', 0o644, next());
  tmp.children!['X11-unix'] = makeFile('X11-unix', 'socket', 'karim', 'karim', 0o644, next());

  const usr = makeDir('usr', 'root', 'root', 0o755, next());
  const include = makeDir('include', 'root', 'root', 0o755, next());
  for (const h of ['stdio.h', 'stdlib.h', 'assert.h', 'alpha_beta.h', 'ctype.h', 'errno.h', 'unistd.h']) {
    include.children![h] = makeFile(h, `/* Standard header ${h} */\n#ifndef _${h.toUpperCase().replace('.', '_')}\n`, 'root', 'root', 0o644, next());
  }
  const share = makeDir('share', 'root', 'root', 0o755, next());
  const doc = makeDir('doc', 'root', 'root', 0o755, next());
  doc.children!['linux-intro.txt'] = makeFile(
    'linux-intro.txt',
    'GNU/Linux : systeme multitache et multiutilisateur fonde sur le noyau Linux (1991).\n',
    'root',
    'root',
    0o644,
    next()
  );
  share.children!['doc'] = doc;
  usr.children!['include'] = include;
  usr.children!['share'] = share;

  const varDir = makeDir('var', 'root', 'root', 0o755, next());
  const log = makeDir('log', 'root', 'root', 0o755, next());
  log.children!['syslog'] = makeFile(
    'syslog',
    'Nov 28 08:00:01 linuxlab systemd[1]: Started System Logging Service.\nNov 28 08:00:02 linuxlab kernel: Linux version 6.8.0-generic\nNov 28 09:12:15 linuxlab sshd[1042]: Accepted publickey for etudiant\n',
    'root',
    'adm',
    0o640,
    next()
  );
  log.children!['auth.log'] = makeFile(
    'auth.log',
    'Nov 28 09:10:00 linuxlab login[812]: pam_unix(login:session): session opened for user etudiant\n',
    'root',
    'adm',
    0o640,
    next()
  );
  varDir.children!['log'] = log;

  root.children!['bin'] = bin;
  root.children!['dev'] = dev;
  root.children!['etc'] = etc;
  root.children!['home'] = home;
  root.children!['root'] = rootHome;
  root.children!['tmp'] = tmp;
  root.children!['usr'] = usr;
  root.children!['var'] = varDir;

  const users: LinuxUser[] = [
    {
      username: 'root',
      uid: 0,
      gid: 0,
      info: 'root',
      home: '/root',
      shell: '/bin/bash',
      passwordState: 'x',
      passwordHash: '$6$rounds=5000$rootHash99',
    },
    {
      username: 'daemon',
      uid: 1,
      gid: 1,
      info: 'daemon',
      home: '/usr/sbin',
      shell: '/usr/sbin/nologin',
      passwordState: '*',
      passwordHash: '*',
    },
    {
      username: 'www-data',
      uid: 33,
      gid: 33,
      info: 'www-data',
      home: '/var/www',
      shell: '/usr/sbin/nologin',
      passwordState: '*',
      passwordHash: '*',
    },
    {
      username: 'etudiant',
      uid: 1000,
      gid: 1000,
      info: 'Etudiant Master Linux,,,',
      home: '/home/etudiant',
      shell: '/bin/bash',
      passwordState: 'x',
      passwordHash: '$6$rounds=5000$etudiantHash',
    },
    {
      username: 'karim',
      uid: 1001,
      gid: 1001,
      info: 'Karim Benali',
      home: '/home/karim',
      shell: '/bin/bash',
      passwordState: 'x',
      passwordHash: '$6$rounds=5000$karimHash',
    },
    {
      username: 'toure',
      uid: 1002,
      gid: 1002,
      info: 'Mamadou Toure',
      home: '/home/toure',
      shell: '/bin/bash',
      passwordState: 'x',
      passwordHash: '$6$rounds=5000$toureHash',
    },
  ];

  const groups: LinuxGroup[] = [
    { name: 'root', gid: 0, members: ['root'] },
    { name: 'sudo', gid: 27, members: ['etudiant'] },
    { name: 'adm', gid: 4, members: ['etudiant'] },
    { name: 'etudiant', gid: 1000, members: [] },
    { name: 'karim', gid: 1001, members: [] },
    { name: 'toure', gid: 1002, members: [] },
  ];

  const processes: LinuxProcess[] = [
    { user: 'root', pid: 1, ppid: 0, cpu: '0.1', mem: '0.4', vsz: 168940, rss: 11820, tty: '?', stat: 'Ss', start: '08:00', time: '0:02', command: '/sbin/init splash' },
    { user: 'root', pid: 412, ppid: 1, cpu: '0.0', mem: '0.2', vsz: 45210, rss: 6420, tty: '?', stat: 'Ss', start: '08:00', time: '0:00', command: '/usr/sbin/sshd -D' },
    { user: 'root', pid: 618, ppid: 1, cpu: '0.0', mem: '0.3', vsz: 92400, rss: 8100, tty: '?', stat: 'Ssl', start: '08:01', time: '0:01', command: '/usr/sbin/rsyslogd -n' },
    { user: 'etudiant', pid: 1024, ppid: 412, cpu: '0.2', mem: '0.5', vsz: 24800, rss: 5400, tty: 'pts/0', stat: 'Ss', start: '09:10', time: '0:00', command: '-bash' },
    { user: 'etudiant', pid: 296615, ppid: 1024, cpu: '0.0', mem: '0.1', vsz: 18420, rss: 3120, tty: 'pts/0', stat: 'S', start: '09:30', time: '0:00', command: 'xclock -update 1' },
    { user: 'etudiant', pid: 296680, ppid: 1024, cpu: '0.0', mem: '0.1', vsz: 11200, rss: 1900, tty: 'pts/0', stat: 'S', start: '09:35', time: '0:00', command: 'sleep 3600' },
  ];

  const state: VfsState = {
    root,
    cwd: '/home/etudiant',
    previousCwd: '/home/etudiant',
    currentUser: 'etudiant',
    umask: 0o022,
    nextInode: inode + 10,
    users,
    groups,
    processes,
    env: {
      USER: 'etudiant',
      HOME: '/home/etudiant',
      SHELL: '/bin/bash',
      PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      PWD: '/home/etudiant',
      PS1: '[\\u@linuxlab \\W]\\$ ',
      LANG: 'fr_FR.UTF-8',
    },
    history: [],
    aliases: {
      ll: 'ls -la',
    },
    userPasswords: {
      root: 'root',
      etudiant: 'etudiant',
      karim: 'karim',
      toure: 'toure',
    },
    sessionStack: [],
    sudoAuthenticated: false,
    pendingAuth: null,
    recentModifiedFiles: [],
    crontabs: {},
  };

  syncSystemFiles(state);
  return state;
}

export function resolvePath(state: VfsState, rawPath: string): string {
  const home = state.env.HOME || (state.currentUser === 'root' ? '/root' : `/home/${state.currentUser}`);
  let path = rawPath.trim();
  if (!path || path === '~') return home;
  if (path.startsWith('~/')) path = home + path.slice(1);
  if (path === '-') return state.previousCwd || state.cwd;

  const parts = (path.startsWith('/') ? path : `${state.cwd}/${path}`).split('/');
  const stack: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') {
      stack.pop();
    } else {
      stack.push(p);
    }
  }
  return '/' + stack.join('/');
}

export function getNodeAtPath(state: VfsState, rawPath: string, followSymlink = true): VfsNode | null {
  const abs = resolvePath(state, rawPath);
  if (abs === '/') return state.root;
  const parts = abs.split('/').filter(Boolean);
  let cur: VfsNode = state.root;
  for (let i = 0; i < parts.length; i++) {
    if (cur.type === 'symlink' && cur.target && followSymlink) {
      const targetNode = getNodeAtPath(state, cur.target, true);
      if (!targetNode) return null;
      cur = targetNode;
    }
    if (cur.type !== 'dir' || !cur.children) return null;
    const nextNode = cur.children[parts[i]];
    if (!nextNode) return null;
    cur = nextNode;
  }
  if (cur.type === 'symlink' && cur.target && followSymlink) {
    return getNodeAtPath(state, cur.target, true);
  }
  return cur;
}

function getParentAndName(state: VfsState, rawPath: string): { parent: VfsNode | null; name: string; parentPath: string } {
  const abs = resolvePath(state, rawPath);
  if (abs === '/') return { parent: null, name: '/', parentPath: '/' };
  const idx = abs.lastIndexOf('/');
  const parentPath = idx === 0 ? '/' : abs.slice(0, idx);
  const name = abs.slice(idx + 1);
  return { parent: getNodeAtPath(state, parentPath), name, parentPath };
}

export function formatMode(node: VfsNode): string {
  const prefix =
    node.type === 'dir'
      ? 'd'
      : node.type === 'symlink'
        ? 'l'
        : node.type === 'block'
          ? 'b'
          : node.type === 'char'
            ? 'c'
            : '-';

  const m = node.mode;
  const r = (bit: number) => (m & bit ? 'r' : '-');
  const w = (bit: number) => (m & bit ? 'w' : '-');

  const uExec = m & 0o4000 ? (m & 0o100 ? 's' : 'S') : m & 0o100 ? 'x' : '-';
  const gExec = m & 0o2000 ? (m & 0o010 ? 's' : 'S') : m & 0o010 ? 'x' : '-';
  const oExec = m & 0o1000 ? (m & 0o001 ? 't' : 'T') : m & 0o001 ? 'x' : '-';

  return `${prefix}${r(0o400)}${w(0o200)}${uExec}${r(0o040)}${w(0o020)}${gExec}${r(0o004)}${w(0o002)}${oExec}`;
}

export function formatOctal(mode: number): string {
  const special = (mode >> 9) & 0o7;
  const rwx = mode & 0o777;
  return special > 0 ? `${special}${rwx.toString(8).padStart(3, '0')}` : rwx.toString(8).padStart(3, '0');
}

function expandEnvVars(str: string, state: VfsState, inSingleQuotes: boolean): string {
  if (inSingleQuotes) return str;
  return str.replace(/\$([A-Za-z_][A-Za-z0-9_]*)|\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, v1, v2) => {
    const key = v1 || v2;
    if (key === 'PWD') return state.cwd;
    if (key === 'USER') return state.currentUser;
    if (key === 'HOME') return state.env.HOME || `/home/${state.currentUser}`;
    return state.env[key] ?? '';
  });
}

function tokenizeArgs(segment: string, state: VfsState): string[] {
  const tokens: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let hasToken = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < segment.length) {
        cur += segment[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
      hasToken = true;
    } else {
      if (ch === '"' || ch === "'") {
        quote = ch;
        hasToken = true;
      } else if (/\s/.test(ch)) {
        if (hasToken) {
          tokens.push(expandEnvVars(cur, state, false));
          cur = '';
          hasToken = false;
        }
      } else if (ch === '\\' && i + 1 < segment.length) {
        cur += segment[++i];
        hasToken = true;
      } else {
        cur += ch;
        hasToken = true;
      }
    }
  }
  if (hasToken) {
    tokens.push(expandEnvVars(cur, state, false));
  }

  // Brace expansion simple support e.g. {rep1,rep2,rep3} or fich{1,2}
  const expandedBraces: string[] = [];
  for (const tok of tokens) {
    const match = tok.match(/^(.*)\{([^{},]+(?:,[^{},]+)+)\}(.*)$/);
    if (match) {
      const [, pre, inner, post] = match;
      for (const item of inner.split(',')) {
        expandedBraces.push(`${pre}${item}${post}`);
      }
    } else {
      expandedBraces.push(tok);
    }
  }
  return expandedBraces;
}

function globToRegex(pattern: string): RegExp {
  let re = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') {
      re += '.*';
    } else if (c === '?') {
      re += '.';
    } else if (c === '[') {
      let j = i + 1;
      let inner = '';
      if (j < pattern.length && (pattern[j] === '!' || pattern[j] === '^')) {
        inner += '^';
        j++;
      }
      while (j < pattern.length && pattern[j] !== ']') {
        inner += pattern[j];
        j++;
      }
      if (j < pattern.length) {
        re += `[${inner}]`;
        i = j;
      } else {
        re += '\\[';
      }
    } else if ('.+^${}()|\\'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  re += '$';
  return new RegExp(re);
}

function expandGlobs(tokens: string[], state: VfsState): string[] {
  const result: string[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    // Do not glob-expand grep patterns or find -name arguments
    const prev = idx > 0 ? tokens[idx - 1] : '';
    const isCommandArgForPattern =
      prev === '-name' ||
      prev === '-iname' ||
      (tokens[0] === 'grep' && !tok.startsWith('-') && idx === 1) ||
      tok.startsWith("'") ||
      tok.startsWith('"');

    if (!isCommandArgForPattern && /[*?[\]]/.test(tok)) {
      const slashIdx = tok.lastIndexOf('/');
      const dirPart = slashIdx >= 0 ? tok.slice(0, slashIdx) || '/' : '.';
      const patPart = slashIdx >= 0 ? tok.slice(slashIdx + 1) : tok;
      const dirNode = getNodeAtPath(state, dirPart);
      if (dirNode && dirNode.type === 'dir' && dirNode.children) {
        const re = globToRegex(patPart);
        const matches = Object.keys(dirNode.children)
          .filter((name) => {
            if (name.startsWith('.') && !patPart.startsWith('.')) return false;
            return re.test(name);
          })
          .sort()
          .map((name) => (slashIdx >= 0 ? `${dirPart === '/' ? '' : dirPart}/${name}` : name));
        if (matches.length > 0) {
          result.push(...matches);
          continue;
        }
      }
    }
    result.push(tok);
  }
  return result;
}

function splitTopLevel(input: string, delimiter: ';' | '&&' | '|'): string[] {
  const parts: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        cur += ch + input[++i];
      } else {
        if (ch === quote) quote = null;
        cur += ch;
      }
    } else {
      if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (delimiter === ';' && ch === ';') {
        // Ignore \; inside find -exec
        if (cur.endsWith('\\')) {
          cur += ch;
        } else {
          parts.push(cur);
          cur = '';
        }
      } else if (delimiter === '&&' && ch === '&' && input[i + 1] === '&') {
        parts.push(cur);
        cur = '';
        i++;
      } else if (delimiter === '|' && ch === '|') {
        parts.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  if (cur.trim() || parts.length > 0) parts.push(cur);
  return parts;
}

function parseSymbolicChmod(expr: string, currentMode: number): number | null {
  let mode = currentMode;
  const clauses = expr.split(',');
  for (const clause of clauses) {
    const m = clause.match(/^([ugoa]*)([+\-=])([rwxXstugo]*)$/);
    if (!m) return null;
    const whoStr = m[1] || 'a';
    const op = m[2];
    const permsStr = m[3];

    let whoBits = 0;
    if (whoStr.includes('a') || whoStr === '') whoBits = 0o777;
    else {
      if (whoStr.includes('u')) whoBits |= 0o700;
      if (whoStr.includes('g')) whoBits |= 0o070;
      if (whoStr.includes('o')) whoBits |= 0o007;
    }

    let rwxMask = 0;
    // Reference copy like g=u
    if (permsStr === 'u') {
      const uVal = (mode >> 6) & 0o7;
      rwxMask = uVal;
    } else if (permsStr === 'g') {
      rwxMask = (mode >> 3) & 0o7;
    } else if (permsStr === 'o') {
      rwxMask = mode & 0o7;
    } else {
      if (permsStr.includes('r')) rwxMask |= 0o4;
      if (permsStr.includes('w')) rwxMask |= 0o2;
      if (permsStr.includes('x')) rwxMask |= 0o1;
    }

    let applyBits = 0;
    if (whoBits & 0o700) applyBits |= rwxMask << 6;
    if (whoBits & 0o070) applyBits |= rwxMask << 3;
    if (whoBits & 0o007) applyBits |= rwxMask;

    // Special bits
    let specialBits = 0;
    if (permsStr.includes('s')) {
      if (whoStr.includes('u') || whoStr.includes('a')) specialBits |= 0o4000;
      if (whoStr.includes('g') || whoStr.includes('a')) specialBits |= 0o2000;
    }
    if (permsStr.includes('t')) {
      specialBits |= 0o1000;
    }

    if (op === '+') {
      mode |= applyBits | specialBits;
    } else if (op === '-') {
      mode &= ~(applyBits | specialBits);
    } else if (op === '=') {
      mode = (mode & ~whoBits) | applyBits | specialBits;
    }
  }
  return mode;
}

const MAN_PAGES: Record<string, string> = {
  ls: `LS(1)                    Commandes utilisateur                    LS(1)

NOM
       ls - Afficher le contenu d'un répertoire

SYNOPSIS
       ls [OPTION]... [FICHIER]...

DESCRIPTION
       Liste les informations sur les FICHIERS (du répertoire courant par défaut).

       -a, --all       Ne pas ignorer les entrées commençant par . (fichiers cachés)
       -l              Utiliser un format de liste longue (droits, liens, propriétaire, groupe, taille, date)
       -i, --inode     Afficher le numéro d'inode de chaque fichier
       -R, --recursive Lister récursivement les sous-répertoires
       -d, --directory Lister les répertoires eux-mêmes et non leur contenu
       -h              Tailles lisibles par un humain (Ko, Mo, Go)`,
  useradd: `USERADD(8)               Administration système               USERADD(8)

NOM
       useradd - Créer un nouvel utilisateur ou modifier les valeurs par défaut

SYNOPSIS
       useradd [options] LOGIN

OPTIONS PRINCIPALES
       -m, --create-home
              Crée le répertoire personnel de l'utilisateur (/home/LOGIN).
       -d, --home-dir REP_PERSO
              Spécifie le chemin du répertoire personnel.
       -g, --gid GROUPE
              Nom ou numéro du groupe principal (initial) de l'utilisateur.
       -G, --groups GROUPE1[,GROUPE2,...]
              Liste de groupes secondaires dont l'utilisateur sera membre.
       -s, --shell SHELL
              Interpréteur de commandes par défaut (ex: /bin/bash).
       -e, --expiredate DATE
              Date d'expiration du compte au format AAAA-MM-JJ.
       -p, --password MOT_DE_PASSE
              ATTENTION (Question d'examen !) : L'option -p attend un mot de passe
              DÉJÀ CHIFFRÉ (tel que retourné par crypt(3) / openssl passwd), et NON
              en clair ! Si on passe un mot de passe en clair, il sera stocké tel quel
              dans /etc/shadow et l'utilisateur ne pourra pas se connecter. Utiliser plutôt
              la commande interactive 'passwd LOGIN'.`,
  find: `FIND(1)                  Commandes utilisateur                  FIND(1)

NOM
       find - Rechercher des fichiers dans une hiérarchie de répertoires

SYNOPSIS
       find [chemin...] [expression]

CRITÈRES COURANTS
       -name "motif"    Nom correspondant au motif shell (sensible à la casse)
       -iname "motif"   Insensible à la casse
       -type [f|d|l|b|c] f=fichier, d=répertoire, l=lien symb., b=bloc, c=caractère
       -user NOM        Appartenant à l'utilisateur NOM
       -size [+|-]N[c|k|M] Taille (+1000 = >1000 blocs de 512o ou +1000k)
       -perm MODE       Droits exacts ou minimaux
       -delete          Supprime les fichiers trouvés
       -exec CMD {} \\;  Exécute CMD sur chaque résultat ({} = fichier trouvé)`,
  grep: `GREP(1)                  Commandes utilisateur                  GREP(1)

NOM
       grep - Afficher les lignes correspondant à un motif

OPTIONS PRINCIPALES
       -i   Insensible à la casse
       -v   Inverse la sélection (lignes NE contenant PAS le motif)
       -c   Compte uniquement le nombre de lignes correspondantes
       -n   Affiche le numéro de ligne
       -w   Mot entier uniquement
       -x   Ligne entière uniquement
       -l   Affiche uniquement les noms des fichiers correspondants
       -E   Expressions régulières étendues (^ $ . * + ? [] [^] {n})`,
  chmod: `CHMOD(1)                 Commandes utilisateur                 CHMOD(1)

NOM
       chmod - Modifier les droits d'accès d'un fichier ou répertoire

MODES SYMBOLIQUES : [u|g|o|a][+|-|=][r|w|x|s|t]
       u=propriétaire, g=groupe, o=autres, a=tous
       Exemple : chmod g=u fic  (donne au groupe les mêmes droits que u)

MODES OCTAUX : r=4, w=2, x=1 | SUID=4000, SGID=2000, Sticky Bit=1000
       Exemple : chmod 755 script.sh  |  chmod 1777 /tmp`,
  fork: `FORK(2)                  Appels système Linux                  FORK(2)

NOM
       fork - Créer un processus fils

SYNOPSIS
       #include <unistd.h>
       pid_t fork(void);

DESCRIPTION
       fork() crée un nouveau processus (fils) en dupliquant le processus appelant (père).
       Retourne 0 dans le processus fils, le PID du fils dans le père, ou -1 en cas d'erreur.`,
  ext2: `EXT2(5)                  Formats de fichiers                   EXT2(5)

NOM
       ext2 - Deuxième système de fichiers étendu Linux

STRUCTURE SUR DISQUE
       [ Boot Bloc ] [ Super Bloc ] [ Liste d'Inodes ] [ Blocs de Données ]
       Chaque inode contient 13 pointeurs : 10 directs, 1 simple indirect,
       1 double indirect, 1 triple indirect.`,
  man: `MAN(7)                   Divers                                MAN(7)

SECTIONS DU MANUEL LINUX
       1   Programmes exécutables ou commandes shell
       2   Appels système (fonctions fournies par le noyau)
       3   Appels de bibliothèque (fonctions des bibliothèques C)
       4   Fichiers spéciaux (généralement dans /dev)
       5   Formats de fichiers et conventions (ex: /etc/passwd)
       6   Jeux
       7   Divers (paquets de macros et conventions)
       8   Commandes d'administration système (root)`,
  tar: `TAR(1)                   Commandes utilisateur                   TAR(1)

NOM
       tar - Utilitaire d'archivage

FONCTIONS : -c (créer), -x (extraire), -t (lister), -r (ajouter), -u (mettre à jour)
OPTIONS   : -f FICHIER (nom archive), -v (verbeux), -z (gzip), -j (bzip2), -C REP`,
  pwd: `PWD(1)                   Commandes utilisateur                   PWD(1)

NOM
       pwd - Afficher le nom du répertoire courant de travail (Print Working Directory)

SYNOPSIS
       pwd [OPTION]...`,
  ncal: `NCAL(1)                  Commandes utilisateur                  NCAL(1)

NOM
       ncal, cal - Afficher un calendrier dans le terminal

SYNOPSIS
       ncal [-3jhJjwy] [-m mois] [-d AAAA-MM] [mois] [année]

OPTIONS PRINCIPALES
       -3      Affiche le mois précédent, courant et suivant
       -j      Affiche les jours juliens (numérotés de 1 à 365/366)
       -w      Affiche les numéros de semaines sous chaque colonne
       -S      Démarre la semaine le dimanche (Sunday)
       -M      Démarre la semaine le lundi (Monday)
       -m M    Affiche le mois M (ex: ncal -m 10)`,
  systemctl: `SYSTEMCTL(1)             Administration systemd             SYSTEMCTL(1)

NOM
       systemctl - Contrôler le gestionnaire de système et de services systemd`,
  su: `SU(1)                    Commandes utilisateur                    SU(1)

NOM
       su - Changer d'identifiant utilisateur ou devenir super-utilisateur (root)

SYNOPSIS
       su [OPTIONS] [UTILISATEUR]

DESCRIPTION
       su permet d'ouvrir un shell sous un autre utilisateur (root par défaut).
       Un mot de passe est demandé si l'appelant n'est pas déjà root.

       -, -l, --login
              Démarre un véritable shell de connexion (charge HOME=/root et place dans /root).
       -c COMMANDE
              Exécute une seule commande sous l'identité cible.`,
  sudo: `SUDO(8)                  Administration système                  SUDO(8)

NOM
       sudo - Exécuter une commande en tant que super-utilisateur (ou autre utilisateur)

SYNOPSIS
       sudo [-i | -s | -k | -l] [COMMANDE]

DESCRIPTION
       Réservé aux membres du groupe sudo (ou configurés dans /etc/sudoers).
       Demande le mot de passe de l'utilisateur courant (et non celui de root).

       -i     Ouvre un shell interactif de connexion en tant que root
       -s     Ouvre un shell root dans le répertoire courant
       -k     Invalide le jeton d'authentification sudo en cache`,
};

function canAccessNode(
  state: VfsState,
  node: VfsNode,
  perm: 'r' | 'w' | 'x'
): boolean {
  if (state.currentUser === 'root') return true;
  const bitOffset = perm === 'r' ? 4 : perm === 'w' ? 2 : 1;

  if (node.owner === state.currentUser) {
    return ((node.mode >> 6) & bitOffset) !== 0;
  }

  const grp = state.groups.find((g) => g.name === node.group);
  const userObj = state.users.find((u) => u.username === state.currentUser);
  const inGroup =
    node.group === state.currentUser ||
    Boolean(grp && (grp.members.includes(state.currentUser) || (userObj && userObj.gid === grp.gid)));

  if (inGroup) {
    return ((node.mode >> 3) & bitOffset) !== 0;
  }

  return (node.mode & bitOffset) !== 0;
}

function switchUserSession(
  state: VfsState,
  targetUser: LinuxUser,
  loginShell: boolean,
  pushCurrent = true
): void {
  if (pushCurrent) {
    state.sessionStack.push({
      username: state.currentUser,
      cwd: state.cwd,
      home: state.env.HOME || `/home/${state.currentUser}`,
    });
  }
  state.currentUser = targetUser.username;
  state.env.USER = targetUser.username;
  state.env.HOME = targetUser.home;
  state.env.PS1 =
    targetUser.uid === 0
      ? '[\\u@linuxlab \\W]# '
      : '[\\u@linuxlab \\W]\\$ ';
  if (loginShell && getNodeAtPath(state, targetUser.home)) {
    state.cwd = targetUser.home;
    state.env.PWD = targetUser.home;
  }
}

function renderTree(node: VfsNode, prefix = '', isRoot = true): string[] {
  const lines: string[] = [];
  if (isRoot) {
    lines.push(node.name === '/' ? '/' : node.name);
  }
  if (node.type === 'dir' && node.children) {
    const entries = Object.values(node.children).sort((a, b) => a.name.localeCompare(b.name));
    entries.forEach((child, idx) => {
      const isLast = idx === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const label = child.type === 'symlink' ? `${child.name} -> ${child.target}` : child.name;
      lines.push(`${prefix}${connector}${label}`);
      if (child.type === 'dir') {
        lines.push(...renderTree(child, prefix + (isLast ? '    ' : '│   '), false));
      }
    });
  }
  return lines;
}

function collectFindResults(
  state: VfsState,
  startPath: string,
  node: VfsNode,
  currentRelPath: string,
  out: Array<{ path: string; node: VfsNode }>
) {
  out.push({ path: currentRelPath, node });
  if (node.type === 'dir' && node.children) {
    for (const key of Object.keys(node.children).sort()) {
      const child = node.children[key];
      const nextRel =
        currentRelPath === '/'
          ? `/${key}`
          : currentRelPath === '.'
            ? `./${key}`
            : `${currentRelPath}/${key}`;
      collectFindResults(state, startPath, child, nextRel, out);
    }
  }
}

function rootRequiredMsg(currentUser: string, cmd: string, actionDesc?: string): string {
  const detail = actionDesc ? ` (${actionDesc})` : '';
  return `${cmd}: Permission non accordée — vous êtes un simple utilisateur (« ${currentUser} »), vous ne pouvez pas effectuer cette modification${detail}. Passez super-utilisateur avec « su - » (mdp : root) ou utilisez « sudo ${cmd} ... ».`;
}

function permDeniedHint(state: VfsState, targetNode: VfsNode): string {
  if (state.currentUser !== 'root' && targetNode.owner !== state.currentUser) {
    return `Permission non accordée — vous êtes un simple utilisateur (« ${state.currentUser} »), vous ne pouvez pas faire cette modification sur un élément appartenant à « ${targetNode.owner} ». Passez super-utilisateur avec « su - » ou « sudo ».`;
  }
  return 'Permission non accordée';
}

function substituteScriptVars(
  line: string,
  scriptPath: string,
  scriptArgs: string[]
): string {
  let out = line
    .replace(/\$0\b/g, scriptPath)
    .replace(/\$#/g, String(scriptArgs.length))
    .replace(/\$@|\$\*/g, scriptArgs.join(' '));
  for (let i = 1; i <= 9; i++) {
    const val = scriptArgs[i - 1] ?? '';
    out = out.replace(new RegExp(`\\$${i}\\b`, 'g'), val);
  }
  return out;
}

function evaluateBashCondition(rawCond: string, state: VfsState): boolean {
  const expanded = expandEnvVars(rawCond.trim(), state, false);
  const bracketMatch = expanded.match(/^(?:\[\[?|test)\s+([\s\S]*?)\s*(?:\]\]?)?$/);
  if (bracketMatch) {
    const inner = bracketMatch[1].replace(/\]\]?$/, '').trim();
    const parts = inner.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((t) =>
      (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))
        ? t.slice(1, -1)
        : t
    ) || [];
    if (parts.length === 2) {
      const [op, val] = parts;
      if (op === '-f') return getNodeAtPath(state, val)?.type === 'file';
      if (op === '-d') return getNodeAtPath(state, val)?.type === 'dir';
      if (op === '-e') return Boolean(getNodeAtPath(state, val));
      if (op === '-x') {
        const n = getNodeAtPath(state, val);
        return Boolean(n && (n.mode & 0o111) !== 0);
      }
      if (op === '-n') return val.length > 0;
      if (op === '-z') return val.length === 0;
    }
    if (parts.length === 3) {
      const [left, op, right] = parts;
      if (op === '=' || op === '==') return left === right;
      if (op === '!=') return left !== right;
      const nL = Number(left);
      const nR = Number(right);
      if (!Number.isNaN(nL) && !Number.isNaN(nR)) {
        if (op === '-eq') return nL === nR;
        if (op === '-ne') return nL !== nR;
        if (op === '-gt') return nL > nR;
        if (op === '-ge') return nL >= nR;
        if (op === '-lt') return nL < nR;
        if (op === '-le') return nL <= nR;
      }
    }
    if (parts.length === 1) return parts[0].length > 0;
    return false;
  }
  const cmdRes = executeCommandLine(expanded, state);
  return !cmdRes.error;
}

function executeBashBlock(
  lines: string[],
  startIdx: number,
  scriptPath: string,
  scriptArgs: string[],
  state: VfsState,
  stopTokens: string[]
): { nextIdx: number; stdout: string[]; stderr: string[]; nextState: VfsState } {
  let cur = state;
  const stdout: string[] = [];
  const stderr: string[] = [];
  let i = startIdx;

  while (i < lines.length) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.startsWith('#')) {
      i++;
      continue;
    }

    if (stopTokens.includes(rawLine)) {
      return { nextIdx: i, stdout, stderr, nextState: cur };
    }

    // Inline loop: for x in a b c; do echo $x; done
    const inlineForMatch = rawLine.match(/^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.*?);\s*do\s+(.*?);\s*done$/);
    if (inlineForMatch) {
      const [, varName, rawItems, bodyStmt] = inlineForMatch;
      const itemsText = substituteScriptVars(expandEnvVars(rawItems, cur, false), scriptPath, scriptArgs);
      const items = itemsText.trim().split(/\s+/).filter(Boolean);
      for (const item of items) {
        const loopState = cloneVfs(cur);
        loopState.env[varName] = item;
        const resolvedBody = substituteScriptVars(bodyStmt, scriptPath, scriptArgs);
        const res = executeCommandLine(resolvedBody, loopState);
        cur = res.nextState;
        if (res.output) stdout.push(res.output);
        if (res.error) stderr.push(res.error);
      }
      i++;
      continue;
    }

    // Multi-line for loop
    const forMatch = rawLine.match(/^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.*?)(?:;\s*do)?$/);
    if (forMatch) {
      const [, varName, rawItems] = forMatch;
      const hasInlineDo = /;\s*do$/.test(rawLine);
      let bodyStart = i + 1;
      if (!hasInlineDo && bodyStart < lines.length && lines[bodyStart].trim() === 'do') {
        bodyStart++;
      }
      // Find matching done
      let depth = 1;
      let doneIdx = bodyStart;
      while (doneIdx < lines.length && depth > 0) {
        const l = lines[doneIdx].trim();
        if (/^for\s+/.test(l) && !/;\s*done$/.test(l)) depth++;
        else if (l === 'done') depth--;
        if (depth > 0) doneIdx++;
      }
      const itemsText = substituteScriptVars(expandEnvVars(rawItems, cur, false), scriptPath, scriptArgs);
      const items = itemsText.trim().split(/\s+/).filter(Boolean);
      const bodyLines = lines.slice(bodyStart, doneIdx);
      for (const item of items) {
        const loopState = cloneVfs(cur);
        loopState.env[varName] = item;
        const blockRes = executeBashBlock(bodyLines, 0, scriptPath, scriptArgs, loopState, []);
        cur = blockRes.nextState;
        stdout.push(...blockRes.stdout);
        stderr.push(...blockRes.stderr);
      }
      i = doneIdx + 1;
      continue;
    }

    // Multi-line if / then / else / fi
    const ifMatch = rawLine.match(/^if\s+(.*?)(?:;\s*then)?$/);
    if (ifMatch) {
      const condExpr = substituteScriptVars(ifMatch[1].replace(/;\s*then$/, ''), scriptPath, scriptArgs);
      const hasInlineThen = /;\s*then$/.test(rawLine);
      let branchStart = i + 1;
      if (!hasInlineThen && branchStart < lines.length && lines[branchStart].trim() === 'then') {
        branchStart++;
      }
      const thenRes = executeBashBlock(lines, branchStart, scriptPath, scriptArgs, cloneVfs(cur), ['else', 'fi']);
      let elseRes: { nextIdx: number; stdout: string[]; stderr: string[]; nextState: VfsState } | null = null;
      let endIdx = thenRes.nextIdx;
      if (lines[endIdx]?.trim() === 'else') {
        elseRes = executeBashBlock(lines, endIdx + 1, scriptPath, scriptArgs, cloneVfs(cur), ['fi']);
        endIdx = elseRes.nextIdx;
      }
      if (evaluateBashCondition(condExpr, cur)) {
        cur = thenRes.nextState;
        stdout.push(...thenRes.stdout);
        stderr.push(...thenRes.stderr);
      } else if (elseRes) {
        cur = elseRes.nextState;
        stdout.push(...elseRes.stdout);
        stderr.push(...elseRes.stderr);
      }
      i = endIdx + 1;
      continue;
    }

    const prepared = substituteScriptVars(rawLine, scriptPath, scriptArgs);
    const res = executeCommandLine(prepared, cur);
    cur = res.nextState;
    if (res.output) stdout.push(res.output);
    if (res.error) stderr.push(res.error);
    i++;
  }

  return { nextIdx: i, stdout, stderr, nextState: cur };
}

function executeBashScript(
  scriptPath: string,
  scriptArgs: string[],
  state: VfsState,
  requireExecutable: boolean
): { stdout: string; stderr: string; nextState: VfsState } {
  const next = cloneVfs(state);
  const abs = resolvePath(next, scriptPath);
  const node = getNodeAtPath(next, abs);
  if (!node) {
    return {
      stdout: '',
      stderr: requireExecutable
        ? `bash: ${scriptPath}: Aucun fichier ou dossier de ce type`
        : `bash: ${scriptPath}: Aucun fichier ou dossier de ce type`,
      nextState: next,
    };
  }
  if (node.type === 'dir') {
    return {
      stdout: '',
      stderr: `bash: ${scriptPath}: est un dossier`,
      nextState: next,
    };
  }
  if (!canAccessNode(next, node, 'r')) {
    return {
      stdout: '',
      stderr: `bash: ${scriptPath}: ${permDeniedHint(next, node)}`,
      nextState: next,
    };
  }
  if (requireExecutable && next.currentUser !== 'root' && (node.mode & 0o111) === 0) {
    return {
      stdout: '',
      stderr: `bash: ${scriptPath}: Permission non accordée (ajoutez le droit d'exécution avec chmod +x ${scriptPath})`,
      nextState: next,
    };
  }

  const lines = (node.content || '').split('\n');
  const scriptState = cloneVfs(next);
  const blockRes = executeBashBlock(lines, 0, scriptPath, scriptArgs, scriptState, []);
  return {
    stdout: blockRes.stdout.filter(Boolean).join('\n'),
    stderr: blockRes.stderr.filter(Boolean).join('\n'),
    nextState: blockRes.nextState,
  };
}

function executeSingleCommand(
  rawSegment: string,
  state: VfsState,
  stdin?: string
): CommandResult {
  const next = cloneVfs(state);
  let trimmed = rawSegment.trim();
  if (!trimmed) return { output: '', nextState: next };

  // Check redirection >, >>, 2>&1, 2>/dev/null, 2> file, 2>> file
  let redirectAppend = false;
  let redirectTarget: string | null = null;
  let suppressStderr = false;
  let mergeStderrToStdout = false;
  let stderrTarget: string | null = null;
  let stderrAppend = false;

  if (/\s*2>&1(?=\s|$)/.test(trimmed)) {
    mergeStderrToStdout = true;
    trimmed = trimmed.replace(/\s*2>&1(?=\s|$)/g, '').trim();
  }

  if (/\s*2>\s*\/dev\/null/.test(trimmed)) {
    suppressStderr = true;
    trimmed = trimmed.replace(/\s*2>\s*\/dev\/null/g, '').trim();
  }

  const stderrRedirMatch = trimmed.match(/^(.*?)\s*2(>>|>)\s*([^\s]+)(.*)$/);
  if (stderrRedirMatch) {
    trimmed = `${stderrRedirMatch[1]} ${stderrRedirMatch[4]}`.trim();
    stderrAppend = stderrRedirMatch[2] === '>>';
    stderrTarget = stderrRedirMatch[3].trim();
  }

  const redirMatch = trimmed.match(/^(.*?)\s*(>>|>)\s*([^\s]+)\s*$/);
  if (redirMatch) {
    trimmed = redirMatch[1].trim();
    redirectAppend = redirMatch[2] === '>>';
    redirectTarget = redirMatch[3].trim();
  }

  let tokens = tokenizeArgs(trimmed, next);
  if (tokens.length === 0) return { output: '', nextState: next };

  // Handle inline variable assignment e.g. NOM="LinuxLab" or X=10
  if (tokens.length === 1 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) {
    const eqIdx = tokens[0].indexOf('=');
    const key = tokens[0].slice(0, eqIdx);
    const val = tokens[0].slice(eqIdx + 1);
    next.env[key] = val;
    return { output: '', nextState: next };
  }

  // Strip leading VAR=val before another command e.g. LANG=C ls
  while (tokens.length > 1 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) {
    const eqIdx = tokens[0].indexOf('=');
    const key = tokens[0].slice(0, eqIdx);
    const val = tokens[0].slice(eqIdx + 1);
    next.env[key] = val;
    tokens = tokens.slice(1);
  }

  // Expand simple alias on cmd
  if (next.aliases[tokens[0]]) {
    const aliasTokens = next.aliases[tokens[0]].split(' ');
    tokens = [...aliasTokens, ...tokens.slice(1)];
  }

  tokens = expandGlobs(tokens, next);
  const cmd = tokens[0];
  const args = tokens.slice(1);

  let stdout = '';
  let stderr = '';
  let clear = false;
  let exit = false;

  const isRoot = next.currentUser === 'root';

  switch (cmd) {
    case 'clear':
      clear = true;
      break;

    case 'exit':
      if (next.sessionStack.length > 0) {
        const prevUser = next.currentUser;
        const frame = next.sessionStack.pop()!;
        next.currentUser = frame.username;
        next.env.USER = frame.username;
        next.env.HOME = frame.home;
        next.env.PS1 =
          frame.username === 'root'
            ? '[\\u@linuxlab \\W]# '
            : '[\\u@linuxlab \\W]\\$ ';
        next.cwd = frame.cwd;
        next.env.PWD = frame.cwd;
        stdout = `Déconnexion de ${prevUser} -> retour à ${frame.username}.`;
      } else if (next.currentUser === 'root') {
        next.currentUser = 'etudiant';
        next.env.USER = 'etudiant';
        next.env.HOME = '/home/etudiant';
        next.env.PS1 = '[\\u@linuxlab \\W]\\$ ';
        next.cwd = '/home/etudiant';
        next.env.PWD = '/home/etudiant';
        stdout = 'Déconnexion de root -> retour à etudiant.';
      } else {
        exit = true;
        stdout = 'Session terminal fermée. Cliquez sur Réinitialiser pour redémarrer.';
      }
      break;

    case 'pwd':
      stdout = next.cwd;
      break;

    case 'whoami':
      stdout = next.currentUser;
      break;

    case 'who':
      stdout = `${next.currentUser.padEnd(10)} pts/0        2026-11-28 09:10 (192.168.1.42)\nkarim      tty1         2026-11-28 08:45`;
      break;

    case 'id': {
      const targetName = args[0] || next.currentUser;
      const u = next.users.find((x) => x.username === targetName);
      if (!u) {
        stderr = `id: « ${targetName} » : utilisateur inexistant`;
      } else {
        const primaryG = next.groups.find((g) => g.gid === u.gid);
        const secGroups = next.groups.filter((g) => g.gid !== u.gid && g.members.includes(u.username));
        const allG = primaryG ? [primaryG, ...secGroups] : secGroups;
        const gStr = allG.map((g) => `${g.gid}(${g.name})`).join(',');
        stdout = `uid=${u.uid}(${u.username}) gid=${u.gid}(${primaryG?.name ?? u.username}) groupes=${gStr}`;
      }
      break;
    }

    case 'groups': {
      const targetName = args[0] || next.currentUser;
      const u = next.users.find((x) => x.username === targetName);
      if (!u) {
        stderr = `groups: « ${targetName} » : utilisateur inexistant`;
      } else {
        const primaryG = next.groups.find((g) => g.gid === u.gid);
        const secGroups = next.groups.filter((g) => g.gid !== u.gid && g.members.includes(u.username));
        const names = [primaryG?.name, ...secGroups.map((g) => g.name)].filter(Boolean);
        stdout = `${u.username} : ${names.join(' ')}`;
      }
      break;
    }

    case 'lslogins': {
      const lines = ['UID  USER       PROC  PWD-LOCK  HDIR'];
      for (const u of next.users) {
        const locked = u.passwordState === '!' || u.passwordState === '*' || u.passwordState === '!!' ? '1' : '0';
        lines.push(`${String(u.uid).padEnd(4)} ${u.username.padEnd(10)} 0     ${locked.padEnd(9)} ${u.home}`);
      }
      stdout = lines.join('\n');
      break;
    }

    case 'su': {
      let loginShell = false;
      const nonFlags: string[] = [];
      for (const a of args) {
        if (a === '-' || a === '-l' || a === '--login') {
          loginShell = true;
        } else if (!a.startsWith('-')) {
          nonFlags.push(a);
        }
      }
      const target = nonFlags[0] || 'root';
      const u = next.users.find((x) => x.username === target);
      if (!u) {
        stderr = `su: utilisateur ${target} inexistant`;
        break;
      }
      if (!isRoot && (u.shell === '/usr/sbin/nologin' || u.passwordState === '*')) {
        stderr = `su: Ce compte (${u.username}) n'est actuellement pas disponible.`;
        break;
      }
      if (isRoot || u.passwordState === '') {
        switchUserSession(next, u, loginShell);
        stdout = `Session basculée vers ${u.username} (${u.uid === 0 ? '# privilèges super-utilisateur root' : '$ utilisateur standard'}).`;
      } else if (u.passwordState === '!' || u.passwordState === '!!') {
        stderr = `su: Échec d'authentification (compte ${u.username} verrouillé ou sans mot de passe ; définissez-en un avec 'sudo passwd ${u.username}').`;
      } else {
        next.pendingAuth = {
          kind: 'su',
          targetUser: u.username,
          loginShell,
          prompt: 'Mot de passe : ',
        };
      }
      break;
    }

    case 'sudo': {
      if (args.length === 0) {
        stderr = 'usage: sudo [-i | -s | -k | -l] commande ...';
        break;
      }
      if (args[0] === '-k') {
        next.sudoAuthenticated = false;
        stdout = 'Jeton d’authentification sudo invalidé.';
        break;
      }
      const sudoGroup = next.groups.find((g) => g.name === 'sudo');
      const canSudo = isRoot || Boolean(sudoGroup?.members.includes(next.currentUser));
      if (!canSudo) {
        stderr = `${next.currentUser} n'apparaît pas dans le fichier sudoers. Cet événement sera signalé.`;
        break;
      }
      if (args[0] === '-l') {
        stdout = `L'utilisateur ${next.currentUser} peut utiliser les commandes suivantes sur linuxlab :\n    (ALL : ALL) ALL`;
        break;
      }

      const isLoginShell = args[0] === '-i';
      const isShellFlag = args[0] === '-s';
      const isSuRoot =
        args[0] === 'su' &&
        (args.length === 1 ||
          args[1] === '-' ||
          args[1] === 'root' ||
          (args[1] === '-' && args[2] === 'root'));

      const rootUser = next.users.find((u) => u.username === 'root')!;

      if (isLoginShell || isShellFlag || isSuRoot) {
        const useLogin = isLoginShell || (isSuRoot && args.includes('-'));
        if (isRoot || next.sudoAuthenticated) {
          switchUserSession(next, rootUser, useLogin);
          stdout = `Session super-utilisateur root activée (#). Tapez 'exit' pour revenir à ${next.sessionStack[next.sessionStack.length - 1]?.username || 'etudiant'}.`;
        } else {
          next.pendingAuth = {
            kind: 'sudo',
            targetUser: next.currentUser,
            loginShell: useLogin,
            pendingCommand: '__ROOT_SHELL__',
            prompt: `[sudo] Mot de passe de ${next.currentUser} : `,
          };
        }
        break;
      }

      const subCmd = trimmed.replace(/^sudo\s+/, '').trim();
      if (!subCmd) {
        stderr = 'usage: sudo [-i | -s | -k | -l] commande ...';
        break;
      }

      if (isRoot || next.sudoAuthenticated) {
        const savedUser = next.currentUser;
        const savedEnvUser = next.env.USER;
        const savedHome = next.env.HOME;
        const savedPs1 = next.env.PS1;
        next.currentUser = 'root';
        next.env.USER = 'root';
        const subRes = executeSingleCommand(subCmd, next, stdin);
        Object.assign(next, subRes.nextState);
        if (subCmd.startsWith('su ') || subCmd === 'su') {
          // keep switched user if sudo su <user>
        } else {
          next.currentUser = savedUser;
          next.env.USER = savedEnvUser;
          next.env.HOME = savedHome;
          next.env.PS1 = savedPs1;
        }
        stdout = subRes.output;
        if (subRes.error) stderr = subRes.error;
        if (subRes.clear) clear = true;
      } else {
        next.pendingAuth = {
          kind: 'sudo',
          targetUser: next.currentUser,
          pendingCommand: subCmd,
          prompt: `[sudo] Mot de passe de ${next.currentUser} : `,
        };
      }
      break;
    }

    case 'echo': {
      let noNewline = false;
      const filtered = args.filter((a) => {
        if (a === '-n') {
          noNewline = true;
          return false;
        }
        return true;
      });
      stdout = filtered.join(' ') + (noNewline ? '' : '');
      break;
    }

    case 'export': {
      for (const arg of args) {
        const eqIdx = arg.indexOf('=');
        if (eqIdx > 0) {
          const k = arg.slice(0, eqIdx);
          const v = arg.slice(eqIdx + 1);
          next.env[k] = v;
        }
      }
      if (args.length === 0) {
        stdout = Object.entries(next.env)
          .map(([k, v]) => `declare -x ${k}="${v}"`)
          .join('\n');
      }
      break;
    }

    case 'date':
      if (args.includes('-s') || args.some((a) => a.startsWith('--set'))) {
        if (!isRoot) {
          stderr = rootRequiredMsg(next.currentUser, 'date', "modification de la date système");
        } else {
          stdout = 'Date système mise à jour (root).';
        }
      } else {
        stdout = 'sam. 28 nov. 2026 11:25:14 UTC';
      }
      break;

    case 'cal':
    case 'ncal': {
      const flagStr = args.join(' ');
      if (flagStr.includes('-3')) {
        stdout = `    octobre 2026           novembre 2026           décembre 2026
lu ma me je ve sa di   lu ma me je ve sa di   lu ma me je ve sa di
          1  2  3  4                      1       1  2  3  4  5  6
 5  6  7  8  9 10 11    2  3  4  5  6  7  8    7  8  9 10 11 12 13
12 13 14 15 16 17 18    9 10 11 12 13 14 15   14 15 16 17 18 19 20
19 20 21 22 23 24 25   16 17 18 19 20 21 22   21 22 23 24 25 26 27
26 27 28 29 30 31      23 24 25 26 27 [28] 29 28 29 30 31
                       30`;
      } else if (flagStr.includes('-j')) {
        stdout = `   novembre 2026 (jour julien)
lu  ma  me  je  ve  sa  di
                        305
306 307 308 309 310 311 312
313 314 315 316 317 318 319
320 321 322 323 324 325 326
327 328 329 330 331 [332] 333
334`;
      } else if (flagStr.includes('-w')) {
        stdout = `   novembre 2026
lu 30  2  9 16 23 30
ma     3 10 17 24
me     4 11 18 25
je     5 12 19 26
ve     6 13 20 27
sa     7 14 21 [28]
di  1  8 15 22 29
   44 45 46 47 48  (numéros de semaine)`;
      } else if (flagStr.includes('2001-05')) {
        stdout = `     mai 2001
lu ma me je ve sa di
    1  2  3  4  5  6
 7  8  9 10 11 12 13
14 15 16 17 18 19 20
21 22 23 24 25 26 27
28 29 30 31`;
      } else if (flagStr.includes('-m') || /\b(19|20)\d{2}\b/.test(flagStr)) {
        const monthMatch = flagStr.match(/-m\s*(\d+)/);
        const yearMatch = flagStr.match(/\b(19\d{2}|20\d{2})\b/);
        const mLabel = monthMatch ? `mois ${monthMatch[1]}` : 'calendrier';
        const yLabel = yearMatch ? yearMatch[1] : '2026';
        stdout = `     ${mLabel} ${yLabel}
lu ma me je ve sa di
    1  2  3  4  5  6
 7  8  9 10 11 12 13
14 15 16 17 18 19 20
21 22 23 24 25 26 27
28 29 30 31`;
      } else {
        stdout = `   novembre 2026
lu ma me je ve sa di
                   1
 2  3  4  5  6  7  8
 9 10 11 12 13 14 15
16 17 18 19 20 21 22
23 24 25 26 27 [28] 29
30`;
      }
      break;
    }

    case 'uname': {
      const flag = args[0] || '-s';
      if (flag === '-a') {
        stdout = 'Linux linuxlab-station 6.8.0-45-generic #45-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux';
      } else if (flag === '-r') {
        stdout = '6.8.0-45-generic';
      } else if (flag === '-m') {
        stdout = 'x86_64';
      } else {
        stdout = 'Linux';
      }
      break;
    }

    case 'lscpu':
      stdout = `Architecture:            x86_64
Mode(s) opératoire(s):   32-bit, 64-bit
Processeur(s):           8
Nom du modèle:           Intel(R) Core(TM) i7-13700H
Vitesse du processeur:   3400.000 MHz
Cache L1d / L2 / L3:     384 KiB / 10 MiB / 24 MiB`;
      break;

    case 'lsmem':
      stdout = `RANGE                                 SIZE  STATE REMOVABLE BLOCK
0x0000000000000000-0x000000007fffffff   2G online       yes  0-15
0x0000000100000000-0x000000047fffffff  14G online       yes 32-143

Total online memory:      16G
Total offline memory:      0B`;
      break;

    case 'lsblk':
      stdout = `NAME   MAJ:MIN RM   SIZE RO TYPE MOUNTPOINTS
sda      8:0    0   256G  0 disk
├─sda1   8:1    0   248G  0 part /
└─sda2   8:2    0     8G  0 part [SWAP]`;
      break;

    case 'lsusb':
      stdout = `Bus 001 Device 001: ID 1d6b:0002 Linux Foundation 2.0 root hub
Bus 001 Device 002: ID 046d:c52b Logitech, Inc. Unifying Receiver
Bus 002 Device 001: ID 1d6b:0003 Linux Foundation 3.0 root hub`;
      break;

    case 'lspci':
      stdout = `00:00.0 Host bridge: Intel Corporation Device 4641
00:02.0 VGA compatible controller: Intel Corporation Iris Xe Graphics
00:14.0 USB controller: Intel Corporation Alder Lake PCH USB 3.2
01:00.0 Non-Volatile memory controller: Samsung Electronics NVMe SSD`;
      break;

    case 'df':
      stdout = `Sys. de fichiers  Taille Utilisé Dispo Uti% Monté sur
/dev/sda1           244G     42G  190G  19% /
tmpfs               7,8G    1,2M  7,8G   1% /tmp`;
      break;

    case 'fdisk':
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, 'fdisk', 'administration des disques et partitions');
      } else {
        stdout = `Disque /dev/sda : 256 GiB, 274877906944 octets, 536870912 secteurs
Périphérique Amorçage     Début       Fin  Secteurs Taille Id Type
/dev/sda1    *             2048 520093695 520091648   248G 83 Linux
/dev/sda2             520093696 536870911  16777216     8G 82 partition d'échange Linux / Solaris`;
      }
      break;

    case 'mount':
      if (args.length > 0) {
        if (!isRoot) {
          stderr = rootRequiredMsg(next.currentUser, 'mount', 'montage de système de fichiers');
        } else {
          stdout = `[OK] mount ${args.join(' ')} exécuté en tant que root.`;
        }
      } else {
        stdout = `/dev/sda1 on / type ext4 (rw,relatime,errors=remount-ro)
proc on /proc type proc (rw,nosuid,nodev,noexec,relatime)
tmpfs on /tmp type tmpfs (rw,nosuid,nodev)`;
      }
      break;

    case 'umount':
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, 'umount', 'démontage de système de fichiers');
      } else if (args.length === 0) {
        stderr = 'umount: chemin ou périphérique manquant';
      } else {
        stdout = `[OK] ${args.join(' ')} démonté (root).`;
      }
      break;

    case 'cd': {
      const target = args[0] || '~';
      const abs = resolvePath(next, target);
      const node = getNodeAtPath(next, abs);
      if (!node) {
        stderr = `bash: cd: ${target}: Aucun fichier ou dossier de ce type`;
      } else if (node.type !== 'dir') {
        stderr = `bash: cd: ${target}: N'est pas un dossier`;
      } else if (!canAccessNode(next, node, 'x')) {
        stderr = `bash: cd: ${target}: Permission non accordée`;
      } else {
        next.previousCwd = next.cwd;
        next.cwd = abs;
        next.env.PWD = abs;
      }
      break;
    }

    case 'ls': {
      let showAll = false;
      let longFmt = false;
      let showInode = false;
      let recursive = false;
      let dirOnly = false;
      const targets: string[] = [];

      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          if (a.includes('a')) showAll = true;
          if (a.includes('l')) longFmt = true;
          if (a.includes('i')) showInode = true;
          if (a.includes('R')) recursive = true;
          if (a.includes('d')) dirOnly = true;
        } else {
          targets.push(a);
        }
      }
      if (targets.length === 0) targets.push('.');

      const formatEntry = (name: string, n: VfsNode): string => {
        const inodePrefix = showInode ? `${String(n.inode).padStart(6)} ` : '';
        if (!longFmt) {
          return `${inodePrefix}${n.type === 'dir' ? `${name}/` : name}`;
        }
        const modeStr = formatMode(n);
        const sizeStr =
          n.type === 'block' || n.type === 'char'
            ? (n.majorMinor || '0, 0').padStart(7)
            : String(n.size).padStart(7);
        const display = n.type === 'symlink' ? `${name} -> ${n.target}` : name;
        return `${inodePrefix}${modeStr} ${String(n.links).padStart(2)} ${n.owner.padEnd(8)} ${n.group.padEnd(8)} ${sizeStr} ${n.mtime} ${display}`;
      };

      const outputs: string[] = [];
      const listDirRecursive = (path: string, node: VfsNode, label?: string) => {
        if (label) outputs.push(`${label}:`);
        if (node.type !== 'dir' || dirOnly) {
          outputs.push(formatEntry(node.name, node));
          return;
        }
        const keys = Object.keys(node.children || {})
          .filter((k) => showAll || !k.startsWith('.'))
          .sort();
        const items: string[] = [];
        if (showAll && longFmt) {
          items.push(`${showInode ? `${String(node.inode).padStart(6)} ` : ''}${formatMode(node)}  2 ${node.owner.padEnd(8)} ${node.group.padEnd(8)}    4096 ${node.mtime} .`);
          items.push(`${showInode ? `${String(2).padStart(6)} ` : ''}drwxr-xr-x  2 root     root        4096 ${node.mtime} ..`);
        } else if (showAll) {
          items.push('.', '..');
        }
        for (const k of keys) {
          items.push(formatEntry(k, node.children![k]));
        }
        outputs.push(longFmt ? items.join('\n') : items.join('  '));
        if (recursive) {
          for (const k of keys) {
            const child = node.children![k];
            if (child.type === 'dir') {
              outputs.push('');
              listDirRecursive(`${path}/${k}`, child, `${path === '.' ? '.' : path}/${k}`);
            }
          }
        }
      };

      for (const t of targets) {
        const node = getNodeAtPath(next, t, !longFmt);
        if (!node) {
          stderr += `ls: impossible d'accéder à '${t}': Aucun fichier ou dossier de ce type\n`;
        } else if (node.type === 'dir' && !dirOnly && !canAccessNode(next, node, 'r')) {
          stderr += `ls: impossible d'ouvrir le répertoire '${t}': Permission non accordée\n`;
        } else {
          listDirRecursive(t, node, targets.length > 1 || recursive ? t : undefined);
        }
      }
      stdout = outputs.join('\n');
      break;
    }

    case 'tree': {
      const target = args[0] || '.';
      const node = getNodeAtPath(next, target);
      if (!node) {
        stderr = `tree: '${target}': Aucun fichier ou dossier de ce type`;
      } else {
        stdout = renderTree(node, '', true).join('\n');
      }
      break;
    }

    case 'mkdir': {
      let parents = false;
      const dirs: string[] = [];
      for (const a of args) {
        if (a === '-p') parents = true;
        else if (!a.startsWith('-')) dirs.push(a);
      }
      if (dirs.length === 0) {
        stderr = 'mkdir: opérande manquant';
        break;
      }
      for (const d of dirs) {
        const abs = resolvePath(next, d);
        if (parents) {
          const parts = abs.split('/').filter(Boolean);
          let cur = next.root;
          let failedPerm = false;
          for (const part of parts) {
            if (!cur.children) cur.children = {};
            if (!cur.children[part]) {
              if (!canAccessNode(next, cur, 'w')) {
                stderr += `mkdir: impossible de créer le répertoire «${d}»: ${permDeniedHint(next, cur)}\n`;
                failedPerm = true;
                break;
              }
              const mode = 0o777 & ~next.umask;
              cur.children[part] = makeDir(part, next.currentUser, next.currentUser, mode, next.nextInode++);
            }
            cur = cur.children[part];
          }
          if (failedPerm) continue;
        } else {
          const { parent, name } = getParentAndName(next, abs);
          if (!parent || parent.type !== 'dir' || !parent.children) {
            stderr += `mkdir: impossible de créer le répertoire «${d}»: Aucun fichier ou dossier de ce type\n`;
          } else if (!canAccessNode(next, parent, 'w')) {
            stderr += `mkdir: impossible de créer le répertoire «${d}»: ${permDeniedHint(next, parent)}\n`;
          } else if (parent.children[name]) {
            stderr += `mkdir: impossible de créer le répertoire «${d}»: Le fichier existe\n`;
          } else {
            const mode = 0o777 & ~next.umask;
            parent.children[name] = makeDir(name, next.currentUser, next.currentUser, mode, next.nextInode++);
          }
        }
      }
      break;
    }

    case 'rmdir': {
      for (const d of args.filter((a) => !a.startsWith('-'))) {
        const { parent, name } = getParentAndName(next, d);
        const node = parent?.children?.[name];
        if (!node || !parent?.children) {
          stderr += `rmdir: impossible de supprimer '${d}': Aucun fichier ou dossier de ce type\n`;
        } else if (!canAccessNode(next, parent, 'w')) {
          stderr += `rmdir: impossible de supprimer '${d}': ${permDeniedHint(next, parent)}\n`;
        } else if ((parent.mode & 0o1000) !== 0 && !isRoot && node.owner !== next.currentUser && parent.owner !== next.currentUser) {
          stderr += `rmdir: impossible de supprimer '${d}': Opération non permise (Sticky Bit)\n`;
        } else if (node.type !== 'dir') {
          stderr += `rmdir: impossible de supprimer '${d}': N'est pas un dossier\n`;
        } else if (Object.keys(node.children || {}).length > 0) {
          stderr += `rmdir: impossible de supprimer '${d}': Le dossier n'est pas vide\n`;
        } else {
          delete parent.children[name];
        }
      }
      break;
    }

    case 'touch': {
      const files = args.filter((a) => !a.startsWith('-'));
      if (files.length === 0) {
        stderr = 'touch: opérande de fichier manquant';
      }
      for (const f of files) {
        const { parent, name } = getParentAndName(next, f);
        if (!parent || parent.type !== 'dir' || !parent.children) {
          stderr += `touch: impossible de faire un touch '${f}': Aucun fichier ou dossier de ce type\n`;
        } else if (parent.children[name]) {
          if (!canAccessNode(next, parent.children[name], 'w') && !isRoot && parent.children[name].owner !== next.currentUser) {
            stderr += `touch: impossible de faire un touch '${f}': ${permDeniedHint(next, parent.children[name])}\n`;
          } else {
            parent.children[name].mtime = 'Nov 28 11:25';
          }
        } else if (!canAccessNode(next, parent, 'w')) {
          stderr += `touch: impossible de faire un touch '${f}': ${permDeniedHint(next, parent)}\n`;
        } else {
          const mode = 0o666 & ~next.umask;
          parent.children[name] = makeFile(name, '', next.currentUser, next.currentUser, mode, next.nextInode++);
        }
      }
      break;
    }

    case 'cat':
    case 'more':
    case 'less': {
      let showLineNumbers = false;
      const files = args.filter((a) => {
        if (a === '-n') {
          showLineNumbers = true;
          return false;
        }
        return !a.startsWith('-');
      });
      if (files.length === 0 && stdin !== undefined) {
        stdout = stdin;
        break;
      }
      const chunks: string[] = [];
      for (const f of files) {
        const n = getNodeAtPath(next, f);
        if (!n) {
          stderr += `${cmd}: ${f}: Aucun fichier ou dossier de ce type\n`;
        } else if (n.type === 'dir') {
          stderr += `${cmd}: ${f}: est un dossier\n`;
        } else if (!canAccessNode(next, n, 'r')) {
          stderr += `${cmd}: ${f}: Permission non accordée\n`;
        } else {
          let txt = n.content ?? '';
          if (showLineNumbers) {
            txt = txt
              .split('\n')
              .map((line, i) => `${String(i + 1).padStart(4)}  ${line}`)
              .join('\n');
          }
          chunks.push(txt.replace(/\n$/, ''));
        }
      }
      stdout = chunks.join('\n');
      break;
    }

    case 'head':
    case 'tail': {
      let count = 10;
      const files: string[] = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-n' && args[i + 1]) {
          count = parseInt(args[++i], 10) || 10;
        } else if (/^-\d+$/.test(args[i])) {
          count = parseInt(args[i].slice(1), 10) || 10;
        } else if (!args[i].startsWith('-')) {
          files.push(args[i]);
        }
      }

      let rawText = '';
      if (files.length === 0 && stdin !== undefined) {
        rawText = stdin;
      } else if (files.length > 0) {
        const n = getNodeAtPath(next, files[0]);
        if (!n) {
          stderr = `${cmd}: impossible d'ouvrir '${files[0]}' en lecture: Aucun fichier ou dossier de ce type`;
          break;
        }
        if (!canAccessNode(next, n, 'r')) {
          stderr = `${cmd}: impossible d'ouvrir '${files[0]}' en lecture: Permission non accordée`;
          break;
        }
        rawText = n.content ?? '';
      }
      const lines = rawText.replace(/\n$/, '').split('\n');
      stdout = cmd === 'head' ? lines.slice(0, count).join('\n') : lines.slice(-count).join('\n');
      break;
    }

    case 'wc': {
      let onlyL = false;
      let onlyW = false;
      let onlyC = false;
      let onlyLMax = false;
      const files: string[] = [];
      for (const a of args) {
        if (a.startsWith('-')) {
          if (a.includes('l')) onlyL = true;
          if (a.includes('w')) onlyW = true;
          if (a.includes('c') || a.includes('m')) onlyC = true;
          if (a.includes('L')) onlyLMax = true;
        } else {
          files.push(a);
        }
      }

      const computeWc = (txt: string, label?: string) => {
        const linesCount = txt === '' ? 0 : txt.replace(/\n$/, '').split('\n').length;
        const wordsCount = txt.trim() === '' ? 0 : txt.trim().split(/\s+/).length;
        const bytesCount = txt.length;
        const maxLen = Math.max(0, ...txt.split('\n').map((l) => l.length));
        if (onlyL && !onlyW && !onlyC) return `${linesCount}${label ? ' ' + label : ''}`;
        if (onlyW && !onlyL && !onlyC) return `${wordsCount}${label ? ' ' + label : ''}`;
        if (onlyC && !onlyL && !onlyW) return `${bytesCount}${label ? ' ' + label : ''}`;
        if (onlyLMax) return `${maxLen}${label ? ' ' + label : ''}`;
        return `${String(linesCount).padStart(4)} ${String(wordsCount).padStart(4)} ${String(bytesCount).padStart(5)}${label ? ' ' + label : ''}`;
      };

      if (files.length === 0 && stdin !== undefined) {
        stdout = computeWc(stdin);
      } else {
        const out: string[] = [];
        for (const f of files) {
          const n = getNodeAtPath(next, f);
          if (!n) stderr += `wc: ${f}: Aucun fichier ou dossier de ce type\n`;
          else if (!canAccessNode(next, n, 'r')) stderr += `wc: ${f}: Permission non accordée\n`;
          else out.push(computeWc(n.content ?? '', f));
        }
        stdout = out.join('\n');
      }
      break;
    }

    case 'sort': {
      let reverse = false;
      let unique = false;
      const files: string[] = [];
      for (const a of args) {
        if (a.startsWith('-')) {
          if (a.includes('r')) reverse = true;
          if (a.includes('u')) unique = true;
        } else files.push(a);
      }
      let txt = stdin ?? '';
      if (files.length > 0) {
        const n = getNodeAtPath(next, files[0]);
        if (!n) {
          stderr = `sort: impossible de lire '${files[0]}': Aucun fichier ou dossier de ce type`;
          break;
        }
        if (!canAccessNode(next, n, 'r')) {
          stderr = `sort: impossible d'ouvrir '${files[0]}' en lecture: Permission non accordée`;
          break;
        }
        txt = n.content ?? '';
      }
      let lines = txt.replace(/\n$/, '').split('\n').filter((l) => l !== '');
      lines.sort((a, b) => a.localeCompare(b));
      if (reverse) lines.reverse();
      if (unique) lines = Array.from(new Set(lines));
      stdout = lines.join('\n');
      break;
    }

    case 'uniq': {
      const countFlag = args.includes('-c');
      const file = args.find((a) => !a.startsWith('-'));
      let txt = stdin ?? '';
      if (file) {
        const n = getNodeAtPath(next, file);
        if (!n) {
          stderr = `uniq: ${file}: Aucun fichier ou dossier de ce type`;
          break;
        }
        if (!canAccessNode(next, n, 'r')) {
          stderr = `uniq: ${file}: Permission non accordée`;
          break;
        }
        txt = n.content ?? '';
      }
      const lines = txt.replace(/\n$/, '').split('\n');
      const res: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        let count = 1;
        while (i + 1 < lines.length && lines[i + 1] === lines[i]) {
          count++;
          i++;
        }
        res.push(countFlag ? `${String(count).padStart(5)} ${lines[i]}` : lines[i]);
      }
      stdout = res.join('\n');
      break;
    }

    case 'cut': {
      let delim = '\t';
      let fields = '1';
      const files: string[] = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-d' && args[i + 1]) delim = args[++i];
        else if (args[i].startsWith('-d')) delim = args[i].slice(2);
        else if (args[i] === '-f' && args[i + 1]) fields = args[++i];
        else if (args[i].startsWith('-f')) fields = args[i].slice(2);
        else if (!args[i].startsWith('-')) files.push(args[i]);
      }
      let txt = stdin ?? '';
      if (files.length > 0) {
        const n = getNodeAtPath(next, files[0]);
        if (!n) {
          stderr = `cut: ${files[0]}: Aucun fichier ou dossier de ce type`;
          break;
        }
        if (!canAccessNode(next, n, 'r')) {
          stderr = `cut: ${files[0]}: Permission non accordée`;
          break;
        }
        txt = n.content ?? '';
      }
      const fieldIdx = fields.split(',').map((n) => parseInt(n, 10) - 1);
      stdout = txt
        .replace(/\n$/, '')
        .split('\n')
        .map((line) => {
          const parts = line.split(delim);
          return fieldIdx.map((idx) => parts[idx] ?? '').join(delim);
        })
        .join('\n');
      break;
    }

    case 'grep': {
      let invert = false;
      let countOnly = false;
      let showLineNum = false;
      let ignoreCase = false;
      let wholeWord = false;
      let wholeLine = false;
      let filesOnly = false;
      const nonFlags: string[] = [];

      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          if (a.includes('v')) invert = true;
          if (a.includes('c')) countOnly = true;
          if (a.includes('n')) showLineNum = true;
          if (a.includes('i')) ignoreCase = true;
          if (a.includes('w')) wholeWord = true;
          if (a.includes('x')) wholeLine = true;
          if (a.includes('l')) filesOnly = true;
        } else {
          nonFlags.push(a);
        }
      }

      if (nonFlags.length === 0) {
        stderr = 'Usage: grep [OPTION]... MOTIF [FICHIER]...';
        break;
      }
      let pattern = nonFlags[0];
      // Support GNU BRE \{n\} -> {n}
      pattern = pattern.replace(/\\\{/g, '{').replace(/\\\}/g, '}');
      if (wholeWord) pattern = `\\b(${pattern})\\b`;
      if (wholeLine) pattern = `^(${pattern})$`;

      let re: RegExp;
      try {
        re = new RegExp(pattern, ignoreCase ? 'i' : '');
      } catch {
        re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ignoreCase ? 'i' : '');
      }

      const files = nonFlags.slice(1);
      const searchText = (txt: string, label?: string): string[] => {
        const lines = txt.replace(/\n$/, '').split('\n');
        const matched: string[] = [];
        lines.forEach((line, idx) => {
          const isMatch = re.test(line);
          if ((isMatch && !invert) || (!isMatch && invert)) {
            const prefix = `${label ? label + ':' : ''}${showLineNum ? idx + 1 + ':' : ''}`;
            matched.push(`${prefix}${line}`);
          }
        });
        return matched;
      };

      if (files.length === 0 && stdin !== undefined) {
        const res = searchText(stdin);
        stdout = countOnly ? String(res.length) : res.join('\n');
      } else {
        const allOut: string[] = [];
        for (const f of files) {
          const n = getNodeAtPath(next, f);
          if (!n) {
            stderr += `grep: ${f}: Aucun fichier ou dossier de ce type\n`;
          } else if (n.type !== 'dir') {
            if (!canAccessNode(next, n, 'r')) {
              stderr += `grep: ${f}: Permission non accordée\n`;
              continue;
            }
            const matches = searchText(n.content ?? '', files.length > 1 ? f : undefined);
            if (filesOnly) {
              if (matches.length > 0) allOut.push(f);
            } else if (countOnly) {
              allOut.push(files.length > 1 ? `${f}:${matches.length}` : String(matches.length));
            } else {
              allOut.push(...matches);
            }
          }
        }
        stdout = allOut.join('\n');
      }
      break;
    }

    case 'cp': {
      let recursive = false;
      let verbose = false;
      const paths: string[] = [];
      for (const a of args) {
        if (a.startsWith('-')) {
          if (a.includes('r') || a.includes('R')) recursive = true;
          if (a.includes('v')) verbose = true;
        } else {
          paths.push(a);
        }
      }
      if (paths.length < 2) {
        stderr = 'cp: opérande de fichier manquant';
        break;
      }
      const destPath = paths[paths.length - 1];
      const sources = paths.slice(0, -1);
      const destNode = getNodeAtPath(next, destPath);
      const outMsgs: string[] = [];

      for (const srcPath of sources) {
        const srcNode = getNodeAtPath(next, srcPath);
        if (!srcNode) {
          stderr += `cp: impossible d'évaluer '${srcPath}': Aucun fichier ou dossier de ce type\n`;
          continue;
        }
        if (srcNode.type === 'dir' && !recursive) {
          stderr += `cp: -r non spécifié ; omission du répertoire '${srcPath}'\n`;
          continue;
        }

        const copySubtree = (node: VfsNode, newName: string): VfsNode => {
          const cloned = cloneNode(node);
          cloned.name = newName;
          cloned.owner = next.currentUser;
          cloned.group = next.currentUser;
          const reassignInodes = (x: VfsNode) => {
            x.inode = next.nextInode++;
            if (x.children) Object.values(x.children).forEach(reassignInodes);
          };
          reassignInodes(cloned);
          return cloned;
        };

        if (destNode && destNode.type === 'dir' && destNode.children) {
          if (!canAccessNode(next, destNode, 'w')) {
            stderr += `cp: impossible de créer dans '${destPath}': ${permDeniedHint(next, destNode)}\n`;
            continue;
          }
          destNode.children[srcNode.name] = copySubtree(srcNode, srcNode.name);
          if (verbose) outMsgs.push(`'${srcPath}' -> '${destPath}/${srcNode.name}'`);
        } else {
          const { parent, name } = getParentAndName(next, destPath);
          if (!parent || parent.type !== 'dir' || !parent.children) {
            stderr += `cp: impossible de créer '${destPath}': Aucun fichier ou dossier de ce type\n`;
          } else if (!canAccessNode(next, parent, 'w')) {
            stderr += `cp: impossible de créer '${destPath}': ${permDeniedHint(next, parent)}\n`;
          } else {
            parent.children[name] = copySubtree(srcNode, name);
            if (verbose) outMsgs.push(`'${srcPath}' -> '${destPath}'`);
          }
        }
      }
      if (verbose) stdout = outMsgs.join('\n');
      break;
    }

    case 'mv': {
      let backup = false;
      const paths: string[] = [];
      for (const a of args) {
        if (a.startsWith('-')) {
          if (a.includes('b')) backup = true;
        } else paths.push(a);
      }
      if (paths.length < 2) {
        stderr = 'mv: opérande de fichier manquant';
        break;
      }
      const destPath = paths[paths.length - 1];
      const sources = paths.slice(0, -1);
      const destNode = getNodeAtPath(next, destPath);

      for (const srcPath of sources) {
        const { parent: srcParent, name: srcName } = getParentAndName(next, srcPath);
        const srcNode = srcParent?.children?.[srcName];
        if (!srcNode || !srcParent?.children) {
          stderr += `mv: impossible d'évaluer '${srcPath}': Aucun fichier ou dossier de ce type\n`;
          continue;
        }
        if (!canAccessNode(next, srcParent, 'w')) {
          stderr += `mv: impossible de déplacer '${srcPath}': ${permDeniedHint(next, srcParent)}\n`;
          continue;
        }
        if ((srcParent.mode & 0o1000) !== 0 && !isRoot && srcNode.owner !== next.currentUser && srcParent.owner !== next.currentUser) {
          stderr += `mv: impossible de déplacer '${srcPath}': Opération non permise (Sticky Bit)\n`;
          continue;
        }
        if (destNode && destNode.type === 'dir' && destNode.children) {
          if (!canAccessNode(next, destNode, 'w')) {
            stderr += `mv: impossible de déplacer '${srcPath}' vers '${destPath}': ${permDeniedHint(next, destNode)}\n`;
            continue;
          }
          if (backup && destNode.children[srcName]) {
            destNode.children[`${srcName}~`] = cloneNode(destNode.children[srcName]);
            destNode.children[`${srcName}~`].name = `${srcName}~`;
          }
          destNode.children[srcName] = srcNode;
          delete srcParent.children[srcName];
        } else {
          const { parent: destParent, name: destName } = getParentAndName(next, destPath);
          if (!destParent || destParent.type !== 'dir' || !destParent.children) {
            stderr += `mv: impossible de déplacer '${srcPath}' vers '${destPath}': Aucun fichier ou dossier de ce type\n`;
          } else if (!canAccessNode(next, destParent, 'w')) {
            stderr += `mv: impossible de déplacer '${srcPath}' vers '${destPath}': ${permDeniedHint(next, destParent)}\n`;
          } else {
            if (backup && destParent.children[destName]) {
              destParent.children[`${destName}~`] = cloneNode(destParent.children[destName]);
              destParent.children[`${destName}~`].name = `${destName}~`;
            }
            srcNode.name = destName;
            destParent.children[destName] = srcNode;
            delete srcParent.children[srcName];
          }
        }
      }
      break;
    }

    case 'rm': {
      let recursive = false;
      let force = false;
      const targets: string[] = [];
      for (const a of args) {
        if (a.startsWith('-')) {
          if (a.includes('r') || a.includes('R')) recursive = true;
          if (a.includes('f')) force = true;
        } else targets.push(a);
      }
      for (const t of targets) {
        const { parent, name } = getParentAndName(next, t);
        const node = parent?.children?.[name];
        if (!node || !parent?.children) {
          if (!force) stderr += `rm: impossible de supprimer '${t}': Aucun fichier ou dossier de ce type\n`;
        } else if (!canAccessNode(next, parent, 'w')) {
          stderr += `rm: impossible de supprimer '${t}': ${permDeniedHint(next, parent)}\n`;
        } else if ((parent.mode & 0o1000) !== 0 && !isRoot && node.owner !== next.currentUser && parent.owner !== next.currentUser) {
          stderr += `rm: impossible de supprimer '${t}': Opération non permise (Sticky Bit sur le répertoire parent)\n`;
        } else if (node.type === 'dir' && !recursive) {
          stderr += `rm: impossible de supprimer '${t}': est un dossier (utilisez -r)\n`;
        } else {
          delete parent.children[name];
        }
      }
      break;
    }

    case 'ln': {
      let symbolic = false;
      const paths: string[] = [];
      for (const a of args) {
        if (a === '-s') symbolic = true;
        else if (!a.startsWith('-')) paths.push(a);
      }
      if (paths.length < 2) {
        stderr = 'ln: opérande de fichier manquant';
        break;
      }
      const [target, linkPath] = paths;
      const { parent, name } = getParentAndName(next, linkPath);
      if (!parent || parent.type !== 'dir' || !parent.children) {
        stderr = `ln: impossible de créer le lien '${linkPath}': Aucun fichier ou dossier de ce type`;
        break;
      }
      if (!canAccessNode(next, parent, 'w')) {
        stderr = `ln: impossible de créer le lien '${linkPath}': ${permDeniedHint(next, parent)}`;
        break;
      }
      if (symbolic) {
        parent.children[name] = {
          name,
          type: 'symlink',
          mode: 0o777,
          owner: next.currentUser,
          group: next.currentUser,
          size: target.length,
          inode: next.nextInode++,
          links: 1,
          mtime: 'Nov 28 11:25',
          target,
        };
      } else {
        const targetNode = getNodeAtPath(next, target);
        if (!targetNode || targetNode.type === 'dir') {
          stderr = `ln: impossible de créer un lien physique vers '${target}'`;
        } else {
          targetNode.links += 1;
          const copy = cloneNode(targetNode);
          copy.name = name;
          parent.children[name] = copy;
        }
      }
      break;
    }

    case 'stat': {
      const t = args[0];
      if (!t) {
        stderr = 'stat: opérande manquant';
        break;
      }
      const n = getNodeAtPath(next, t, false);
      if (!n) {
        stderr = `stat: impossible d'évaluer '${t}': Aucun fichier ou dossier de ce type`;
      } else {
        const oct = formatOctal(n.mode).padStart(4, '0');
        stdout = `  Fichier : ${t}
   Taille : ${n.size}         Blocs : 8          Blocs d'E/S : 4096   ${n.type === 'dir' ? 'répertoire' : 'fichier'}
Périphérique : 801h/2049d  Inœud : ${n.inode}    Liens : ${n.links}
Accès : (${oct}/${formatMode(n)})  UID : ( 1000/ ${n.owner})   GID : ( 1000/ ${n.group})
Accès : 2026-11-28 11:20:00.000000000 +0000`;
      }
      break;
    }

    case 'chmod': {
      let recursive = false;
      const nonFlags = args.filter((a) => {
        if (a === '-R') {
          recursive = true;
          return false;
        }
        return true;
      });
      if (nonFlags.length < 2) {
        stderr = 'chmod: opérande manquant';
        break;
      }
      const [modeArg, ...targets] = nonFlags;
      const isOctal = /^[0-7]{3,4}$/.test(modeArg);

      const applyChmod = (n: VfsNode) => {
        if (isOctal) {
          n.mode = parseInt(modeArg, 8);
        } else {
          const updated = parseSymbolicChmod(modeArg, n.mode);
          if (updated !== null) n.mode = updated;
        }
        if (recursive && n.type === 'dir' && n.children) {
          Object.values(n.children).forEach(applyChmod);
        }
      };

      for (const t of targets) {
        const n = getNodeAtPath(next, t);
        if (!n) stderr += `chmod: impossible d'accéder à '${t}': Aucun fichier ou dossier de ce type\n`;
        else if (!isRoot && n.owner !== next.currentUser) {
          stderr += `chmod: modification des droits de '${t}': Opération refusée — vous êtes un simple utilisateur (« ${next.currentUser} »), seul le propriétaire (« ${n.owner} ») ou root peut modifier ces droits.\n`;
        } else {
          applyChmod(n);
        }
      }
      break;
    }

    case 'chown': {
      let recursive = false;
      const nonFlags = args.filter((a) => {
        if (a === '-R') {
          recursive = true;
          return false;
        }
        return true;
      });
      if (nonFlags.length < 2) {
        stderr = 'chown: opérande manquant';
        break;
      }
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, 'chown', 'changement de propriétaire réservé à root');
        break;
      }
      const [ownerSpec, ...targets] = nonFlags;
      const sep = ownerSpec.includes(':') ? ':' : ownerSpec.includes('.') ? '.' : null;
      const [newOwner, newGroup] = sep ? ownerSpec.split(sep) : [ownerSpec, ''];

      const applyChown = (n: VfsNode) => {
        if (newOwner) n.owner = newOwner;
        if (newGroup) n.group = newGroup;
        if (recursive && n.type === 'dir' && n.children) {
          Object.values(n.children).forEach(applyChown);
        }
      };
      for (const t of targets) {
        const n = getNodeAtPath(next, t);
        if (!n) stderr += `chown: impossible d'accéder à '${t}': Aucun fichier ou dossier de ce type\n`;
        else applyChown(n);
      }
      break;
    }

    case 'chgrp': {
      let recursive = false;
      const nonFlags = args.filter((a) => {
        if (a === '-R') {
          recursive = true;
          return false;
        }
        return true;
      });
      if (nonFlags.length < 2) {
        stderr = 'chgrp: opérande manquant';
        break;
      }
      const [newGroup, ...targets] = nonFlags;
      const applyChgrp = (n: VfsNode) => {
        n.group = newGroup;
        if (recursive && n.type === 'dir' && n.children) {
          Object.values(n.children).forEach(applyChgrp);
        }
      };
      for (const t of targets) {
        const n = getNodeAtPath(next, t);
        if (!n) stderr += `chgrp: impossible d'accéder à '${t}'\n`;
        else if (!isRoot && n.owner !== next.currentUser) {
          stderr += `chgrp: modification du groupe de '${t}': Opération refusée — vous êtes un simple utilisateur (« ${next.currentUser} »), seul le propriétaire (« ${n.owner} ») ou root peut modifier le groupe.\n`;
        } else applyChgrp(n);
      }
      break;
    }

    case 'umask': {
      if (args.length === 0) {
        stdout = next.umask.toString(8).padStart(4, '0');
      } else if (/^[0-7]{3,4}$/.test(args[0])) {
        next.umask = parseInt(args[0], 8);
      } else {
        stderr = `umask: ${args[0]}: nombre octal invalide`;
      }
      break;
    }

    case 'groupadd':
    case 'addgroup': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, cmd, 'modification de /etc/group');
        break;
      }
      const name = args.filter((a) => !a.startsWith('-')).pop();
      if (!name) {
        stderr = `${cmd}: nom de groupe manquant`;
      } else if (next.groups.some((g) => g.name === name)) {
        stderr = `${cmd}: le groupe '${name}' existe déjà`;
      } else {
        const maxGid = Math.max(1000, ...next.groups.map((g) => g.gid));
        next.groups.push({ name, gid: maxGid + 1, members: [] });
        syncSystemFiles(next);
      }
      break;
    }

    case 'groupdel':
    case 'delgroup': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, cmd, 'suppression de groupe dans /etc/group');
        break;
      }
      const name = args[0];
      const idx = next.groups.findIndex((g) => g.name === name);
      if (idx === -1) stderr = `${cmd}: le groupe '${name}' n'existe pas`;
      else {
        next.groups.splice(idx, 1);
        syncSystemFiles(next);
      }
      break;
    }

    case 'groupmod': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, 'groupmod', 'modification de groupe dans /etc/group');
        break;
      }
      let newName = '';
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-n' && args[i + 1]) newName = args[++i];
      }
      const oldName = args[args.length - 1];
      const g = next.groups.find((x) => x.name === oldName);
      if (!g) stderr = `groupmod: le groupe '${oldName}' n'existe pas`;
      else if (newName) {
        g.name = newName;
        syncSystemFiles(next);
      }
      break;
    }

    case 'useradd':
    case 'adduser': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, cmd, 'création de compte dans /etc/passwd');
        break;
      }
      let homeDir = '';
      let createHome = cmd === 'adduser';
      let primaryG = '';
      let secGroups: string[] = [];
      let shell = '/bin/bash';
      let expiry = '';
      let passwordArg = '';
      const positional: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-m') createHome = true;
        else if (a === '-d' && args[i + 1]) homeDir = args[++i];
        else if (a === '-g' && args[i + 1]) primaryG = args[++i];
        else if (a === '-G' && args[i + 1]) secGroups = args[++i].split(',');
        else if (a === '-s' && args[i + 1]) shell = args[++i];
        else if (a === '-e' && args[i + 1]) expiry = args[++i];
        else if (a === '-p' && args[i + 1]) passwordArg = args[++i];
        else if (!a.startsWith('-')) positional.push(a);
      }

      const username = positional[0];
      if (!username) {
        stderr = `${cmd}: nom d'utilisateur manquant`;
        break;
      }
      if (next.users.some((u) => u.username === username)) {
        stderr = `${cmd}: l'utilisateur '${username}' existe déjà`;
        break;
      }
      const uid = Math.max(1000, ...next.users.map((u) => u.uid)) + 1;
      let gid = uid;
      if (primaryG) {
        const foundG = next.groups.find((g) => g.name === primaryG || String(g.gid) === primaryG);
        if (foundG) gid = foundG.gid;
      } else {
        next.groups.push({ name: username, gid, members: [] });
      }

      for (const sg of secGroups) {
        const g = next.groups.find((x) => x.name === sg);
        if (g && !g.members.includes(username)) g.members.push(username);
      }

      const userHome = homeDir || `/home/${username}`;
      next.users.push({
        username,
        uid,
        gid,
        info: '',
        home: userHome,
        shell,
        passwordState: passwordArg ? 'x' : '!',
        passwordHash: passwordArg || '!',
        expiry,
      });

      if (createHome) {
        const { parent, name } = getParentAndName(next, userHome);
        if (parent?.children && !parent.children[name]) {
          parent.children[name] = makeDir(name, username, username, 0o755, next.nextInode++);
        }
      }
      syncSystemFiles(next);
      break;
    }

    case 'usermod': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, 'usermod', 'modification de compte utilisateur');
        break;
      }
      let append = false;
      let secGroups: string[] = [];
      let primaryG = '';
      let expiry = '';
      let newLogin = '';
      let lock = false;
      let unlock = false;
      const positional: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-a' || a === '-aG') {
          append = true;
          if (a === '-aG' && args[i + 1]) secGroups = args[++i].split(',');
        } else if (a === '-G' && args[i + 1]) {
          secGroups = args[++i].split(',');
        } else if (a === '-g' && args[i + 1]) {
          primaryG = args[++i];
        } else if (a === '-e' && args[i + 1]) {
          expiry = args[++i];
        } else if (a === '-l' && args[i + 1]) {
          newLogin = args[++i];
        } else if (a === '-L') {
          lock = true;
        } else if (a === '-U') {
          unlock = true;
        } else if (!a.startsWith('-')) {
          positional.push(a);
        }
      }

      const username = positional[0];
      const u = next.users.find((x) => x.username === username);
      if (!u) {
        stderr = `usermod: l'utilisateur '${username}' n'existe pas`;
        break;
      }
      if (primaryG) {
        const g = next.groups.find((x) => x.name === primaryG || String(x.gid) === primaryG);
        if (g) u.gid = g.gid;
      }
      if (secGroups.length > 0) {
        if (!append) {
          next.groups.forEach((g) => {
            g.members = g.members.filter((m) => m !== u.username);
          });
        }
        secGroups.forEach((sg) => {
          const g = next.groups.find((x) => x.name === sg);
          if (g && !g.members.includes(u.username)) g.members.push(u.username);
        });
      }
      if (expiry) u.expiry = expiry;
      if (lock) u.passwordState = '!';
      if (unlock) u.passwordState = 'x';
      if (newLogin) u.username = newLogin;
      syncSystemFiles(next);
      break;
    }

    case 'userdel':
    case 'deluser': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, cmd, 'suppression de compte utilisateur');
        break;
      }
      let removeHome = cmd === 'deluser' && args.includes('--remove-home');
      const positional: string[] = [];
      for (const a of args) {
        if (a === '-r') removeHome = true;
        else if (!a.startsWith('-')) positional.push(a);
      }
      const username = positional[0];
      const idx = next.users.findIndex((u) => u.username === username);
      if (idx === -1) {
        stderr = `${cmd}: l'utilisateur '${username}' n'existe pas`;
      } else {
        const u = next.users[idx];
        next.users.splice(idx, 1);
        next.groups.forEach((g) => {
          g.members = g.members.filter((m) => m !== username);
        });
        if (removeHome) {
          const { parent, name } = getParentAndName(next, u.home);
          if (parent?.children?.[name]) delete parent.children[name];
        }
        syncSystemFiles(next);
      }
      break;
    }

    case 'passwd': {
      const delFlag = args.includes('-d');
      const lockFlag = args.includes('-l');
      const target = args.find((a) => !a.startsWith('-')) || next.currentUser;
      const u = next.users.find((x) => x.username === target);
      if (!u) {
        stderr = `passwd: l'utilisateur '${target}' n'existe pas`;
      } else if (!isRoot && (target !== next.currentUser || delFlag || lockFlag)) {
        stderr = rootRequiredMsg(
          next.currentUser,
          'passwd',
          `modification de mot de passe ou option (${delFlag ? '-d' : lockFlag ? '-l' : target}) réservée à root`
        );
      } else if (delFlag) {
        u.passwordState = '';
        u.passwordHash = '';
        delete next.userPasswords[target];
        syncSystemFiles(next);
        stdout = `passwd: mot de passe supprimé pour ${target} (champ vide dans /etc/passwd & shadow).`;
      } else if (lockFlag) {
        u.passwordState = '!';
        syncSystemFiles(next);
        stdout = `passwd: compte ${target} verrouillé.`;
      } else {
        next.pendingAuth = {
          kind: 'passwd_new',
          targetUser: target,
          prompt: `Nouveau mot de passe pour ${target} : `,
        };
      }
      break;
    }

    case 'ps': {
      const lines = ['USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND'];
      for (const p of next.processes) {
        lines.push(
          `${p.user.padEnd(10)} ${String(p.pid).padStart(5)}  ${p.cpu.padStart(3)}  ${p.mem.padStart(3)} ${String(p.vsz).padStart(6)} ${String(p.rss).padStart(5)} ${p.tty.padEnd(8)} ${p.stat.padEnd(4)} ${p.start.padEnd(5)} ${p.time.padStart(4)} ${p.command}`
        );
      }
      stdout = lines.join('\n');
      break;
    }

    case 'kill': {
      if (args.includes('-l')) {
        stdout = ' 1) SIGHUP   2) SIGINT   3) SIGQUIT  9) SIGKILL  15) SIGTERM  18) SIGCONT  19) SIGSTOP';
        break;
      }
      let signal = 'TERM';
      const pidTokens: string[] = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-s' && args[i + 1]) {
          signal = args[++i].toUpperCase().replace(/^SIG/, '');
        } else if (a.startsWith('-')) {
          const spec = a.slice(1).toUpperCase().replace(/^SIG/, '');
          if (spec === '9' || spec === 'KILL') signal = 'KILL';
          else if (spec === '15' || spec === 'TERM') signal = 'TERM';
          else if (spec === '19' || spec === 'STOP') signal = 'STOP';
          else if (spec === '18' || spec === 'CONT') signal = 'CONT';
          else signal = spec;
        } else {
          pidTokens.push(a);
        }
      }
      const pids = pidTokens.map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n));
      if (pids.length === 0) {
        stderr = 'kill: utilisation : kill [-9|-15|-19|-18|-l] pid';
        break;
      }
      for (const pid of pids) {
        const idx = next.processes.findIndex((p) => p.pid === pid);
        if (idx === -1) {
          stderr += `bash: kill: (${pid}) - Aucun processus de ce type\n`;
        } else if (pid === 1) {
          stderr += `bash: kill: (1) - Opération non permise (PID 1 protégé)\n`;
        } else if (!isRoot && next.processes[idx].user !== next.currentUser) {
          stderr += `bash: kill: (${pid}) - Opération refusée : vous êtes un simple utilisateur (« ${next.currentUser} »), ce processus appartient à « ${next.processes[idx].user} ». Passez super-utilisateur avec « su - » ou « sudo kill ${pid} ».\n`;
        } else if (signal === 'STOP') {
          next.processes[idx].stat = 'T';
          stdout += `[+] Signal SIGSTOP (-19) envoyé au PID ${pid} (${next.processes[idx].command}) — état T (stoppé).\n`;
        } else if (signal === 'CONT') {
          next.processes[idx].stat = 'R+';
          stdout += `[+] Signal SIGCONT (-18) envoyé au PID ${pid} (${next.processes[idx].command}) — état R+ (repris).\n`;
        } else {
          const removed = next.processes.splice(idx, 1)[0];
          stdout += `[+] Processus ${pid} (${removed.command}) terminé par SIG${signal}.\n`;
        }
      }
      stdout = stdout.trimEnd();
      break;
    }

    case 'pstree': {
      const showPid = args.includes('-p');
      const byParent = new Map<number, LinuxProcess[]>();
      for (const p of next.processes) {
        const list = byParent.get(p.ppid) || [];
        list.push(p);
        byParent.set(p.ppid, list);
      }
      const renderTree = (ppid: number, prefix: string): string[] => {
        const children = byParent.get(ppid) || [];
        const lines: string[] = [];
        children.forEach((child, idx) => {
          const isLast = idx === children.length - 1;
          const label = `${child.command.split(' ')[0].replace(/^\//, '').split('/').pop() || child.command}${showPid ? `(${child.pid})` : ''}`;
          lines.push(`${prefix}${ppid === 0 ? '' : isLast ? '└─' : '├─'}${label}`);
          lines.push(...renderTree(child.pid, `${prefix}${ppid === 0 ? '' : isLast ? '  ' : '│ '}`));
        });
        return lines;
      };
      stdout = renderTree(0, '').join('\n');
      break;
    }

    case 'sleep': {
      const dur = args[0];
      if (!dur || Number.isNaN(Number(dur)) || Number(dur) < 0) {
        stderr = `sleep: intervalle de temps invalide « ${dur || ''} »`;
      }
      break;
    }

    case 'crontab': {
      if (!next.crontabs) next.crontabs = {};
      const flag = args[0];
      const userCron = next.crontabs[next.currentUser] || [];
      if (flag === '-l') {
        if (userCron.length === 0) {
          stderr = `no crontab for ${next.currentUser}`;
        } else {
          stdout = userCron.join('\n');
        }
      } else if (flag === '-r') {
        next.crontabs[next.currentUser] = [];
        stdout = `crontab supprimée pour ${next.currentUser}.`;
      } else if (flag === '-e') {
        if (userCron.length === 0) {
          next.crontabs[next.currentUser] = [
            `# m h  dom mon dow   command`,
            `0 2 * * * /home/${next.currentUser}/backup.sh`,
          ];
          stdout = `crontab: installation d'une nouvelle table cron pour ${next.currentUser} (tâche exemple 0 2 * * * ajoutée).`;
        } else {
          stdout = `crontab actuelle pour ${next.currentUser} :\n${userCron.join('\n')}`;
        }
      } else if (flag && !flag.startsWith('-')) {
        const fileNode = getNodeAtPath(next, flag);
        if (!fileNode || fileNode.type !== 'file') {
          stderr = `crontab: ${flag}: Aucun fichier de ce type`;
        } else {
          const entries = (fileNode.content || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          next.crontabs[next.currentUser] = entries;
          stdout = `crontab chargée depuis ${flag} (${entries.length} ligne(s)).`;
        }
      } else {
        stderr = 'crontab: utilisation : crontab [-l | -r | -e | fichier]';
      }
      break;
    }

    case 'bash':
    case 'sh': {
      if (args.length === 0) {
        stdout = `GNU bash, version 5.2.21(1)-release (${next.currentUser}@linuxlab)`;
        break;
      }
      if (args[0] === '-c' && args[1]) {
        const res = executeCommandLine(args.slice(1).join(' '), next);
        return res;
      }
      const scriptRes = executeBashScript(args[0], args.slice(1), next, false);
      stdout = scriptRes.stdout;
      stderr = scriptRes.stderr;
      return {
        output: stdout,
        error: stderr || undefined,
        nextState: scriptRes.nextState,
      };
    }

    case 'which': {
      const map: Record<string, string> = {
        ls: '/bin/ls',
        bash: '/bin/bash',
        passwd: '/bin/passwd',
        grep: '/usr/bin/grep',
        find: '/usr/bin/find',
        tar: '/usr/bin/tar',
        python3: '/usr/bin/python3',
      };
      const out: string[] = [];
      for (const a of args) {
        if (map[a]) out.push(map[a]);
        else stderr += `which: no ${a} in (${next.env.PATH})\n`;
      }
      stdout = out.join('\n');
      break;
    }

    case 'whereis': {
      const targets = args.filter((a) => !a.startsWith('-'));
      const out: string[] = [];
      for (const t of targets) {
        if (t === '*') continue;
        out.push(`${t}: /usr/bin/${t} /usr/share/man/man1/${t}.1.gz`);
      }
      stdout = out.join('\n');
      break;
    }

    case 'locate': {
      const pat = args[0] || '';
      const all: Array<{ path: string; node: VfsNode }> = [];
      collectFindResults(next, '/', next.root, '/', all);
      stdout = all
        .filter((x) => x.path.includes(pat))
        .map((x) => x.path)
        .join('\n');
      break;
    }

    case 'find': {
      let startPath = '.';
      let exprStart = 0;
      if (args.length > 0 && !args[0].startsWith('-') && args[0] !== '(' && args[0] !== '\\(') {
        startPath = args[0];
        exprStart = 1;
      }
      const startNode = getNodeAtPath(next, startPath);
      if (!startNode) {
        if (!suppressStderr) stderr = `find: '${startPath}': Aucun fichier ou dossier de ce type`;
        break;
      }
      const all: Array<{ path: string; node: VfsNode }> = [];
      collectFindResults(next, startPath, startNode, startPath === '/' ? '/' : startPath, all);

      // Parse find options simply & cleanly
      const expr = args.slice(exprStart);
      let namePats: string[] = [];
      let orPats: string[] = [];
      let typeFilter = '';
      let userFilter = '';
      let sizeFilter = '';
      let deleteAction = false;
      let execIdx = expr.indexOf('-exec');

      for (let i = 0; i < (execIdx >= 0 ? execIdx : expr.length); i++) {
        const tok = expr[i];
        if ((tok === '-name' || tok === '-iname') && expr[i + 1]) {
          const p = expr[++i];
          if (i >= 2 && expr[i - 2] === '-o') orPats.push(p);
          else namePats.push(p);
        } else if (tok === '-type' && expr[i + 1]) {
          typeFilter = expr[++i];
        } else if (tok === '-user' && expr[i + 1]) {
          userFilter = expr[++i];
        } else if (tok === '-size' && expr[i + 1]) {
          sizeFilter = expr[++i];
        } else if (tok === '-delete') {
          deleteAction = true;
        }
      }

      const matched = all.filter(({ node }) => {
        if (typeFilter) {
          const tMap: Record<string, NodeType> = { f: 'file', d: 'dir', l: 'symlink', b: 'block', c: 'char' };
          if (node.type !== tMap[typeFilter]) return false;
        }
        if (userFilter && node.owner !== userFilter) return false;
        if (sizeFilter) {
          const num = parseInt(sizeFilter.replace(/[^\d]/g, ''), 10) || 0;
          const unit = sizeFilter.endsWith('k') ? 1024 : sizeFilter.endsWith('M') ? 1048576 : 512;
          const threshold = num * unit;
          if (sizeFilter.startsWith('+') && node.size <= threshold) return false;
          if (sizeFilter.startsWith('-') && node.size >= threshold) return false;
        }
        if (namePats.length > 0 || orPats.length > 0) {
          const andMatch = namePats.every((p) => globToRegex(p).test(node.name));
          const orMatch = orPats.some((p) => globToRegex(p).test(node.name));
          if (orPats.length > 0) {
            if (!andMatch && !orMatch) return false;
          } else if (!andMatch) {
            return false;
          }
        }
        return true;
      });

      if (deleteAction) {
        for (const item of matched) {
          if (item.node !== next.root) {
            const { parent, name } = getParentAndName(next, item.path);
            if (!parent?.children?.[name]) continue;
            if (!canAccessNode(next, parent, 'w')) {
              stderr += `find: impossible de supprimer '${item.path}': Permission non accordée (simple utilisateur « ${next.currentUser} »)\n`;
            } else if ((parent.mode & 0o1000) !== 0 && !isRoot && item.node.owner !== next.currentUser && parent.owner !== next.currentUser) {
              stderr += `find: impossible de supprimer '${item.path}': Opération non permise (Sticky Bit)\n`;
            } else {
              delete parent.children[name];
            }
          }
        }
      } else if (execIdx >= 0) {
        const execCmdTokens = expr.slice(execIdx + 1).filter((t) => t !== ';' && t !== '\\;');
        for (const item of matched) {
          const built = execCmdTokens.map((t) => t.replace(/\{\}/g, item.path)).join(' ');
          const res = executeSingleCommand(built, next);
          Object.assign(next, res.nextState);
          if (res.output) stdout += res.output + '\n';
        }
        stdout = stdout.trimEnd();
      } else {
        stdout = matched.map((m) => m.path).join('\n');
      }
      break;
    }

    case 'man': {
      const topic = args.filter((a) => !/^\d+$/.test(a))[0];
      if (!topic) {
        stderr = 'Quelle page de manuel voulez-vous ? (ex: man ls, man useradd)';
      } else if (MAN_PAGES[topic]) {
        stdout = MAN_PAGES[topic];
      } else {
        stdout = `${topic.toUpperCase()}(1) — Manuel GNU/Linux\nCommande standard du système GNU/Linux. Utilisez --help ou consultez l'Atlas des commandes LinuxLab.`;
      }
      break;
    }

    case 'whatis':
    case 'apropos': {
      const kw = (args[0] || '').toLowerCase();
      const db = [
        'pwd (1) - afficher le nom du répertoire courant (pwd)',
        'ls (1) - afficher le contenu d\'un répertoire',
        'cp (1) - copier des fichiers et des répertoires',
        'mv (1) - déplacer ou renommer des fichiers',
        'rm (1) - effacer des fichiers ou des répertoires',
        'mkdir (1) - créer des répertoires',
        'rmdir (1) - supprimer des répertoires vides',
        'ln (1) - créer des liens entre fichiers',
        'find (1) - rechercher des fichiers dans une hiérarchie',
        'grep (1) - rechercher un motif dans des fichiers',
        'chmod (1) - modifier les droits d\'accès',
        'chown (1) - modifier le propriétaire et le groupe',
        'useradd (8) - créer un nouvel utilisateur',
        'usermod (8) - modifier un compte utilisateur',
        'userdel (8) - supprimer un compte utilisateur',
        'groupadd (8) - créer un nouveau groupe',
        'passwd (1) - modifier le mot de passe d\'un utilisateur',
        'ncal (1) - afficher un calendrier',
        'cal (1) - afficher un calendrier',
        'echo (1) - afficher une ligne de texte',
        'date (1) - afficher ou configurer la date et l\'heure',
        'who (1) - afficher qui est connecté',
        'whoami (1) - afficher l\'identifiant utilisateur courant',
        'head (1) - afficher le début des fichiers',
        'tail (1) - afficher la fin des fichiers',
        'wc (1) - compter lignes, mots et octets',
        'sort (1) - trier des lignes de texte',
        'cut (1) - supprimer des sections de chaque ligne',
        'tar (1) - utilitaire d\'archivage',
        'systemctl (1) - contrôler le gestionnaire systemd',
        'file (1) - déterminer le type d\'un fichier',
      ];
      stdout = db.filter((l) => !kw || l.toLowerCase().includes(kw)).join('\n');
      break;
    }

    case 'tar': {
      const flags = args.find((a) => a.startsWith('-')) || '';
      const cleanArgs = args.filter((a) => !a.startsWith('-'));
      const isCreate = flags.includes('c');
      const isExtract = flags.includes('x');
      const isList = flags.includes('t');
      const isGzip = flags.includes('z');
      const isVerbose = flags.includes('v');

      if (isCreate && cleanArgs.length >= 2) {
        const [archiveName, ...sources] = cleanArgs;
        const { parent, name } = getParentAndName(next, archiveName);
        if (!parent || parent.type !== 'dir' || !parent.children) {
          stderr = `tar: ${archiveName}: Impossible de créer l'archive: Aucun fichier ou dossier de ce type`;
          break;
        }
        if (!canAccessNode(next, parent, 'w')) {
          stderr = rootRequiredMsg(next.currentUser, 'tar', `écriture impossible dans ${archiveName}`);
          break;
        }
        const payload: Record<string, VfsNode> = {};
        const logs: string[] = [];
        for (const s of sources) {
          const n = getNodeAtPath(next, s);
          if (!n) {
            stderr += `tar: ${s}: stat impossible: Aucun fichier ou dossier de ce type\n`;
          } else if (!canAccessNode(next, n, 'r')) {
            stderr += `tar: ${s}: lecture impossible: Permission non accordée\n`;
          } else {
            payload[n.name] = cloneNode(n);
            if (isVerbose) logs.push(n.name);
          }
        }
        const serialized = JSON.stringify({ gzip: isGzip, entries: payload });
        parent.children[name] = makeFile(name, serialized, next.currentUser, next.currentUser, 0o644, next.nextInode++);
        stdout = logs.join('\n');
      } else if ((isList || isExtract) && cleanArgs.length >= 1) {
        const archiveNode = getNodeAtPath(next, cleanArgs[0]);
        if (!archiveNode) {
          stderr = `tar: ${cleanArgs[0]}: Impossible d'ouvrir: Aucun fichier ou dossier de ce type`;
        } else if (!canAccessNode(next, archiveNode, 'r')) {
          stderr = `tar: ${cleanArgs[0]}: Permission non accordée`;
        } else {
          try {
            const parsed = JSON.parse(archiveNode.content || '{}') as { entries?: Record<string, VfsNode> };
            const entries = parsed.entries || {};
            if (isList) {
              stdout = Object.keys(entries).join('\n');
            } else {
              const cwdNode = getNodeAtPath(next, next.cwd);
              if (!cwdNode || !cwdNode.children) {
                stderr = `tar: impossible d'extraire dans ${next.cwd}`;
              } else if (!canAccessNode(next, cwdNode, 'w')) {
                stderr = rootRequiredMsg(next.currentUser, 'tar', `extraction refusée dans ${next.cwd}`);
              } else {
                const logs: string[] = [];
                for (const [k, v] of Object.entries(entries)) {
                  cwdNode.children[k] = cloneNode(v);
                  if (isVerbose) logs.push(k);
                }
                stdout = logs.join('\n');
              }
            }
          } catch {
            stdout = `${cleanArgs[0]} (archive)`;
          }
        }
      } else {
        stderr = 'tar: syntaxe attendue ex: tar -cvf archive.tar dossier/ ou tar -xzvf archive.tar.gz';
      }
      break;
    }

    case 'gzip': {
      const f = args.find((a) => !a.startsWith('-'));
      if (!f) {
        stderr = 'gzip: nom de fichier manquant';
        break;
      }
      const { parent, name } = getParentAndName(next, f);
      const node = parent?.children?.[name];
      if (!node || !parent?.children) {
        stderr = `gzip: ${f}: Aucun fichier ou dossier de ce type`;
      } else if (!canAccessNode(next, parent, 'w')) {
        stderr = rootRequiredMsg(next.currentUser, 'gzip', `modification impossible sur ${f}`);
      } else {
        const gzName = `${name}.gz`;
        node.name = gzName;
        parent.children[gzName] = node;
        delete parent.children[name];
      }
      break;
    }

    case 'gunzip': {
      const f = args.find((a) => !a.startsWith('-'));
      if (!f) {
        stderr = 'gunzip: nom de fichier manquant';
        break;
      }
      const { parent, name } = getParentAndName(next, f);
      const node = parent?.children?.[name];
      if (!node || !parent?.children) {
        stderr = `gunzip: ${f}: Aucun fichier ou dossier de ce type`;
      } else if (!canAccessNode(next, parent, 'w')) {
        stderr = rootRequiredMsg(next.currentUser, 'gunzip', `modification impossible sur ${f}`);
      } else {
        const outName = name.endsWith('.gz') ? name.slice(0, -3) : name;
        node.name = outName;
        parent.children[outName] = node;
        delete parent.children[name];
      }
      break;
    }

    case 'history':
      stdout = next.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n');
      break;

    case 'systemctl': {
      const action = args[0];
      const service = args[1] || 'ssh.service';
      if (action && ['start', 'stop', 'restart', 'reload', 'enable', 'disable'].includes(action)) {
        if (!isRoot) {
          stderr = rootRequiredMsg(next.currentUser, 'systemctl', `${action} ${service}`);
        } else {
          stdout = `[OK] systemctl ${action} ${service} exécuté avec succès (root).`;
        }
      } else {
        stdout = `UNIT                        LOAD   ACTIVE SUB     DESCRIPTION
ssh.service                 loaded active running OpenBSD Secure Shell server
rsyslog.service             loaded active running System Logging Service
cron.service                loaded active running Regular background program processing`;
      }
      break;
    }

    case 'service': {
      const svc = args[0];
      const action = args[1];
      if (action && action !== 'status') {
        if (!isRoot) {
          stderr = rootRequiredMsg(next.currentUser, 'service', `contrôle du service ${svc || ''}`);
        } else {
          stdout = `[OK] Service ${svc || 'ssh'} : action « ${action} » effectuée (root).`;
        }
      } else {
        stdout = ` [ + ]  ssh\n [ + ]  rsyslog\n [ + ]  cron`;
      }
      break;
    }

    case 'reboot':
    case 'shutdown':
    case 'halt':
    case 'poweroff':
    case 'init':
    case 'mkfs':
    case 'visudo':
    case 'updatedb':
    case 'apt':
    case 'apt-get':
    case 'dpkg': {
      if (!isRoot) {
        stderr = rootRequiredMsg(next.currentUser, cmd, 'administration système réservée à root');
      } else if (cmd === 'visudo') {
        stdout = `# /etc/sudoers\nroot    ALL=(ALL:ALL) ALL\n%sudo   ALL=(ALL:ALL) ALL\n# (Consulté en mode root)`;
      } else if (cmd === 'updatedb') {
        stdout = '[OK] Base de données locate mise à jour (root).';
      } else {
        stdout = `[OK] Commande d'administration « ${cmd} ${args.join(' ')} » exécutée avec les privilèges root (#).`;
      }
      break;
    }

    case 'ssh':
      stdout = `Connexion simulée à ${args[0] || 'serveur'} : Authentification SSH réussie (port 22).`;
      break;

    case 'help':
      stdout = `Commandes disponibles dans LinuxLab :
Navigation & Fichiers : ls, cd, pwd, tree, mkdir, rmdir, touch, cat, head, tail, more, less, cp, mv, rm, ln, stat
Recherche & Texte     : find, grep, locate, which, whereis, wc, sort, uniq, cut, echo
Scripts & Shell       : bash, sh, ./script.sh, VAR=val, export, redirections (>, >>, 2>, 2>&1), tâches (&)
Droits & Utilisateurs : chmod, chown, chgrp, umask, id, groups, whoami, who, lslogins, useradd, adduser, userdel, deluser, usermod, groupadd, addgroup, groupdel, delgroup, groupmod, passwd, su, sudo
Système & Processus   : ps, pstree, kill (-9/-15/-19/-18/-l), sleep, crontab, uname, lscpu, lsmem, lsblk, lsusb, lspci, df, fdisk, mount, umount, systemctl, service, reboot, shutdown, init, visudo, updatedb
Archives & Outils     : tar, gzip, gunzip, man, whatis, apropos, cal, ncal, date, history, clear, exit

Super-utilisateur (root) :
  - Tapez 'su -' (mot de passe : root) pour devenir root (#) et administrer le système.
  - Ou tapez 'sudo <commande>' (mot de passe : etudiant) pour exécuter une commande en tant que root.
  - Sans privilèges root, les commandes système et modifications protégées sont refusées aux simples utilisateurs.
  - Tapez 'exit' pour quitter la session root.`;
      break;

    default: {
      if (cmd.startsWith('./') || cmd.startsWith('/')) {
        const scriptRes = executeBashScript(cmd, args, next, true);
        return {
          output: scriptRes.stdout,
          error: scriptRes.stderr || undefined,
          nextState: scriptRes.nextState,
        };
      }
      stderr = `bash: ${cmd}: commande introuvable (tapez 'help' pour la liste des commandes)`;
    }
  }

  if (suppressStderr) stderr = '';

  if (mergeStderrToStdout && stderr) {
    stdout = [stdout, stderr.trimEnd()].filter(Boolean).join('\n');
    stderr = '';
  }

  if (stderrTarget) {
    const { parent, name } = getParentAndName(next, stderrTarget);
    if (parent && parent.type === 'dir' && parent.children) {
      const existingNode = parent.children[name];
      const errToWrite = stderr ? stderr.trimEnd() + '\n' : '';
      if (existingNode && existingNode.type === 'file') {
        if (canAccessNode(next, existingNode, 'w')) {
          existingNode.content = stderrAppend ? (existingNode.content || '') + errToWrite : errToWrite;
          existingNode.size = existingNode.content.length;
          stderr = '';
        }
      } else if (canAccessNode(next, parent, 'w')) {
        parent.children[name] = makeFile(
          name,
          errToWrite,
          next.currentUser,
          next.currentUser,
          0o666 & ~next.umask,
          next.nextInode++
        );
        stderr = '';
      }
    }
  }

  // Handle redirection > or >>
  if (redirectTarget) {
    const { parent, name } = getParentAndName(next, redirectTarget);
    if (parent && parent.type === 'dir' && parent.children) {
      const existing = parent.children[name];
      const textToWrite = stdout ? stdout + '\n' : '';
      if (existing && existing.type === 'file') {
        if (!canAccessNode(next, existing, 'w')) {
          stderr = `bash: ${redirectTarget}: ${permDeniedHint(next, existing)}`;
        } else {
          existing.content = redirectAppend ? (existing.content || '') + textToWrite : textToWrite;
          existing.size = existing.content.length;
        }
      } else if (!canAccessNode(next, parent, 'w')) {
        stderr = `bash: ${redirectTarget}: ${permDeniedHint(next, parent)}`;
      } else {
        parent.children[name] = makeFile(
          name,
          textToWrite,
          next.currentUser,
          next.currentUser,
          0o666 & ~next.umask,
          next.nextInode++
        );
      }
      stdout = '';
    }
  }

  return {
    output: stdout,
    error: stderr.trimEnd() || undefined,
    clear,
    exit,
    nextState: next,
  };
}

export function cancelPendingAuth(state: VfsState): CommandResult {
  const next = cloneVfs(state);
  next.pendingAuth = null;
  return {
    output: '^C',
    nextState: next,
  };
}

interface VfsNodeSnapshot {
  type: NodeType;
  mode: number;
  owner: string;
  group: string;
  content?: string;
  target?: string;
}

function collectVfsSnapshot(
  node: VfsNode,
  currentPath = '',
  out = new Map<string, VfsNodeSnapshot>()
): Map<string, VfsNodeSnapshot> {
  const fullPath = currentPath || '/';
  out.set(fullPath, {
    type: node.type,
    mode: node.mode,
    owner: node.owner,
    group: node.group,
    content: node.content,
    target: node.target,
  });
  if (node.type === 'dir' && node.children) {
    for (const child of Object.values(node.children)) {
      const childPath = currentPath === '' ? `/${child.name}` : `${currentPath}/${child.name}`;
      collectVfsSnapshot(child, childPath, out);
    }
  }
  return out;
}

function recordVfsChanges(
  beforeSnap: Map<string, VfsNodeSnapshot>,
  afterState: VfsState
): void {
  const afterSnap = collectVfsSnapshot(afterState.root);
  const nowLabel = new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const changes: ModifiedFileRecord[] = [];

  for (const [path, afterMeta] of afterSnap.entries()) {
    if (path === '/') continue;
    const beforeMeta = beforeSnap.get(path);
    if (!beforeMeta) {
      changes.push({ path, action: 'créé', at: nowLabel });
    } else if (
      beforeMeta.content !== afterMeta.content ||
      beforeMeta.target !== afterMeta.target ||
      beforeMeta.type !== afterMeta.type
    ) {
      changes.push({ path, action: 'modifié', at: nowLabel });
    } else if (
      beforeMeta.mode !== afterMeta.mode ||
      beforeMeta.owner !== afterMeta.owner ||
      beforeMeta.group !== afterMeta.group
    ) {
      changes.push({ path, action: 'droits', at: nowLabel });
    }
  }

  for (const [path] of beforeSnap.entries()) {
    if (path === '/') continue;
    if (!afterSnap.has(path)) {
      changes.push({ path, action: 'supprimé', at: nowLabel });
    }
  }

  if (changes.length === 0) return;

  const existing = afterState.recentModifiedFiles || [];
  const changedPaths = new Set(changes.map((c) => c.path));
  const merged = [
    ...changes.reverse(),
    ...existing.filter((item) => !changedPaths.has(item.path)),
  ];
  afterState.recentModifiedFiles = merged.slice(0, 15);
}

export function executeCommandLine(rawInput: string, state: VfsState): CommandResult {
  const baseState = cloneVfs(state);
  const beforeSnap = collectVfsSnapshot(baseState.root);

  // Handle interactive password challenge before shell parsing or history recording
  if (baseState.pendingAuth) {
    const auth = baseState.pendingAuth;
    const password = rawInput.replace(/[\r\n]+$/g, '');

    if (auth.kind === 'su') {
      baseState.pendingAuth = null;
      const expected = baseState.userPasswords[auth.targetUser];
      const targetObj = baseState.users.find((u) => u.username === auth.targetUser);
      if (!targetObj || expected === undefined || password !== expected) {
        return {
          output: '',
          error: 'su: Échec d’authentification',
          nextState: baseState,
        };
      }
      switchUserSession(baseState, targetObj, Boolean(auth.loginShell));
      return {
        output: `Authentification réussie. Session basculée vers ${targetObj.username} (${targetObj.uid === 0 ? '# privilèges super-utilisateur root' : '$ utilisateur standard'}).`,
        nextState: baseState,
      };
    }

    if (auth.kind === 'sudo') {
      baseState.pendingAuth = null;
      const expected = baseState.userPasswords[auth.targetUser];
      if (expected === undefined || password !== expected) {
        return {
          output: '',
          error: 'sudo: Mot de passe incorrect. Authentification refusée.',
          nextState: baseState,
        };
      }
      baseState.sudoAuthenticated = true;
      if (auth.pendingCommand === '__ROOT_SHELL__') {
        const rootUser = baseState.users.find((u) => u.username === 'root')!;
        switchUserSession(baseState, rootUser, Boolean(auth.loginShell));
        return {
          output: `Session super-utilisateur root activée (#). Tapez 'exit' pour revenir à ${auth.targetUser}.`,
          nextState: baseState,
        };
      }
      if (auth.pendingCommand) {
        const savedUser = baseState.currentUser;
        const savedEnvUser = baseState.env.USER;
        const savedHome = baseState.env.HOME;
        const savedPs1 = baseState.env.PS1;
        baseState.currentUser = 'root';
        baseState.env.USER = 'root';
        const res = executeSingleCommand(auth.pendingCommand, baseState);
        const after = res.nextState;
        if (!auth.pendingCommand.startsWith('su ') && auth.pendingCommand !== 'su') {
          after.currentUser = savedUser;
          after.env.USER = savedEnvUser;
          after.env.HOME = savedHome;
          after.env.PS1 = savedPs1;
        }
        recordVfsChanges(beforeSnap, after);
        return {
          output: res.output,
          error: res.error,
          clear: res.clear,
          exit: res.exit,
          nextState: after,
        };
      }
      return { output: '', nextState: baseState };
    }

    if (auth.kind === 'passwd_new') {
      if (!password) {
        baseState.pendingAuth = null;
        return {
          output: '',
          error: 'passwd: Aucun mot de passe fourni — modification annulée.',
          nextState: baseState,
        };
      }
      baseState.pendingAuth = {
        kind: 'passwd_confirm',
        targetUser: auth.targetUser,
        tempPassword: password,
        prompt: `Retapez le nouveau mot de passe pour ${auth.targetUser} : `,
      };
      return { output: '', nextState: baseState };
    }

    if (auth.kind === 'passwd_confirm') {
      baseState.pendingAuth = null;
      if (password !== auth.tempPassword) {
        return {
          output: '',
          error: 'passwd: Désolé, les mots de passe ne correspondent pas.',
          nextState: baseState,
        };
      }
      const u = baseState.users.find((x) => x.username === auth.targetUser);
      if (u) {
        u.passwordState = 'x';
        u.passwordHash = '$6$rounds=5000$updatedHash';
        baseState.userPasswords[auth.targetUser] = password;
        syncSystemFiles(baseState);
        recordVfsChanges(beforeSnap, baseState);
      }
      return {
        output: `passwd: mot de passe mis à jour avec succès pour ${auth.targetUser}.`,
        nextState: baseState,
      };
    }
  }

  let input = rawInput.trim();
  if (!input) return { output: '', nextState: baseState };

  if (input === '!!') {
    const prev = baseState.history[baseState.history.length - 1];
    if (!prev) {
      return { output: '', error: 'bash: !! : historique vide', nextState: baseState };
    }
    input = prev;
  } else if (/^!\d+$/.test(input)) {
    const idx = parseInt(input.slice(1), 10) - 1;
    const prev = baseState.history[idx];
    if (!prev) {
      return { output: '', error: `bash: ${input} : événement introuvable`, nextState: baseState };
    }
    input = prev;
  }

  if (baseState.history[baseState.history.length - 1] !== input) {
    baseState.history.push(input);
  }

  // Support background job operator `&` at end of command line (excluding `&&` and `2>&1`)
  const bgMatch = input.match(/^(.*?)(?:^|\s)&$/);
  if (bgMatch && !input.endsWith('&&') && !input.endsWith('2>&1')) {
    const bgCmd = bgMatch[1].trim();
    if (bgCmd) {
      const maxPid = Math.max(1000, ...baseState.processes.map((p) => p.pid));
      const newPid = maxPid + 1;
      const shellProc = baseState.processes.find(
        (p) => p.command === '-bash' || p.command === 'bash'
      );
      const now = new Date();
      const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      baseState.processes.push({
        user: baseState.currentUser,
        pid: newPid,
        ppid: shellProc?.pid ?? 1,
        cpu: '0.1',
        mem: '0.2',
        vsz: 18420,
        rss: 2460,
        tty: 'pts/0',
        stat: 'S',
        start: startTime,
        time: '0:00',
        command: bgCmd,
      });
      return {
        output: `[1] ${newPid}  (${bgCmd} en arrière-plan)`,
        nextState: baseState,
      };
    }
  }

  // Split by ; first
  const seqParts = splitTopLevel(input, ';');
  let curState = baseState;
  const outputs: string[] = [];
  const errors: string[] = [];
  let clearFlag = false;
  let exitFlag = false;

  for (const seq of seqParts) {
    const andParts = splitTopLevel(seq, '&&');
    for (const andSeg of andParts) {
      const pipeParts = splitTopLevel(andSeg, '|');
      let pipeStdin: string | undefined = undefined;
      let segmentFailed = false;

      for (const pSeg of pipeParts) {
        const res = executeSingleCommand(pSeg, curState, pipeStdin);
        curState = res.nextState;
        if (res.clear) clearFlag = true;
        if (res.exit) exitFlag = true;
        if (res.error) {
          errors.push(res.error);
          segmentFailed = true;
        }
        pipeStdin = res.output;
        if (curState.pendingAuth) break;
      }

      if (pipeStdin) outputs.push(pipeStdin);
      if (segmentFailed || curState.pendingAuth) break;
    }
    if (curState.pendingAuth) break;
  }

  recordVfsChanges(beforeSnap, curState);

  return {
    output: outputs.filter(Boolean).join('\n'),
    error: errors.filter(Boolean).join('\n') || undefined,
    clear: clearFlag,
    exit: exitFlag,
    nextState: curState,
  };
}

export function getAutocompleteSuggestions(input: string, state: VfsState): string[] {
  const parts = input.split(/\s+/);
  const last = parts[parts.length - 1] ?? '';

  if (parts.length <= 1) {
    const cmds = [
      'ls', 'cd', 'pwd', 'tree', 'mkdir', 'rmdir', 'touch', 'cat', 'head', 'tail',
      'more', 'less', 'cp', 'mv', 'rm', 'ln', 'stat', 'find', 'grep', 'locate',
      'which', 'whereis', 'wc', 'sort', 'uniq', 'cut', 'echo', 'bash', 'sh',
      'chmod', 'chown', 'chgrp', 'umask', 'id', 'groups', 'whoami', 'who', 'lslogins',
      'useradd', 'adduser', 'userdel', 'deluser', 'usermod', 'groupadd', 'addgroup',
      'groupdel', 'delgroup', 'groupmod', 'passwd', 'su', 'sudo', 'ps', 'pstree',
      'kill', 'sleep', 'crontab', 'uname', 'lscpu', 'lsmem', 'lsblk', 'lsusb', 'lspci',
      'df', 'fdisk', 'mount', 'umount', 'systemctl', 'service', 'reboot', 'shutdown',
      'visudo', 'updatedb', 'tar', 'gzip', 'gunzip', 'man', 'whatis', 'apropos',
      'cal', 'ncal', 'date', 'history', 'export', 'clear', 'exit', 'help',
    ];
    return cmds.filter((c) => c.startsWith(last));
  }

  const slashIdx = last.lastIndexOf('/');
  const dirPath = slashIdx >= 0 ? last.slice(0, slashIdx) || '/' : '.';
  const prefix = slashIdx >= 0 ? last.slice(slashIdx + 1) : last;
  const dirNode = getNodeAtPath(state, dirPath);
  if (!dirNode || dirNode.type !== 'dir' || !dirNode.children) return [];
  return Object.keys(dirNode.children)
    .filter((name) => name.startsWith(prefix))
    .map((name) => (slashIdx >= 0 ? `${dirPath === '/' ? '' : dirPath}/${name}` : name));
}

export function ensureUbuntuUserFolders(state: VfsState): VfsState {
  const etudiant = getNodeAtPath(state, '/home/etudiant', false);
  if (!etudiant || etudiant.type !== 'dir' || !etudiant.children) return state;

  const neededFolders = ['Bureau', 'Documents', 'Téléchargements', 'Images', 'Musique', 'Vidéos'];
  let changed = false;
  let nextInode = state.nextInode || 1200;

  for (const folder of neededFolders) {
    if (!etudiant.children[folder]) {
      changed = true;
    }
  }
  const hasTrash = Boolean(
    etudiant.children['.local']?.children?.['share']?.children?.['Trash']?.children?.['files']
  );
  if (!hasTrash) changed = true;

  if (!changed) return state;

  const nextState = cloneVfs(state);
  const homeNode = getNodeAtPath(nextState, '/home/etudiant', false);
  if (!homeNode || homeNode.type !== 'dir' || !homeNode.children) return state;

  const freshDefaults = createInitialVfs();
  const freshHome = getNodeAtPath(freshDefaults, '/home/etudiant', false);

  for (const folder of neededFolders) {
    if (!homeNode.children[folder]) {
      const template = freshHome?.children?.[folder];
      homeNode.children[folder] = template
        ? cloneNode(template)
        : makeDir(folder, 'etudiant', 'etudiant', 0o755, ++nextInode);
    }
  }

  if (!homeNode.children['.local']) {
    homeNode.children['.local'] = makeDir('.local', 'etudiant', 'etudiant', 0o755, ++nextInode);
  }
  const localNode = homeNode.children['.local'];
  if (!localNode.children) localNode.children = {};
  if (!localNode.children['share']) {
    localNode.children['share'] = makeDir('share', 'etudiant', 'etudiant', 0o755, ++nextInode);
  }
  const shareNode = localNode.children['share'];
  if (!shareNode.children) shareNode.children = {};
  if (!shareNode.children['Trash']) {
    shareNode.children['Trash'] = makeDir('Trash', 'etudiant', 'etudiant', 0o700, ++nextInode);
  }
  const trashNode = shareNode.children['Trash'];
  if (!trashNode.children) trashNode.children = {};
  if (!trashNode.children['files']) {
    trashNode.children['files'] = makeDir('files', 'etudiant', 'etudiant', 0o700, ++nextInode);
  }
  if (!trashNode.children['info']) {
    trashNode.children['info'] = makeDir('info', 'etudiant', 'etudiant', 0o700, ++nextInode);
  }
  if (!trashNode.children['manifest.json']) {
    trashNode.children['manifest.json'] = makeFile('manifest.json', '[]', 'etudiant', 'etudiant', 0o600, ++nextInode);
  }

  nextState.nextInode = Math.max(nextState.nextInode, nextInode + 5);
  return nextState;
}
