import { getNodeAtPath, type VfsState } from '@/lib/linux/vfs';

export interface DuelCommandItem {
  id: string;
  command: string;
  description: string;
  category: string;
}

export const DUEL_COMMAND_POOL: DuelCommandItem[] = [
  {
    id: 'pwd',
    command: 'pwd',
    description: 'Afficher le chemin absolu du répertoire courant',
    category: 'Navigation',
  },
  {
    id: 'ls-la',
    command: 'ls -la',
    description: 'Lister tous les fichiers (y compris cachés) avec droits et inodes',
    category: 'Navigation',
  },
  {
    id: 'mkdir-p',
    command: 'mkdir -p projet/src',
    description: 'Créer l’arborescence projet/src en une seule commande',
    category: 'Arborescence',
  },
  {
    id: 'chmod-755',
    command: 'chmod 755 script.sh',
    description: 'Attribuer rwx au propriétaire et r-x au groupe et aux autres',
    category: 'Permissions',
  },
  {
    id: 'chmod-gu',
    command: 'chmod g=u notes.txt',
    description: 'Copier les permissions du propriétaire vers le groupe',
    category: 'Permissions',
  },
  {
    id: 'head-10',
    command: 'head -n 10 ~/Desktop/tuto.txt',
    description: 'Afficher les 10 premières lignes de ~/Desktop/tuto.txt',
    category: 'Filtres texte',
  },
  {
    id: 'tail-5',
    command: 'tail -n 5 /etc/passwd',
    description: 'Afficher les 5 dernières lignes du fichier /etc/passwd',
    category: 'Utilisateurs',
  },
  {
    id: 'grep-n',
    command: 'grep -n Dakar ~/carnet-adresse',
    description: 'Rechercher Dakar avec numéros de ligne dans ~/carnet-adresse',
    category: 'Recherche',
  },
  {
    id: 'find-dev',
    command: 'find /dev -type c | wc -l',
    description: 'Compter les périphériques caractère dans /dev',
    category: 'Recherche',
  },
  {
    id: 'tar-cvf',
    command: 'tar -cvf save.tar ~/globbing',
    description: 'Créer l’archive save.tar à partir du dossier ~/globbing',
    category: 'Archivage',
  },
  {
    id: 'usermod-ag',
    command: 'usermod -aG group1 user2',
    description: 'Ajouter user2 au groupe secondaire group1',
    category: 'Admin Root',
  },
  {
    id: 'groupadd',
    command: 'groupadd equipe_dev',
    description: 'Créer un nouveau groupe nommé equipe_dev',
    category: 'Admin Root',
  },
  {
    id: 'wc-l',
    command: 'wc -l /etc/passwd',
    description: 'Compter le nombre total de lignes de /etc/passwd',
    category: 'Filtres texte',
  },
  {
    id: 'ln-s',
    command: 'ln -s rapport.txt lien_sym',
    description: 'Créer un lien symbolique lien_sym pointant vers rapport.txt',
    category: 'Liens & Inodes',
  },
  {
    id: 'ps-aux',
    command: 'ps aux',
    description: 'Lister tous les processus actifs du système',
    category: 'Processus',
  },
  {
    id: 'sort-r',
    command: 'sort -r ~/carnet-adresse',
    description: 'Trier ~/carnet-adresse par ordre alphabétique inverse',
    category: 'Filtres texte',
  },
  {
    id: 'umask-027',
    command: 'umask 027',
    description: 'Définir le masque par défaut à 027',
    category: 'Permissions',
  },
  {
    id: 'stat-test',
    command: 'stat ~/test.txt',
    description: 'Afficher l’inode, la taille et les droits octaux de ~/test.txt',
    category: 'Liens & Inodes',
  },
  {
    id: 'cp-r',
    command: 'cp -r rep1 rep2',
    description: 'Copier récursivement le dossier rep1 dans rep2',
    category: 'Arborescence',
  },
  {
    id: 'cut-passwd',
    command: 'cut -d: -f1,7 /etc/passwd',
    description: 'Extraire les colonnes login et shell de /etc/passwd',
    category: 'Filtres texte',
  },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickDuelCommands(seed: number, count = 5): DuelCommandItem[] {
  const rng = mulberry32(seed);
  const pool = [...DUEL_COMMAND_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function normalizeDuelInput(val: string): string {
  return val.trim().replace(/\s+/g, ' ');
}

export type CompetitionTheme = 'toutes' | 'roles_commandes' | 'fichiers_dossiers';

export type CompetitionQuestionKind = 'command_role' | 'how_to';

export interface CompetitionQuestion {
  id: string;
  kind: CompetitionQuestionKind;
  theme: Exclude<CompetitionTheme, 'toutes'>;
  category: string;
  question: string;
  commandSnippet?: string;
  choices: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export const COMPETITION_QUESTION_POOL: CompetitionQuestion[] = [
  // --- Comment faire pour créer un fichier ou un dossier / gérer l'arborescence ---
  {
    id: 'q-touch-file',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Création de fichier',
    question: 'Comment faire pour créer rapidement un fichier vide nommé « notes.txt » dans le répertoire courant ?',
    choices: [
      'touch notes.txt',
      'mkdir notes.txt',
      'cd notes.txt',
      'rmdir notes.txt',
    ],
    correctIndex: 0,
    explanation: 'La commande touch crée un fichier vide s’il n’existe pas encore, ou met à jour sa date de modification.',
  },
  {
    id: 'q-mkdir-folder',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Création de dossier',
    question: 'Comment faire pour créer un nouveau dossier nommé « projets » ?',
    choices: [
      'mkdir projets',
      'touch projets',
      'newdir projets',
      'mkfile projets',
    ],
    correctIndex: 0,
    explanation: 'mkdir (make directory) crée un ou plusieurs nouveaux répertoires.',
  },
  {
    id: 'q-mkdir-p-nested',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Création de dossier',
    question: 'Comment faire pour créer d’un seul coup l’arborescence « app/src/utils » même si « app » et « src » n’existent pas encore ?',
    choices: [
      'mkdir -p app/src/utils',
      'touch -p app/src/utils',
      'mkdir -f app/src/utils',
      'cp -r app/src/utils',
    ],
    correctIndex: 0,
    explanation: 'L’option -p de mkdir crée automatiquement tous les répertoires parents manquants sans erreur.',
  },
  {
    id: 'q-echo-redirect-file',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Création de fichier',
    question: 'Comment faire pour créer un fichier « bonjour.txt » contenant directement le texte « Salut Linux » ?',
    choices: [
      'echo "Salut Linux" > bonjour.txt',
      'mkdir "Salut Linux" > bonjour.txt',
      'ls "Salut Linux" bonjour.txt',
      'pwd > "Salut Linux" bonjour.txt',
    ],
    correctIndex: 0,
    explanation: 'La redirection > crée (ou remplace) le fichier cible avec la sortie de la commande echo.',
  },
  {
    id: 'q-append-file',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Édition de fichier',
    question: 'Comment faire pour ajouter une nouvelle ligne à la fin d’un fichier existant sans écraser son contenu ?',
    choices: [
      'echo "ligne 2" >> journal.txt',
      'echo "ligne 2" > journal.txt',
      'touch "ligne 2" journal.txt',
      'rm "ligne 2" >> journal.txt',
    ],
    correctIndex: 0,
    explanation: 'L’opérateur >> ajoute à la fin du fichier, contrairement à > qui écrase le contenu existant.',
  },
  {
    id: 'q-cp-dir',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Copie de dossier',
    question: 'Comment faire pour copier un dossier « cours » et tout son contenu vers « cours_svg » ?',
    choices: [
      'cp -r cours cours_svg',
      'cp cours cours_svg',
      'mv -r cours cours_svg',
      'touch -r cours cours_svg',
    ],
    correctIndex: 0,
    explanation: 'L’option -r (ou -R) est obligatoire avec cp pour copier récursivement un répertoire.',
  },
  {
    id: 'q-rm-dir',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Suppression',
    question: 'Comment faire pour supprimer un dossier « brouillon » qui contient déjà plusieurs fichiers ?',
    choices: [
      'rm -r brouillon',
      'rmdir brouillon',
      'rm brouillon',
      'del -r brouillon',
    ],
    correctIndex: 0,
    explanation: 'rmdir ne supprime que les dossiers vides ; rm -r supprime le dossier et tout son contenu.',
  },
  {
    id: 'q-mv-rename',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Renommage',
    question: 'Comment faire pour renommer le fichier « brouillon.txt » en « final.txt » ?',
    choices: [
      'mv brouillon.txt final.txt',
      'cp brouillon.txt final.txt',
      'ln brouillon.txt final.txt',
      'rename -s brouillon.txt final.txt',
    ],
    correctIndex: 0,
    explanation: 'La commande mv sert à la fois à déplacer et à renommer un fichier ou un dossier.',
  },
  {
    id: 'q-ls-hidden',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Navigation',
    question: 'Comment faire pour afficher tous les fichiers d’un dossier, y compris les fichiers cachés commençant par un point ?',
    choices: [
      'ls -a',
      'ls -d',
      'pwd -a',
      'cat -a',
    ],
    correctIndex: 0,
    explanation: 'L’option -a (all) de ls inclut les fichiers cachés (.bashrc, .gitignore, ., ..).',
  },
  {
    id: 'q-ln-symlink',
    kind: 'how_to',
    theme: 'fichiers_dossiers',
    category: 'Liens',
    question: 'Comment faire pour créer un lien symbolique (raccourci) « raccourci.txt » pointant vers « rapport.txt » ?',
    choices: [
      'ln -s rapport.txt raccourci.txt',
      'ln rapport.txt raccourci.txt',
      'cp -s rapport.txt raccourci.txt',
      'touch -l rapport.txt raccourci.txt',
    ],
    correctIndex: 0,
    explanation: 'L’option -s de ln crée un lien symbolique (sans -s, cela crée un lien physique).',
  },

  // --- Ces commandes permettent de faire quoi ? ---
  {
    id: 'q-role-pwd',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Rôle de commande',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'pwd',
    choices: [
      'Afficher le chemin absolu du répertoire courant',
      'Changer le mot de passe utilisateur',
      'Lister les fichiers cachés',
      'Créer un dossier temporaire',
    ],
    correctIndex: 0,
    explanation: 'pwd signifie Print Working Directory : elle affiche le dossier dans lequel vous vous trouvez.',
  },
  {
    id: 'q-role-ls-l',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Rôle de commande',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'ls -l /etc',
    choices: [
      'Afficher les détails (droits, propriétaire, taille, date) du contenu de /etc',
      'Supprimer tous les fichiers de /etc',
      'Compresser le dossier /etc',
      'Compter uniquement le nombre de lignes dans /etc',
    ],
    correctIndex: 0,
    explanation: 'ls -l affiche le format long avec permissions, nombre de liens, propriétaire, groupe, taille et date.',
  },
  {
    id: 'q-role-chmod-755',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Permissions',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'chmod 755 script.sh',
    choices: [
      'Donner tous les droits (rwx) au propriétaire et lecture+exécution (r-x) au groupe et aux autres',
      'Donner uniquement la lecture à tout le monde',
      'Changer le propriétaire du fichier en utilisateur 755',
      'Exécuter le script 755 fois en arrière-plan',
    ],
    correctIndex: 0,
    explanation: 'En octal : 7 = rwx (4+2+1) pour le propriétaire, 5 = r-x (4+1) pour le groupe et les autres.',
  },
  {
    id: 'q-role-grep-v',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Recherche',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'grep -v "DEBUG" app.log',
    choices: [
      'Afficher uniquement les lignes de app.log qui NE contiennent PAS « DEBUG »',
      'Supprimer définitivement le fichier app.log',
      'Afficher uniquement la version du programme DEBUG',
      'Trier le fichier app.log par ordre alphabétique',
    ],
    correctIndex: 0,
    explanation: 'L’option -v (invert match) inverse le filtre grep pour exclure les lignes contenant le motif.',
  },
  {
    id: 'q-role-find-type',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Recherche',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'find ~ -type f -name "*.txt"',
    choices: [
      'Rechercher tous les fichiers normaux se terminant par .txt dans votre dossier personnel',
      'Créer un fichier .txt dans chaque sous-dossier de ~',
      'Renommer tous les dossiers en .txt',
      'Compresser tous les fichiers texte du disque',
    ],
    correctIndex: 0,
    explanation: 'find parcourt l’arborescence ~ en filtrant sur les fichiers normaux (-type f) dont le nom finit par .txt.',
  },
  {
    id: 'q-role-head-tail',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Filtres texte',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'tail -n 5 /etc/passwd',
    choices: [
      'Afficher les 5 dernières lignes du fichier /etc/passwd',
      'Afficher les 5 premières lignes du fichier /etc/passwd',
      'Supprimer les 5 derniers utilisateurs du système',
      'Trier /etc/passwd en 5 colonnes',
    ],
    correctIndex: 0,
    explanation: 'tail -n N affiche les N dernières lignes d’un fichier (à l’inverse de head -n N pour le début).',
  },
  {
    id: 'q-role-wc-l',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Filtres texte',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'wc -l ~/carnet-adresse',
    choices: [
      'Compter le nombre total de lignes du fichier ~/carnet-adresse',
      'Lister les mots les plus longs en majuscules',
      'Afficher la taille du fichier en mégaoctets',
      'Remplacer les retours à la ligne par des espaces',
    ],
    correctIndex: 0,
    explanation: 'wc -l (word count lines) renvoie le nombre de lignes du fichier passé en argument.',
  },
  {
    id: 'q-role-tar-czvf',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Archives',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'tar -czvf sauvegarde.tar.gz ~/globbing',
    choices: [
      'Créer une archive compressée au format .tar.gz contenant le dossier ~/globbing',
      'Extraire sauvegarde.tar.gz dans la corbeille',
      'Afficher le contenu d’une archive sans la créer',
      'Supprimer les fichiers compressés dans ~/globbing',
    ],
    correctIndex: 0,
    explanation: 'c = créer, z = compresser avec gzip, v = verbeux, f = nom du fichier archive.',
  },
  {
    id: 'q-role-cut',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Filtres texte',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'cut -d: -f1,7 /etc/passwd',
    choices: [
      'Extraire le login (colonne 1) et le shell (colonne 7) séparés par « : »',
      'Couper le fichier /etc/passwd en 7 morceaux égaux',
      'Supprimer les lignes 1 à 7 de /etc/passwd',
      'Changer le mot de passe des utilisateurs 1 et 7',
    ],
    correctIndex: 0,
    explanation: '-d: définit « : » comme séparateur et -f1,7 sélectionne les 1re et 7e colonnes.',
  },
  {
    id: 'q-role-usermod-ag',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Utilisateurs',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'usermod -aG sudo etudiant',
    choices: [
      'Ajouter l’utilisateur « etudiant » au groupe secondaire « sudo » sans retirer ses autres groupes',
      'Supprimer le compte etudiant et son dossier personnel',
      'Afficher les groupes de l’utilisateur root',
      'Changer le groupe primaire de tous les utilisateurs en sudo',
    ],
    correctIndex: 0,
    explanation: 'L’option -aG ajoute (-a append) un groupe secondaire (-G) sans écraser les groupes existants.',
  },
  {
    id: 'q-role-stat',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Métadonnées',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'stat ~/test.txt',
    choices: [
      'Afficher les métadonnées détaillées (inode, taille, droits octaux, liens, dates)',
      'Mesurer l’utilisation CPU du fichier test.txt',
      'Vérifier la syntaxe Bash de test.txt',
      'Convertir test.txt en fichier binaire',
    ],
    correctIndex: 0,
    explanation: 'stat affiche toutes les informations d’inode d’un fichier ou d’un répertoire.',
  },
  {
    id: 'q-role-cat-n',
    kind: 'command_role',
    theme: 'roles_commandes',
    category: 'Lecture de fichier',
    question: 'Cette commande permet de faire quoi ?',
    commandSnippet: 'cat -n rapport.txt',
    choices: [
      'Afficher tout le contenu de rapport.txt en numérotant chaque ligne',
      'Créer n nouveaux fichiers nommés rapport',
      'Afficher uniquement les lignes vides du fichier',
      'Trier rapport.txt par ordre numérique',
    ],
    correctIndex: 0,
    explanation: 'cat affiche le fichier sur la sortie standard et -n ajoute les numéros de ligne.',
  },
];

export function pickCompetitionQuestions(
  seed: number,
  count = 6,
  theme: CompetitionTheme = 'toutes'
): CompetitionQuestion[] {
  const rng = mulberry32(seed);
  const basePool =
    theme === 'toutes'
      ? [...COMPETITION_QUESTION_POOL]
      : COMPETITION_QUESTION_POOL.filter((q) => q.theme === theme);

  const pool = basePool.length >= count ? basePool : [...COMPETITION_QUESTION_POOL];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, count).map((q) => {
    // Deterministically shuffle choices while tracking the new correctIndex
    const indexed = q.choices.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    for (let i = indexed.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
    }
    const nextCorrect = indexed.findIndex((c) => c.isCorrect);
    return {
      ...q,
      choices: [
        indexed[0].text,
        indexed[1].text,
        indexed[2].text,
        indexed[3].text,
      ],
      correctIndex: nextCorrect >= 0 ? nextCorrect : 0,
    };
  });
}

export type TerminalCompetitionCheckType =
  | 'dir_exists'
  | 'file_exists'
  | 'file_contains'
  | 'symlink_exists'
  | 'perm_mode'
  | 'cmd_executed';

export interface TerminalCompetitionTask {
  id: string;
  category: string;
  question: string;
  hint: string;
  expectedCommand: string;
  expectedLsExample: string;
  inspectCommand: string;
  verifyDescription: string;
  checkType: TerminalCompetitionCheckType;
  targetPath: string;
  expectedText?: string;
  expectedMode?: number;
  isCustom?: boolean;
}

export const TERMINAL_CHALLENGE_POOL: TerminalCompetitionTask[] = [
  {
    id: 'term-mkdir-projet',
    category: 'Création de dossier',
    question: 'Créez un dossier nommé « projet_linux » dans votre répertoire personnel (~).',
    hint: 'Utilisez la commande mkdir suivie du nom du dossier : mkdir projet_linux',
    expectedCommand: 'mkdir projet_linux',
    expectedLsExample: 'drwxr-xr-x  2 etudiant etudiant 4096 Nov 28 09:45 projet_linux',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que le répertoire ~/projet_linux existe bien.',
    checkType: 'dir_exists',
    targetPath: 'projet_linux',
  },
  {
    id: 'term-touch-rapport',
    category: 'Création de fichier',
    question: 'Créez un fichier vide nommé « rapport.txt » dans votre dossier courant (~).',
    hint: 'La commande touch permet de créer un fichier vide : touch rapport.txt',
    expectedCommand: 'touch rapport.txt',
    expectedLsExample: '-rw-r--r--  1 etudiant etudiant    0 Nov 28 09:45 rapport.txt',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que le fichier ~/rapport.txt a été créé.',
    checkType: 'file_exists',
    targetPath: 'rapport.txt',
  },
  {
    id: 'term-mkdir-p-tree',
    category: 'Arborescence',
    question: 'Créez en une commande l’arborescence imbriquée « workspace/src/scripts » dans ~.',
    hint: 'L’option -p de mkdir crée automatiquement les dossiers parents : mkdir -p workspace/src/scripts',
    expectedCommand: 'mkdir -p workspace/src/scripts',
    expectedLsExample: 'drwxr-xr-x  2 etudiant etudiant 4096 Nov 28 09:45 scripts',
    inspectCommand: 'ls -la ~/workspace/src',
    verifyDescription: 'Vérifie l’existence du dossier ~/workspace/src/scripts.',
    checkType: 'dir_exists',
    targetPath: 'workspace/src/scripts',
  },
  {
    id: 'term-echo-hello',
    category: 'Contenu & Redirection',
    question: 'Créez un fichier « salut.txt » contenant le mot « Linux » dans votre dossier personnel (~).',
    hint: 'Redirigez la sortie de echo avec > : echo "Linux" > salut.txt',
    expectedCommand: 'echo "Linux" > salut.txt',
    expectedLsExample: '-rw-r--r--  1 etudiant etudiant    6 Nov 28 09:45 salut.txt',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que ~/salut.txt existe et contient « Linux ».',
    checkType: 'file_contains',
    targetPath: 'salut.txt',
    expectedText: 'Linux',
  },
  {
    id: 'term-chmod-755',
    category: 'Permissions',
    question: 'Attribuez les permissions octales 755 (rwxr-xr-x) au fichier « ~/test.txt ».',
    hint: 'Tapez chmod 755 test.txt pour modifier ses droits.',
    expectedCommand: 'chmod 755 test.txt',
    expectedLsExample: '-rwxr-xr-x  1 etudiant etudiant  104 Nov 28 09:45 test.txt',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que ~/test.txt possède exactement le mode 755.',
    checkType: 'perm_mode',
    targetPath: 'test.txt',
    expectedMode: 0o755,
  },
  {
    id: 'term-symlink-tuto',
    category: 'Liens symboliques',
    question: 'Créez un lien symbolique « lien_tuto » dans ~ pointant vers « ~/Desktop/tuto.txt ».',
    hint: 'Utilisez ln -s <cible> <nom_du_lien> : ln -s ~/Desktop/tuto.txt lien_tuto',
    expectedCommand: 'ln -s ~/Desktop/tuto.txt lien_tuto',
    expectedLsExample: 'lrwxrwxrwx  1 etudiant etudiant   18 Nov 28 09:45 lien_tuto -> /home/etudiant/Desktop/tuto.txt',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que le lien symbolique ~/lien_tuto existe.',
    checkType: 'symlink_exists',
    targetPath: 'lien_tuto',
  },
  {
    id: 'term-cp-file',
    category: 'Copie de fichier',
    question: 'Copiez le fichier « ~/carnet-adresse » vers « ~/contacts.bak ».',
    hint: 'La commande cp copie un fichier source vers une destination : cp carnet-adresse contacts.bak',
    expectedCommand: 'cp carnet-adresse contacts.bak',
    expectedLsExample: '-rw-r--r--  1 etudiant etudiant  398 Nov 28 09:45 contacts.bak',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que la copie ~/contacts.bak est bien présente.',
    checkType: 'file_exists',
    targetPath: 'contacts.bak',
  },
  {
    id: 'term-hidden-file',
    category: 'Fichiers cachés',
    question: 'Créez un fichier caché nommé « .env_comp » dans votre répertoire personnel (~).',
    hint: 'Sous Linux, un fichier caché commence par un point : touch .env_comp',
    expectedCommand: 'touch .env_comp',
    expectedLsExample: '-rw-r--r--  1 etudiant etudiant    0 Nov 28 09:45 .env_comp',
    inspectCommand: 'ls -la ~',
    verifyDescription: 'Vérifie que le fichier caché ~/.env_comp apparaît avec ls -la.',
    checkType: 'file_exists',
    targetPath: '.env_comp',
  },
];

export function deriveDefaultExpectedCommand(params: {
  checkType: TerminalCompetitionCheckType;
  targetPath: string;
  expectedText?: string;
}): string {
  const cleanTarget = params.targetPath.trim().replace(/^~\//, '') || 'mission.txt';
  switch (params.checkType) {
    case 'dir_exists':
      return cleanTarget.includes('/') ? `mkdir -p ${cleanTarget}` : `mkdir ${cleanTarget}`;
    case 'file_exists':
      return `touch ${cleanTarget}`;
    case 'file_contains':
      return `echo "${(params.expectedText || 'Linux').trim()}" > ${cleanTarget}`;
    case 'perm_mode':
      return `chmod 755 ${cleanTarget}`;
    case 'symlink_exists':
      return `ln -s ~/Desktop/tuto.txt ${cleanTarget}`;
    case 'cmd_executed':
      return (params.expectedText || cleanTarget).trim();
    default:
      return `touch ${cleanTarget}`;
  }
}

export function isExactTerminalSolution(
  input: string,
  task: TerminalCompetitionTask
): boolean {
  const expected = (
    task.expectedCommand ||
    deriveDefaultExpectedCommand({
      checkType: task.checkType,
      targetPath: task.targetPath,
      expectedText: task.expectedText,
    })
  ).trim();
  if (!expected) return false;
  return input.trim() === expected;
}

export interface TerminalStrictValidationState {
  status: 'empty' | 'prefix' | 'exact' | 'mismatch';
  matchedPrefixLength: number;
  typedLength: number;
  expectedLength: number;
  mismatchIndex: number | null;
}

export function getTerminalStrictValidationState(
  input: string,
  task: TerminalCompetitionTask
): TerminalStrictValidationState {
  const expected = (
    task.expectedCommand ||
    deriveDefaultExpectedCommand({
      checkType: task.checkType,
      targetPath: task.targetPath,
      expectedText: task.expectedText,
    })
  ).trim();
  const trimmedStart = input.trimStart();
  const trimmed = input.trim();

  if (trimmedStart.length === 0) {
    return {
      status: 'empty',
      matchedPrefixLength: 0,
      typedLength: 0,
      expectedLength: expected.length,
      mismatchIndex: null,
    };
  }

  if (trimmed === expected) {
    return {
      status: 'exact',
      matchedPrefixLength: expected.length,
      typedLength: expected.length,
      expectedLength: expected.length,
      mismatchIndex: null,
    };
  }

  let matchedPrefixLength = 0;
  while (
    matchedPrefixLength < trimmedStart.length &&
    matchedPrefixLength < expected.length &&
    trimmedStart[matchedPrefixLength] === expected[matchedPrefixLength]
  ) {
    matchedPrefixLength += 1;
  }

  if (expected.startsWith(trimmedStart)) {
    return {
      status: 'prefix',
      matchedPrefixLength,
      typedLength: trimmedStart.length,
      expectedLength: expected.length,
      mismatchIndex: null,
    };
  }

  return {
    status: 'mismatch',
    matchedPrefixLength,
    typedLength: trimmedStart.length,
    expectedLength: expected.length,
    mismatchIndex: matchedPrefixLength,
  };
}

export function pickTerminalChallenges(
  seed: number,
  count = 4,
  customTasks?: TerminalCompetitionTask[]
): TerminalCompetitionTask[] {
  if (customTasks && customTasks.length > 0) {
    return customTasks;
  }
  const rng = mulberry32(seed);
  const pool = [...TERMINAL_CHALLENGE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

function getCandidatePaths(vfs: VfsState, rawTarget: string): string[] {
  const trimmed = rawTarget.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('/') || trimmed.startsWith('~')) {
    return [trimmed];
  }
  const homeDir = vfs.env.HOME || `/home/${vfs.currentUser}`;
  const candidates = [`${homeDir}/${trimmed}`];
  if (vfs.cwd !== homeDir) {
    candidates.unshift(`${vfs.cwd === '/' ? '' : vfs.cwd}/${trimmed}`);
  }
  return candidates;
}

export function validateTerminalTask(
  task: TerminalCompetitionTask,
  vfs: VfsState,
  executedCommands: string[]
): boolean {
  if (task.checkType === 'cmd_executed') {
    const target = (task.expectedCommand || task.expectedText || task.targetPath).trim();
    if (!target) return false;
    return executedCommands.some((cmd) => cmd.trim() === target);
  }

  const followSymlink = task.checkType !== 'symlink_exists';
  const candidates = getCandidatePaths(vfs, task.targetPath);

  for (const pathCandidate of candidates) {
    const node = getNodeAtPath(vfs, pathCandidate, followSymlink);
    if (!node) continue;

    switch (task.checkType) {
      case 'dir_exists':
        if (node.type === 'dir') return true;
        break;
      case 'file_exists':
        if (node.type === 'file') return true;
        break;
      case 'file_contains':
        if (
          node.type === 'file' &&
          (node.content || '').toLowerCase().includes((task.expectedText || '').trim().toLowerCase())
        ) {
          return true;
        }
        break;
      case 'symlink_exists':
        if (node.type === 'symlink') return true;
        break;
      case 'perm_mode': {
        const expected = task.expectedMode ?? 0o755;
        if ((node.mode & 0o777) === expected) return true;
        break;
      }
      default:
        break;
    }
  }

  return false;
}

export function buildCustomTerminalTask(params: {
  question: string;
  hint: string;
  expectedCommand?: string;
  checkType: TerminalCompetitionCheckType;
  targetPath: string;
  expectedText?: string;
}): TerminalCompetitionTask {
  const cleanTarget = params.targetPath.trim().replace(/^~\//, '') || 'mission.txt';
  const baseName = cleanTarget.split('/').filter(Boolean).pop() || cleanTarget;
  const parentDir = cleanTarget.includes('/')
    ? `~/${cleanTarget.split('/').slice(0, -1).join('/')}`
    : '~';
  const expectedCommand =
    params.expectedCommand?.trim() ||
    deriveDefaultExpectedCommand({
      checkType: params.checkType,
      targetPath: cleanTarget,
      expectedText: params.expectedText,
    });

  let expectedLsExample = `-rw-r--r--  1 etudiant etudiant    0 Nov 28 09:45 ${baseName}`;
  let verifyDescription = `Vérifie la présence de ${cleanTarget}.`;

  if (params.checkType === 'dir_exists') {
    expectedLsExample = `drwxr-xr-x  2 etudiant etudiant 4096 Nov 28 09:45 ${baseName}`;
    verifyDescription = `Vérifie que le dossier ${cleanTarget} existe.`;
  } else if (params.checkType === 'symlink_exists') {
    expectedLsExample = `lrwxrwxrwx  1 etudiant etudiant   12 Nov 28 09:45 ${baseName} -> cible`;
    verifyDescription = `Vérifie que le lien symbolique ${cleanTarget} existe.`;
  } else if (params.checkType === 'perm_mode') {
    expectedLsExample = `-rwxr-xr-x  1 etudiant etudiant    0 Nov 28 09:45 ${baseName}`;
    verifyDescription = `Vérifie les droits 755 sur ${cleanTarget}.`;
  } else if (params.checkType === 'file_contains') {
    expectedLsExample = `-rw-r--r--  1 etudiant etudiant   12 Nov 28 09:45 ${baseName}`;
    verifyDescription = `Vérifie que ${cleanTarget} contient « ${params.expectedText || ''} ».`;
  } else if (params.checkType === 'cmd_executed') {
    expectedLsExample = `Commande exécutée : ${expectedCommand}`;
    verifyDescription = `Vérifie l’exécution exacte de : ${expectedCommand}.`;
  }

  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: 'Question personnalisée',
    question: params.question.trim(),
    hint: params.hint.trim() || `Solution exacte : ${expectedCommand}`,
    expectedCommand,
    expectedLsExample,
    inspectCommand: `ls -la ${parentDir}`,
    verifyDescription,
    checkType: params.checkType,
    targetPath: cleanTarget,
    expectedText: params.expectedText?.trim() || undefined,
    expectedMode: params.checkType === 'perm_mode' ? 0o755 : undefined,
    isCustom: true,
  };
}


