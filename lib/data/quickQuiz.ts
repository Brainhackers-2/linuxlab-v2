import { COURSE_MODULES } from '@/lib/data/courses';

export interface ExpressQuizQuestion {
  id: string;
  moduleId: string;
  moduleNumber: string;
  moduleTitle: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
}

const MODULE_META = new Map(
  COURSE_MODULES.map((m) => [
    m.id,
    {
      moduleId: m.id,
      moduleNumber: m.number,
      moduleTitle: m.title,
      sourceRef: m.sourceRef,
    },
  ])
);

function buildTableQuestions(): ExpressQuizQuestion[] {
  const generated: ExpressQuizQuestion[] = [];

  for (const mod of COURSE_MODULES) {
    for (const sec of mod.sections) {
      if (!sec.table || sec.table.rows.length < 4) continue;
      const rows = sec.table.rows;

      // Skip wildcards table whose syntax reads better as curated questions
      if (sec.id === 'globbing-wildcards') continue;

      rows.forEach((row, idx) => {
        const subject = row[0];
        const answer = row[row.length - 1];
        if (!subject || !answer) return;

        const distractors = rows
          .filter((_, otherIdx) => otherIdx !== idx)
          .map((r) => r[r.length - 1])
          .filter((txt) => Boolean(txt) && txt !== answer)
          .slice(0, 3);

        if (distractors.length < 3) return;

        let questionText = '';
        if (sec.id === 'prompt-fhs') {
          questionText = `Dans l'arborescence Linux (FHS), quel est le rôle exact du répertoire « ${subject} » ?`;
        } else if (sec.id === 'rwx-fichier-vs-dossier') {
          questionText = `Sur un RÉPERTOIRE Linux, que permet exactement le droit « ${subject} » ?`;
        } else if (sec.id === 'which-whereis-locate-find') {
          questionText = `À quoi sert précisément la commande « ${subject} » ?`;
        } else if (sec.id === 'liens-dev-montage') {
          questionText = `Concernant « ${subject} », quel énoncé décrit le lien symbolique (ln -s) ?`;
        } else if (sec.id === 'man-sections-vars') {
          questionText = `Que couvre la section ${subject} du manuel Linux (man ${subject}) ?`;
        } else {
          questionText = `${sec.title} — Que correspond « ${subject} » ?`;
        }

        generated.push({
          id: `tbl-${mod.id}-${sec.id}-${idx}`,
          moduleId: mod.id,
          moduleNumber: mod.number,
          moduleTitle: mod.title,
          question: questionText,
          options: [answer, ...distractors],
          correctIndex: 0,
          explanation: `${subject} → ${answer} (Module ${mod.number} : ${sec.title}).`,
          sourceRef: mod.sourceRef,
        });
      });
    }
  }

  return generated;
}

interface CuratedQuestionSeed {
  id: string;
  moduleId: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const CURATED_SEEDS: CuratedQuestionSeed[] = [
  {
    id: 'mod1-gnu-linux',
    moduleId: 'fondamentaux',
    question: 'Quelle distinction exacte sépare GNU de Linux dans un système GNU/Linux ?',
    options: [
      'Linux est uniquement le noyau (kernel) ; GNU fournit les outils, bibliothèques et le compilateur GCC',
      'GNU est l’interface graphique X-Window et Linux est le gestionnaire de fichiers',
      'Linux regroupe uniquement les commandes bash, tandis que GNU désigne la partition swap',
      'GNU est un système propriétaire créé aux laboratoires Bell en 1969',
    ],
    correctIndex: 0,
    explanation:
      'Linus Torvalds a écrit le noyau Linux (1991), combiné aux outils libres du projet GNU lancé par Richard Stallman (1984) sous licence GPL.',
  },
  {
    id: 'mod1-partitions',
    moduleId: 'fondamentaux',
    question: 'Quelles sont les deux partitions minimales obligatoires pour installer un système Linux ?',
    options: [
      'La partition racine / et la partition d’échange swap',
      'Les partitions /home et /var/log',
      'Les partitions C:\\ et D:\\ formatées en NTFS',
      'Les partitions /boot et /tmp uniquement',
    ],
    correctIndex: 0,
    explanation:
      'Linux exige au minimum la racine / (pour l’arborescence système) et une zone swap (extension de la RAM sur disque).',
  },
  {
    id: 'mod1-prompt-root',
    moduleId: 'fondamentaux',
    question: 'Dans le prompt [root@linuxlab etc]#, que signifie le symbole # à la fin ?',
    options: [
      'Que la session active dispose des privilèges super-utilisateur (root, UID 0)',
      'Que le répertoire courant est caché dans /tmp',
      'Qu’une erreur de syntaxe s’est produite dans la commande précédente',
      'Que le shell est passé en mode lecture seule',
    ],
    correctIndex: 0,
    explanation:
      'Par convention, $ indique un utilisateur standard et # indique l’administrateur root (UID 0).',
  },
  {
    id: 'mod2-globbing-vs-regex',
    moduleId: 'fichiers-navigation',
    question: 'Dans le shell Bash (globbing), que sélectionne le motif ls [Ii]ta? ?',
    options: [
      'Un nom de 4 caractères commençant par Ita ou ita suivi d’exactement 1 caractère quelconque',
      'Tous les fichiers contenant la lettre i suivie de zéro ou plusieurs t',
      'Uniquement le fichier nommé ita',
      'Tous les fichiers commençant par I ou i quelle que soit leur longueur',
    ],
    correctIndex: 0,
    explanation:
      'En globbing shell, ? remplace exactement UN caractère quelconque, alors que * remplace 0, 1 ou plusieurs caractères.',
  },
  {
    id: 'mod2-head-tail',
    moduleId: 'fichiers-navigation',
    question: 'Quel pipeline permet d’extraire exactement les lignes 9 à 18 d’un fichier tuto.txt ?',
    options: [
      'head -n 18 tuto.txt | tail -n 10',
      'tail -n 18 tuto.txt | head -n 9',
      'grep -n 9-18 tuto.txt',
      'cut -l 9-18 tuto.txt',
    ],
    correctIndex: 0,
    explanation:
      'head -n 18 récupère les 18 premières lignes, puis tail -n 10 conserve les 10 dernières (lignes 9 à 18 incluses).',
  },
  {
    id: 'mod2-redirections',
    moduleId: 'fichiers-navigation',
    question: 'Quelle syntaxe envoie les erreurs d’une commande dans /dev/null sans masquer la sortie standard ?',
    options: [
      'find / -name "*.conf" 2> /dev/null',
      'find / -name "*.conf" > /dev/null',
      'find / -name "*.conf" | /dev/null',
      'find / -name "*.conf" 0> /dev/null',
    ],
    correctIndex: 0,
    explanation:
      'Le descripteur 2 correspond à stderr (sortie d’erreur), 1 à stdout et 0 à stdin.',
  },
  {
    id: 'mod3-delete-perm',
    moduleId: 'permissions-droits',
    question: 'Pour supprimer un fichier avec rm dans un répertoire donné, quels droits sont réellement nécessaires ?',
    options: [
      'Les droits w et x sur le répertoire parent (même sans droit w sur le fichier)',
      'Uniquement le droit w sur le fichier lui-même',
      'Le droit x sur le fichier uniquement',
      'Le bit SUID actif sur le fichier',
    ],
    correctIndex: 0,
    explanation:
      'Supprimer un fichier modifie la table des entrées du répertoire parent : il faut donc w et x sur ce répertoire.',
  },
  {
    id: 'mod3-sticky-bit',
    moduleId: 'permissions-droits',
    question: 'Pourquoi le répertoire /tmp possède-t-il les droits drwxrwxrwt (octal 1777) ?',
    options: [
      'Le Sticky Bit (1000) permet à tous d’y écrire, mais seul le propriétaire d’un fichier (ou root) peut le supprimer',
      'Le bit SUID exécute tous les scripts de /tmp avec les droits root',
      'Le Sticky Bit chiffre automatiquement les fichiers temporaires',
      'Il empêche tout utilisateur standard de créer un fichier dans /tmp',
    ],
    correctIndex: 0,
    explanation:
      'Le Sticky Bit (t sur o, 1000) protège les fichiers des utilisateurs dans un répertoire partagé comme /tmp.',
  },
  {
    id: 'mod3-umask',
    moduleId: 'permissions-droits',
    question: 'Avec un umask de 0022, quels droits octaux obtient automatiquement un nouveau fichier créé via touch ?',
    options: [
      '644 (rw-r--r--)',
      '755 (rwxr-xr-x)',
      '777 (rwxrwxrwx)',
      '600 (rw-------)',
    ],
    correctIndex: 0,
    explanation:
      'Pour un fichier ordinaire, la base maximale est 666 (sans x) : 666 - 022 = 644. Pour un répertoire : 777 - 022 = 755.',
  },
  {
    id: 'mod3-uppercase-special',
    moduleId: 'permissions-droits',
    question: 'Dans ls -l, que révèle un "S" ou "T" MAJUSCULE (ex: drwx-----T) ?',
    options: [
      'Que le bit spécial (SUID/SGID/Sticky) est activé mais que le droit x sous-jacent est absent',
      'Que le fichier appartient au super-utilisateur root',
      'Que le fichier est un lien symbolique cassé',
      'Que le système de fichiers est monté en lecture seule',
    ],
    correctIndex: 0,
    explanation:
      'Minuscule (s/t) = bit spécial + x présent. Majuscule (S/T) = bit spécial actif sans droit d’exécution x.',
  },
  {
    id: 'mod4-passwd-p-trap',
    moduleId: 'utilisateurs-groupes',
    question: 'Quel est le piège classique de l’option -p de la commande useradd ?',
    options: [
      'Elle attend un mot de passe déjà chiffré (hash crypt), pas un mot de passe en clair',
      'Elle supprime définitivement le répertoire personnel de l’utilisateur',
      'Elle bloque immédiatement le compte dans /etc/shadow avec !!',
      'Elle ajoute automatiquement l’utilisateur au groupe sudo',
    ],
    correctIndex: 0,
    explanation:
      'Passer un mot de passe en clair à useradd -p empêche la connexion ; il faut ensuite définir le mot de passe via passwd <login>.',
  },
  {
    id: 'mod4-usermod-aG',
    moduleId: 'utilisateurs-groupes',
    question: 'Pourquoi faut-il toujours utiliser -aG (et non -G seul) avec usermod pour ajouter un groupe secondaire ?',
    options: [
      'Sans -a (append), -G remplace et efface tous les anciens groupes secondaires de l’utilisateur',
      'Parce que -G seul modifie le groupe primaire au lieu du secondaire',
      'Parce que -a crée le groupe dans /etc/group s’il n’existe pas encore',
      'Parce que -G seul verrouille le mot de passe dans /etc/shadow',
    ],
    correctIndex: 0,
    explanation:
      'usermod -aG groupe user ajoute le groupe sans écraser les appartenances secondaires existantes.',
  },
  {
    id: 'mod4-passwd-d',
    moduleId: 'utilisateurs-groupes',
    question: 'Que provoque la commande passwd -d karim dans la configuration du compte ?',
    options: [
      'Elle supprime le mot de passe (champ vide), autorisant une connexion sans mot de passe',
      'Elle verrouille définitivement le compte avec le préfixe !',
      'Elle supprime l’utilisateur karim et son dossier /home/karim',
      'Elle force l’expiration du mot de passe à la prochaine connexion',
    ],
    correctIndex: 0,
    explanation:
      'passwd -d (delete) efface le hash de mot de passe ; pour verrouiller un compte il faut utiliser passwd -l (ou usermod -L).',
  },
  {
    id: 'mod5-grep-empty-line',
    moduleId: 'recherche-regex-archivage',
    question: 'Quelle expression régulière avec grep permet de détecter exactement les lignes vides d’un fichier ?',
    options: [
      'grep "^$" fichier',
      'grep ".*" fichier',
      'grep -v " " fichier',
      'grep "^*" fichier',
    ],
    correctIndex: 0,
    explanation:
      '^ ancre le début de ligne et $ ancre la fin de ligne : ^$ ne correspond qu’aux lignes ne contenant aucun caractère.',
  },
  {
    id: 'mod5-tar-flags',
    moduleId: 'recherche-regex-archivage',
    question: 'Que réalise exactement la commande tar -czvf sauvegarde.tar.gz ~/globbing ?',
    options: [
      'Elle crée (-c) une archive compressée avec gzip (-z) en affichant la progression (-v) dans le fichier (-f) indiqué',
      'Elle extrait (-x) une archive bzip2 dans ~/globbing',
      'Elle liste uniquement les fichiers sans créer d’archive sur disque',
      'Elle supprime les originaux après compression bzip2',
    ],
    correctIndex: 0,
    explanation:
      'c = create, z = gzip (.tar.gz), v = verbose, f = file. Pour lister sans extraire on remplace -c par -t.',
  },
  {
    id: 'mod6-inode-pointers',
    moduleId: 'noyau-disques-inodes',
    question: 'Combien de pointeurs d’adresses de blocs contient classiquement un inode ext2 (et sous quelle répartition) ?',
    options: [
      '13 pointeurs : 10 directs, 1 simple indirect, 1 double indirect, 1 triple indirect',
      '8 pointeurs : 4 directs et 4 indirects',
      '16 pointeurs tous directs vers les blocs de données',
      '4 pointeurs : Boot, Super, Inode et Data',
    ],
    correctIndex: 0,
    explanation:
      'Les 13 pointeurs (10 + 1 + 1 + 1) permettent avec des blocs de 1 Ko et des adresses de 4 octets d’atteindre ~16 Go par fichier.',
  },
  {
    id: 'mod6-inode-name',
    moduleId: 'noyau-disques-inodes',
    question: 'Où est stocké le NOM d’un fichier sous Linux ?',
    options: [
      'Dans les données du répertoire parent (association nom ↔ numéro d’inode), et NON dans l’inode lui-même',
      'Dans le premier champ de l’inode du fichier',
      'Dans le Super Bloc de la partition',
      'Dans /etc/fstab',
    ],
    correctIndex: 0,
    explanation:
      'Un inode contient type, droits, UID, GID, taille, timestamps et pointeurs de blocs, jamais le nom du fichier — ce qui permet les liens physiques (ln).',
  },
  {
    id: 'mod6-mbr-sda5',
    moduleId: 'noyau-disques-inodes',
    question: 'Sur un disque SATA partitionné en MBR, pourquoi la première partition logique porte-t-elle toujours le nom sda5 ?',
    options: [
      'Parce que les numéros 1 à 4 sont réservés aux 4 partitions primaires/étendue du MBR',
      'Parce que sda1 à sda4 sont réservées à la mémoire swap',
      'Parce que Linux numérote les disques à partir de 5 en ext4',
      'Parce que sda5 désigne obligatoirement un lecteur optique',
    ],
    correctIndex: 0,
    explanation:
      'Le MBR autorise 4 entrées primaires (1..4). Les partitions logiques à l’intérieur d’une partition étendue démarrent donc toujours au numéro 5.',
  },
  {
    id: 'mod7-boot-sequence',
    moduleId: 'processus-boot-memoire',
    question: 'Quel est l’ordre exact de la séquence de démarrage Linux classique (SysVinit) ?',
    options: [
      'BIOS/UEFI → MBR → Chargeur (GRUB) → Noyau (vmlinuz + initrd) → /sbin/init (PID 1) → /etc/inittab',
      'MBR → /sbin/init → BIOS → GRUB → Noyau',
      'GRUB → BIOS → /etc/passwd → Noyau → Shell Bash',
      '/etc/inittab → BIOS → GRUB → /sbin/init → Noyau',
    ],
    correctIndex: 0,
    explanation:
      'Le BIOS/UEFI lit le MBR, lance GRUB, qui charge le noyau Linux en RAM ; le noyau lance alors le tout premier processus /sbin/init (PID 1).',
  },
  {
    id: 'mod7-zombie-signal',
    moduleId: 'processus-boot-memoire',
    question: 'Qu’est-ce qu’un processus à l’état Zombie (Z), et quel signal tue un processus sans être interceptable ?',
    options: [
      'Un processus terminé dont le père n’a pas encore lu le retour via wait() ; signal SIGKILL (9)',
      'Un processus en cours de swap sur disque ; signal SIGINT (2)',
      'Un service démarré en runlevel 5 ; signal SIGHUP (1)',
      'Un thread noyau bloqué en attente d’E/S ; signal SIGTERM (15)',
    ],
    correctIndex: 0,
    explanation:
      'Un zombie attend que son père appelle wait(). SIGKILL (-9) force la terminaison immédiate par le noyau sans capture possible.',
  },
  {
    id: 'mod7-runlevels',
    moduleId: 'processus-boot-memoire',
    question: 'Dans SysVinit (/etc/inittab), à quoi correspondent respectivement les niveaux d’exécution 3 et 5 ?',
    options: [
      '3 = multi-utilisateur texte complet avec réseau ; 5 = multi-utilisateur graphique (X11)',
      '3 = arrêt du système ; 5 = redémarrage immédiat',
      '3 = mode mono-utilisateur de maintenance ; 5 = mode secours sans réseau',
      '3 = mode graphique Wayland ; 5 = mode sans échec noyau',
    ],
    correctIndex: 0,
    explanation:
      '0 = arrêt, 1 = mono-utilisateur, 3 = multi-utilisateur texte, 5 = multi-utilisateur graphique, 6 = reboot.',
  },
  {
    id: 'mod8-quotes-var',
    moduleId: 'masterclass-expert',
    question: 'Quelle différence fondamentale existe-t-il entre echo "$USER" et echo \'$USER\' en Bash ?',
    options: [
      '"$USER" remplace la variable par sa valeur, tandis que \'$USER\' affiche littéralement les caractères $USER',
      '\'$USER\' exécute la variable comme commande, tandis que "$USER" l’ignore',
      'Les deux produisent strictement la même sortie dans tous les shells',
      '"$USER" crée un fichier nommé USER dans le dossier courant',
    ],
    correctIndex: 0,
    explanation:
      'Les guillemets simples (\'...\') protègent tous les métacaractères littéralement ; les guillemets doubles ("...") autorisent l’expansion des variables ($).',
  },
  {
    id: 'mod8-exit-status',
    moduleId: 'masterclass-expert',
    question: 'Dans un script Bash, que contient la variable spéciale $? après l’exécution d’une commande ?',
    options: [
      'Le code de retour de la dernière commande (0 = succès, valeur non nulle = erreur)',
      'Le nombre total d’arguments passés au script',
      'Le PID du script courant',
      'Le nom du fichier du script ($0)',
    ],
    correctIndex: 0,
    explanation:
      '$? stocke le statut de sortie de la dernière commande exécutée (0 signifie réussite ; $# compte les arguments).',
  },
];

const CURATED_QUESTIONS: ExpressQuizQuestion[] = CURATED_SEEDS.flatMap((seed) => {
  const meta = MODULE_META.get(seed.moduleId);
  if (!meta) return [];
  return [
    {
      ...seed,
      ...meta,
    },
  ];
});

export const EXPRESS_QUIZ_BANK: ExpressQuizQuestion[] = [
  ...CURATED_QUESTIONS,
  ...buildTableQuestions(),
];

export const EXPRESS_QUIZ_FILTERS = [
  { id: 'all', label: 'Tous les modules' },
  ...COURSE_MODULES.map((m) => ({
    id: m.id,
    label: `Module ${m.number} · ${m.title.split(':')[0].split('&')[0].trim()}`,
  })),
];

function shuffleOptions(q: ExpressQuizQuestion): ExpressQuizQuestion {
  const indexed = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indexed[i];
    indexed[i] = indexed[j];
    indexed[j] = tmp;
  }
  return {
    ...q,
    options: indexed.map((item) => item.text),
    correctIndex: indexed.findIndex((item) => item.isCorrect),
  };
}

export function getInitialExpressQuizQuestion(): ExpressQuizQuestion {
  return EXPRESS_QUIZ_BANK[0];
}

export function pickRandomExpressQuizQuestion(
  moduleFilter = 'all',
  excludeIds: string[] = []
): ExpressQuizQuestion {
  const pool =
    moduleFilter === 'all'
      ? EXPRESS_QUIZ_BANK
      : EXPRESS_QUIZ_BANK.filter((q) => q.moduleId === moduleFilter);

  const safePool = pool.length > 0 ? pool : EXPRESS_QUIZ_BANK;
  const freshPool = safePool.filter((q) => !excludeIds.includes(q.id));
  const candidates = freshPool.length > 0 ? freshPool : safePool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  return shuffleOptions(chosen);
}
