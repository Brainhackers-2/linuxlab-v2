import { VfsState, getNodeAtPath } from '@/lib/linux/vfs';

export interface ExerciseStep {
  id: string;
  prompt: string;
  hint: string;
  solution: string;
  explanation: string;
  quickCommand?: string;
  validate?: (state: VfsState, lastCmd: string) => boolean;
}

export interface ExerciseSeries {
  id: string;
  title: string;
  source: string;
  difficulty: 'Fondamental' | 'Intermédiaire' | 'Avancé' | 'Expert';
  description: string;
  steps: ExerciseStep[];
}

export const EXERCISE_SERIES: ExerciseSeries[] = [
  {
    id: 'ex1-slide34',
    title: 'Exercice 1 — Manipulation & Extraction de texte',
    source: 'Cours M. Sow · Slide 34 (8 questions)',
    difficulty: 'Fondamental',
    description:
      'Maîtriser les commandes de base sur les fichiers, l’arborescence et le filtrage par ligne avec head/tail/wc/cp/mv.',
    steps: [
      {
        id: 'ex1-1',
        prompt: '1. Affichez le chemin absolu de votre répertoire courant.',
        hint: 'Utilisez la commande Print Working Directory.',
        solution: 'pwd',
        explanation: 'pwd affiche le répertoire de travail actuel, par défaut /home/etudiant.',
        quickCommand: 'pwd',
        validate: (_s, cmd) => cmd.trim() === 'pwd',
      },
      {
        id: 'ex1-2',
        prompt: '2. Créez un répertoire nommé exo1 dans votre répertoire personnel.',
        hint: 'mkdir suivi du nom du dossier.',
        solution: 'mkdir ~/exo1',
        explanation: 'mkdir crée un nouveau dossier vide à l’emplacement indiqué (~ = /home/etudiant).',
        quickCommand: 'mkdir ~/exo1',
        validate: (s) => getNodeAtPath(s, '/home/etudiant/exo1')?.type === 'dir',
      },
      {
        id: 'ex1-3',
        prompt: '3. Copiez le fichier ~/Desktop/tuto.txt dans ~/exo1/tuto_copie.txt.',
        hint: 'Utilisez cp source destination.',
        solution: 'cp ~/Desktop/tuto.txt ~/exo1/tuto_copie.txt',
        explanation: 'cp duplique un fichier en lui attribuant un nouvel inode.',
        quickCommand: 'cp ~/Desktop/tuto.txt ~/exo1/tuto_copie.txt',
        validate: (s) => getNodeAtPath(s, '/home/etudiant/exo1/tuto_copie.txt')?.type === 'file',
      },
      {
        id: 'ex1-4',
        prompt: '4. Affichez uniquement les lignes 9 à 18 du fichier ~/Desktop/tuto.txt.',
        hint: 'Combinez head -n 18 et tail -n 10 avec un tube |.',
        solution: 'head -n 18 ~/Desktop/tuto.txt | tail -n 10',
        explanation:
          'head -n 18 garde les 18 premières lignes, puis tail -n 10 ne conserve que les 10 dernières de cet ensemble (donc lignes 9 à 18).',
        quickCommand: 'head -n 18 ~/Desktop/tuto.txt | tail -n 10',
        validate: (_s, cmd) => cmd.includes('head') && cmd.includes('18') && cmd.includes('tail') && cmd.includes('10'),
      },
      {
        id: 'ex1-5',
        prompt: '5. Comptez le nombre exact de lignes et de mots du fichier ~/Desktop/tuto.txt.',
        hint: 'Utilisez wc avec les options -l et -w.',
        solution: 'wc -l -w ~/Desktop/tuto.txt',
        explanation: 'wc -l compte les lignes (25) et -w compte les mots.',
        quickCommand: 'wc -l -w ~/Desktop/tuto.txt',
        validate: (_s, cmd) => cmd.includes('wc') && cmd.includes('tuto.txt'),
      },
      {
        id: 'ex1-6',
        prompt: '6. Renommez ~/exo1/tuto_copie.txt en ~/exo1/manuel.txt.',
        hint: 'La commande mv sert aussi à renommer.',
        solution: 'mv ~/exo1/tuto_copie.txt ~/exo1/manuel.txt',
        explanation: 'mv déplace ou renomme un fichier dans le même répertoire.',
        quickCommand: 'mv ~/exo1/tuto_copie.txt ~/exo1/manuel.txt',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/exo1/manuel.txt')?.type === 'file' &&
          !getNodeAtPath(s, '/home/etudiant/exo1/tuto_copie.txt'),
      },
      {
        id: 'ex1-7',
        prompt: '7. Listez en format détaillé tout le contenu de ~/exo1 (y compris les fichiers cachés).',
        hint: 'Combinez les options -l et -a de ls.',
        solution: 'ls -la ~/exo1',
        explanation: 'ls -la affiche les droits, liens, propriétaire, groupe, taille, date et les entrées . et .. .',
        quickCommand: 'ls -la ~/exo1',
        validate: (_s, cmd) => cmd.includes('ls') && cmd.includes('l') && cmd.includes('a') && cmd.includes('exo1'),
      },
      {
        id: 'ex1-8',
        prompt: '8. Supprimez le répertoire ~/exo1 et tout son contenu en une seule commande.',
        hint: 'rmdir échoue sur un dossier non vide : utilisez rm avec l’option récursive.',
        solution: 'rm -r ~/exo1',
        explanation: 'rm -r supprime récursivement le dossier et les fichiers qu’il contient.',
        quickCommand: 'rm -r ~/exo1',
        validate: (s, cmd) => cmd.includes('rm') && !getNodeAtPath(s, '/home/etudiant/exo1'),
      },
    ],
  },
  {
    id: 'ex2-slide65',
    title: 'Exercice 2 — Groupes, Utilisateurs & Arborescences',
    source: 'Cours M. Sow · Slide 65 (Photo TV du cours — 12 questions)',
    difficulty: 'Intermédiaire',
    description:
      'Reproduisez exactement les 12 questions projetées en cours : création de group1/group2, user1..user4, appartenances croisées, rep1/rep2/rep3 et man useradd -p.',
    steps: [
      {
        id: 'ex2-1',
        prompt: '1. Créez deux groupes : group1 et group2.',
        hint: 'Utilisez groupadd pour chacun des deux groupes (enchaînables avec &&).',
        solution: 'groupadd group1 && groupadd group2',
        explanation: 'groupadd ajoute une nouvelle entrée dans /etc/group avec un GID unique.',
        quickCommand: 'groupadd group1 && groupadd group2',
        validate: (s) =>
          s.groups.some((g) => g.name === 'group1') && s.groups.some((g) => g.name === 'group2'),
      },
      {
        id: 'ex2-2',
        prompt: '2. Créez quatre utilisateurs : user1, user2, user3 et user4.',
        hint: 'Utilisez useradd -m pour chaque utilisateur.',
        solution: 'useradd -m user1 && useradd -m user2 && useradd -m user3 && useradd -m user4',
        explanation: 'useradd -m crée les comptes dans /etc/passwd et leurs répertoires /home/userX.',
        quickCommand: 'useradd -m user1 && useradd -m user2 && useradd -m user3 && useradd -m user4',
        validate: (s) =>
          ['user1', 'user2', 'user3', 'user4'].every((u) => s.users.some((x) => x.username === u)),
      },
      {
        id: 'ex2-3',
        prompt:
          '3. Rendez user1 et user2 membres de group1 ; user3 et user4 membres de group2 ; ajoutez aussi user2 dans group2 et user4 dans group1.',
        hint: 'Utilisez usermod -aG nom_groupe utilisateur (n’oubliez surtout pas -a pour ne pas écraser !).',
        solution:
          'usermod -aG group1 user1 && usermod -aG group1,group2 user2 && usermod -aG group2 user3 && usermod -aG group2,group1 user4',
        explanation:
          'usermod -aG ajoute aux groupes secondaires sans supprimer les précédents. user2 et user4 appartiennent donc aux deux groupes.',
        quickCommand:
          'usermod -aG group1 user1 && usermod -aG group1,group2 user2 && usermod -aG group2 user3 && usermod -aG group2,group1 user4',
        validate: (s) => {
          const g1 = s.groups.find((g) => g.name === 'group1')?.members || [];
          const g2 = s.groups.find((g) => g.name === 'group2')?.members || [];
          return (
            g1.includes('user1') &&
            g1.includes('user2') &&
            g1.includes('user4') &&
            g2.includes('user3') &&
            g2.includes('user4') &&
            g2.includes('user2')
          );
        },
      },
      {
        id: 'ex2-4',
        prompt: '4. Vérifiez les membres du groupe group2.',
        hint: 'Inspectez la ligne de group2 dans /etc/group avec grep.',
        solution: 'grep "^group2:" /etc/group',
        explanation: 'Le 4e champ de /etc/group liste tous les membres secondaires séparés par des virgules.',
        quickCommand: 'grep "^group2:" /etc/group',
        validate: (_s, cmd) => cmd.includes('group2') && (cmd.includes('/etc/group') || cmd.includes('groups')),
      },
      {
        id: 'ex2-5',
        prompt: '5. Créez trois répertoires rep1, rep2 et rep3 en une seule ligne de commande.',
        hint: 'mkdir accepte plusieurs arguments séparés par des espaces (ou {rep1,rep2,rep3}).',
        solution: 'mkdir rep1 rep2 rep3',
        explanation: 'mkdir rep1 rep2 rep3 crée les trois répertoires simultanément.',
        quickCommand: 'mkdir rep1 rep2 rep3',
        validate: (s) =>
          ['rep1', 'rep2', 'rep3'].every(
            (d) => getNodeAtPath(s, `${s.cwd}/${d}`)?.type === 'dir' || getNodeAtPath(s, `/home/etudiant/${d}`)?.type === 'dir'
          ),
      },
      {
        id: 'ex2-6',
        prompt: '6. Créez dans rep1 un fichier nommé fich11 et dans rep2 un répertoire nommé rep21.',
        hint: 'Enchaînez touch et mkdir avec &&.',
        solution: 'touch rep1/fich11 && mkdir rep2/rep21',
        explanation: 'touch crée un fichier vide, mkdir crée le sous-répertoire rep21.',
        quickCommand: 'touch rep1/fich11 && mkdir rep2/rep21',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/rep1/fich11')?.type === 'file' &&
          getNodeAtPath(s, '/home/etudiant/rep2/rep21')?.type === 'dir',
      },
      {
        id: 'ex2-7',
        prompt: '7. Déplacez-vous dans le répertoire rep21.',
        hint: 'Utilisez cd avec le chemin relatif rep2/rep21.',
        solution: 'cd rep2/rep21',
        explanation: 'Le répertoire courant devient /home/etudiant/rep2/rep21.',
        quickCommand: 'cd rep2/rep21',
        validate: (s) => s.cwd.endsWith('/rep2/rep21'),
      },
      {
        id: 'ex2-8',
        prompt: '8. Copiez rep1 et son contenu dans le répertoire courant (rep21).',
        hint: 'Depuis rep21, rep1 est à ../../rep1 et le répertoire courant est représenté par .',
        solution: 'cp -r ../../rep1 .',
        explanation: 'L’option -r (ou -R) est indispensable pour copier un répertoire et ses fichiers. Le point . désigne le dossier courant.',
        quickCommand: 'cp -r ../../rep1 .',
        validate: (s) => getNodeAtPath(s, '/home/etudiant/rep2/rep21/rep1/fich11')?.type === 'file',
      },
      {
        id: 'ex2-9',
        prompt: '9. Copiez l’arbre rep2 dans le répertoire rep3.',
        hint: 'Remontez d’abord ou utilisez les chemins relatifs/absolus avec cp -r.',
        solution: 'cp -r ~/rep2 ~/rep3',
        explanation: 'cp -r ~/rep2 ~/rep3 duplique toute l’arborescence rep2 (avec rep21 et son contenu) à l’intérieur de rep3.',
        quickCommand: 'cp -r ~/rep2 ~/rep3',
        validate: (s) => getNodeAtPath(s, '/home/etudiant/rep3/rep2/rep21')?.type === 'dir',
      },
      {
        id: 'ex2-10',
        prompt: '10. Visualisez le contenu de rep3 de façon détaillée (récursive).',
        hint: 'Utilisez ls -lR ~/rep3.',
        solution: 'ls -lR ~/rep3',
        explanation: 'ls -lR affiche les permissions, propriétaires et tailles pour rep3 et tous ses sous-répertoires.',
        quickCommand: 'ls -lR ~/rep3',
        validate: (_s, cmd) => cmd.includes('ls') && cmd.includes('rep3'),
      },
      {
        id: 'ex2-11',
        prompt: '11. Supprimez l’arbre rep3.',
        hint: 'rm -rf ~/rep3 (ou rm -r ~/rep3).',
        solution: 'rm -r ~/rep3',
        explanation: 'rm -r supprime le répertoire rep3 ainsi que toute sa descendance.',
        quickCommand: 'rm -r ~/rep3',
        validate: (s, cmd) => cmd.includes('rm') && !getNodeAtPath(s, '/home/etudiant/rep3'),
      },
      {
        id: 'ex2-12',
        prompt: '12. Affichez le manuel de la commande useradd et commentez l’option -p.',
        hint: 'Tapez man useradd puis lisez attentivement la section sur -p.',
        solution: 'man useradd',
        explanation:
          'Réponse attendue par le prof : l’option -p attend un mot de passe DÉJÀ CHIFFRÉ (tel que retourné par crypt(3)), et NON un mot de passe en clair ! Passer du texte en clair bloque la connexion ; il faut utiliser passwd.',
        quickCommand: 'man useradd',
        validate: (_s, cmd) => cmd.includes('man') && cmd.includes('useradd'),
      },
    ],
  },
  {
    id: 'slide66-globbing',
    title: 'Slide 66 — Globbing & Tableau des Droits',
    source: 'Cours M. Sow · Slide 66',
    difficulty: 'Intermédiaire',
    description:
      'Testez les motifs de filtrage shell sur Ita1, ita1, Ita2, ita2, ita, Ita, itaadarissa, istaadarissa et vérifiez les droits de Dossier1, Dossier2 et Dossier3.',
    steps: [
      {
        id: 's66-1',
        prompt: '1. Placez-vous dans ~/globbing et listez tous les fichiers présents.',
        hint: 'cd ~/globbing && ls',
        solution: 'cd ~/globbing && ls',
        explanation: 'Le dossier contient exactement les 8 fichiers du cours : Ita, Ita1, Ita2, istaadarissa, ita, ita1, ita2, itaadarissa.',
        quickCommand: 'cd ~/globbing && ls',
        validate: (s) => s.cwd === '/home/etudiant/globbing',
      },
      {
        id: 's66-2',
        prompt: '2. Affichez uniquement les fichiers commençant par Ita ou ita suivis d’un seul caractère.',
        hint: 'Utilisez les crochets [Ii] et le joker ? (1 caractère).',
        solution: 'ls [Ii]ta?',
        explanation: 'Sélectionne exactement Ita1, Ita2, ita1, ita2 (4 caractères au total).',
        quickCommand: 'ls [Ii]ta?',
        validate: (_s, cmd) => cmd.includes('[Ii]ta?'),
      },
      {
        id: 's66-3',
        prompt: '3. Sélectionnez les fichiers contenant la chaîne exacte "ita" en minuscules.',
        hint: 'Encadrez ita avec des astérisques *.',
        solution: 'ls *ita*',
        explanation: 'Le shell est sensible à la casse : *ita* exclut Ita, Ita1, Ita2 et istaadarissa.',
        quickCommand: 'ls *ita*',
        validate: (_s, cmd) => cmd.includes('*ita*'),
      },
      {
        id: 's66-4',
        prompt: '4. Inspectez les droits actuels de Dossier1 (700), Dossier2 (550) et Dossier3 (755) dans ~.',
        hint: 'Utilisez ls -ld ~/Dossier*',
        solution: 'ls -ld ~/Dossier*',
        explanation:
          'Dossier1 (drwx------) : seul le propriétaire accède. Dossier2 (dr-xr-x---) : lecture/traversée sans écriture (w absent !). Dossier3 (drwxr-xr-x) : lecture et traversée pour tous.',
        quickCommand: 'ls -ld ~/Dossier*',
        validate: (_s, cmd) => cmd.includes('Dossier'),
      },
    ],
  },
  {
    id: 'slide67-synthese',
    title: 'Slide 67 — Contrôle de Synthèse (10 questions)',
    source: 'Cours M. Sow · Slide 67 (Sujet type examen)',
    difficulty: 'Avancé',
    description:
      'L’exercice complet de fin de cours : utilisateurs TRI/TSGE, déplacement /dev/*.C, chmod symbolique sur liage2, archivage/compression karim.tar.gz, kill xclock, tail /etc/passwd et passwd -d.',
    steps: [
      {
        id: 's67-1',
        prompt: '1. Créez les utilisateurs TRI et TSGE (avec répertoire personnel).',
        hint: 'useradd -m TRI && useradd -m TSGE',
        solution: 'useradd -m TRI && useradd -m TSGE',
        explanation: 'Les deux comptes sont ajoutés à /etc/passwd avec leurs répertoires /home/TRI et /home/TSGE.',
        quickCommand: 'useradd -m TRI && useradd -m TSGE',
        validate: (s) => s.users.some((u) => u.username === 'TRI') && s.users.some((u) => u.username === 'TSGE'),
      },
      {
        id: 's67-2',
        prompt: '2. Déplacez tous les fichiers finissant par .C de /dev vers /home/karim.',
        hint: 'Utilisez mv /dev/*.C /home/karim',
        solution: 'mv /dev/*.C /home/karim',
        explanation: 'Le joker *.C sélectionne pilote.C et clavier.C présents dans /dev.',
        quickCommand: 'mv /dev/*.C /home/karim',
        validate: (s) => getNodeAtPath(s, '/home/karim/pilote.C')?.type === 'file',
      },
      {
        id: 's67-3',
        prompt: '3. Créez le répertoire ~/liage2 puis donnez-lui les droits exacts drwx---r-x (705).',
        hint: 'mkdir ~/liage2 && chmod 705 ~/liage2 (ou chmod u=rwx,g=,o=rx ~/liage2).',
        solution: 'mkdir ~/liage2 && chmod 705 ~/liage2',
        explanation: 'u=rwx (7), g=--- (0), o=r-x (5) donne exactement drwx---r-x.',
        quickCommand: 'mkdir ~/liage2 && chmod 705 ~/liage2',
        validate: (s) => {
          const n = getNodeAtPath(s, '/home/etudiant/liage2');
          return n?.type === 'dir' && (n.mode & 0o777) === 0o705;
        },
      },
      {
        id: 's67-4',
        prompt: '4. Archivez /home/karim dans ~/karim.tar, compressez en .gz puis décompressez avec gunzip.',
        hint: 'tar -cvf ~/karim.tar /home/karim && gzip ~/karim.tar && gunzip ~/karim.tar.gz',
        solution: 'tar -cvf ~/karim.tar /home/karim && gzip ~/karim.tar && gunzip ~/karim.tar.gz',
        explanation: 'gzip transforme karim.tar en karim.tar.gz, et gunzip restitue karim.tar.',
        quickCommand: 'tar -cvf ~/karim.tar /home/karim && gzip ~/karim.tar && gunzip ~/karim.tar.gz',
        validate: (s) => getNodeAtPath(s, '/home/etudiant/karim.tar')?.type === 'file',
      },
      {
        id: 's67-5',
        prompt: '5. Affichez les processus (ps aux) et tuez le processus xclock (PID 296615).',
        hint: 'Repérez le PID 296615 avec ps aux puis exécutez kill -9 296615.',
        solution: 'kill -9 296615',
        explanation: 'kill -9 envoie SIGKILL au PID 296615 pour stopper xclock immédiatement.',
        quickCommand: 'kill -9 296615',
        validate: (s) => !s.processes.some((p) => p.pid === 296615),
      },
      {
        id: 's67-6',
        prompt: '6. Affichez les 13 dernières lignes du fichier /etc/passwd.',
        hint: 'Utilisez tail -n 13 /etc/passwd.',
        solution: 'tail -n 13 /etc/passwd',
        explanation: 'tail -n 13 permet d’inspecter les derniers utilisateurs créés.',
        quickCommand: 'tail -n 13 /etc/passwd',
        validate: (_s, cmd) => cmd.includes('tail') && cmd.includes('13') && cmd.includes('/etc/passwd'),
      },
      {
        id: 's67-7',
        prompt: '7. Supprimez le mot de passe de l’utilisateur TRI, puis supprimez le compte TSGE avec son dossier.',
        hint: 'passwd -d TRI && userdel -r TSGE',
        solution: 'passwd -d TRI && userdel -r TSGE',
        explanation: 'passwd -d vide le mot de passe (connexion sans mot de passe), userdel -r supprime le compte et /home/TSGE.',
        quickCommand: 'passwd -d TRI && userdel -r TSGE',
        validate: (s) => {
          const tri = s.users.find((u) => u.username === 'TRI');
          const tsge = s.users.find((u) => u.username === 'TSGE');
          return tri?.passwordState === '' && !tsge;
        },
      },
    ],
  },
  {
    id: 'tp0-ziguinchor',
    title: 'TP0 — Prise en main du système GNU/Linux',
    source: 'Université Assane Seck de Ziguinchor · TP0 / TP1',
    difficulty: 'Fondamental',
    description:
      'Toutes les manipulations exactes du TP0 : echo/guillemets, séries ncal (X/Y/Z), who/whoami, sections man (1,2,5,7), whatis/apropos, historique et complétion.',
    steps: [
      {
        id: 'tp0-1',
        prompt: '1. Affichez "bonjour" sans retour à la ligne (-n), puis "je veux 5$" sans interpréter $.',
        hint: 'echo -n bonjour && echo "je veux 5\\$"',
        solution: 'echo -n bonjour && echo "je veux 5\\$"',
        explanation: '-n supprime le saut de ligne final. Entre guillemets doubles, \\$ protège le caractère $ ; sinon utilisez des guillemets simples.',
        quickCommand: 'echo -n bonjour && echo "je veux 5\\$"',
        validate: (_s, cmd) => cmd.includes('echo') && cmd.includes('5'),
      },
      {
        id: 'tp0-2',
        prompt: '2. Testez la série ncal : jours juliens (-j), 3 mois (-3), numéros de semaine (-w) et mai 2001 (-d 2001-05).',
        hint: 'ncal -j && ncal -3 && ncal -w && ncal -d 2001-05',
        solution: 'ncal -j && ncal -3 && ncal -w && ncal -d 2001-05',
        explanation: '-j affiche les jours juliens, -3 trois mois, -w les semaines, -d AAAA-MM un mois précis.',
        quickCommand: 'ncal -j && ncal -3 && ncal -d 2001-05',
        validate: (_s, cmd) => cmd.includes('ncal'),
      },
      {
        id: 'tp0-3',
        prompt: '3. Exécutez whoami et who pour identifier votre session et les utilisateurs connectés.',
        hint: 'whoami && who',
        solution: 'whoami && who',
        explanation: 'whoami affiche votre login effectif ; who liste tous les terminaux/utilisateurs ouverts.',
        quickCommand: 'whoami && who',
        validate: (_s, cmd) => cmd.includes('who'),
      },
      {
        id: 'tp0-4',
        prompt: '4. Consultez man sur : ls, pwd, systemctl, ext2 (section 5), fork (section 2) et man (section 7).',
        hint: 'man 5 ext2 && man 2 fork && man 7 man',
        solution: 'man 5 ext2 && man 2 fork && man 7 man',
        explanation: 'Section 1=commandes, 2=appels système, 5=formats de fichiers, 7=conventions.',
        quickCommand: 'man 2 fork && man 5 ext2',
        validate: (_s, cmd) => cmd.includes('man') && (cmd.includes('2') || cmd.includes('5') || cmd.includes('7')),
      },
      {
        id: 'tp0-5',
        prompt: '5. Affichez la description courte de pwd (whatis) puis toutes les descriptions contenant pwd (apropos).',
        hint: 'whatis pwd && apropos pwd',
        solution: 'whatis pwd && apropos pwd',
        explanation: 'whatis (man -f) cherche le nom exact ; apropos (man -k) cherche par mot-clé dans les descriptions.',
        quickCommand: 'whatis pwd && apropos pwd',
        validate: (_s, cmd) => cmd.includes('whatis') || cmd.includes('apropos'),
      },
      {
        id: 'tp0-6',
        prompt: '6. Exécutez date, ré-exécutez la dernière commande via !! puis affichez history.',
        hint: 'Tapez date, puis !!, puis history.',
        solution: 'date && !! && history',
        explanation: '!! ré-exécute immédiatement la dernière commande de votre historique ; !N exécute la commande numéro N.',
        quickCommand: 'date',
        validate: (_s, cmd) => cmd.trim() === 'history' || cmd.trim() === '!!',
      },
    ],
  },
  {
    id: 'tp-projet',
    title: 'TP Complet — Manipulation PROJET (tp_linux.pdf)',
    source: 'tp_linux.pdf · Étapes 1 à 5 complètes',
    difficulty: 'Fondamental',
    description:
      'Toutes les étapes exactes de tp_linux.pdf : création PROJET/src/docs, création puis déplacement/copie de main.txt, notes.txt, doc.txt, fichiers cachés, chmod +x et 755, puis nettoyage.',
    steps: [
      {
        id: 'tpp-1',
        prompt: 'Étape 1a : Créez les dossiers PROJET/, PROJET/src/ et PROJET/docs/.',
        hint: 'mkdir -p ~/PROJET/src ~/PROJET/docs',
        solution: 'mkdir -p ~/PROJET/src ~/PROJET/docs',
        explanation: 'L’option -p crée PROJET et ses deux sous-dossiers d’un seul coup.',
        quickCommand: 'mkdir -p ~/PROJET/src ~/PROJET/docs',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/PROJET/src')?.type === 'dir' &&
          getNodeAtPath(s, '/home/etudiant/PROJET/docs')?.type === 'dir',
      },
      {
        id: 'tpp-2',
        prompt: 'Étape 1b : Créez trois fichiers main.txt, notes.txt et doc.txt (dans ~/PROJET).',
        hint: 'touch ~/PROJET/main.txt ~/PROJET/notes.txt ~/PROJET/doc.txt',
        solution: 'touch ~/PROJET/main.txt ~/PROJET/notes.txt ~/PROJET/doc.txt',
        explanation: 'touch crée les trois fichiers vides dans ~/PROJET.',
        quickCommand: 'touch ~/PROJET/main.txt ~/PROJET/notes.txt ~/PROJET/doc.txt',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/PROJET/main.txt')?.type === 'file' &&
          getNodeAtPath(s, '/home/etudiant/PROJET/notes.txt')?.type === 'file',
      },
      {
        id: 'tpp-3',
        prompt: 'Étape 2 : Déplacez main.txt dans src/, copiez notes.txt dans docs/, puis affichez les fichiers cachés.',
        hint: 'mv ~/PROJET/main.txt ~/PROJET/src/ && cp ~/PROJET/notes.txt ~/PROJET/docs/ && ls -la ~/PROJET',
        solution: 'mv ~/PROJET/main.txt ~/PROJET/src/ && cp ~/PROJET/notes.txt ~/PROJET/docs/ && ls -la ~/PROJET',
        explanation: 'mv déplace main.txt ; cp duplique notes.txt ; ls -la affiche les fichiers cachés (. et ..).',
        quickCommand: 'mv ~/PROJET/main.txt ~/PROJET/src/ && cp ~/PROJET/notes.txt ~/PROJET/docs/ && ls -la ~/PROJET',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/PROJET/src/main.txt')?.type === 'file' &&
          getNodeAtPath(s, '/home/etudiant/PROJET/docs/notes.txt')?.type === 'file',
      },
      {
        id: 'tpp-4',
        prompt: 'Étape 3 : Rendez main.txt exécutable (+x) et donnez les droits 755 au dossier PROJET.',
        hint: 'chmod +x ~/PROJET/src/main.txt && chmod 755 ~/PROJET',
        solution: 'chmod +x ~/PROJET/src/main.txt && chmod 755 ~/PROJET',
        explanation: 'chmod +x ajoute le bit d’exécution ; 755 donne rwxr-xr-x au dossier PROJET.',
        quickCommand: 'chmod +x ~/PROJET/src/main.txt && chmod 755 ~/PROJET',
        validate: (s) => {
          const proj = getNodeAtPath(s, '/home/etudiant/PROJET');
          const main = getNodeAtPath(s, '/home/etudiant/PROJET/src/main.txt');
          return Boolean(main && (main.mode & 0o111) !== 0) && (proj?.mode ?? 0) === 0o755;
        },
      },
      {
        id: 'tpp-5',
        prompt: 'Étape 4 : Supprimez PROJET entièrement.',
        hint: 'rmdir ne suffit pas car PROJET n’est pas vide : utilisez rm -rf ~/PROJET.',
        solution: 'rm -rf ~/PROJET',
        explanation: 'rm -rf supprime récursivement et sans confirmation le dossier PROJET et tout son contenu (Étape 5 : différence avec rmdir qui ne supprime que les dossiers vides !).',
        quickCommand: 'rm -rf ~/PROJET',
        validate: (s, cmd) => cmd.includes('rm') && !getNodeAtPath(s, '/home/etudiant/PROJET'),
      },
    ],
  },
  {
    id: 'recherche-fichiers',
    title: 'Recherche Avancée — find, which, whereis, grep',
    source: 'La recherche de fichiers sur Linux.pdf & Cours slides 55–63',
    difficulty: 'Avancé',
    description:
      'Mettre en pratique find (-type, -size, -user, -exec), grep avec regex et les commandes de localisation d’exécutables.',
    steps: [
      {
        id: 'rf-1',
        prompt: '1. Localisez l’emplacement du binaire passwd avec which et whereis.',
        hint: 'which passwd && whereis passwd',
        solution: 'which passwd && whereis passwd',
        explanation: 'which retourne le chemin exact dans $PATH ; whereis ajoute les pages de manuel.',
        quickCommand: 'which passwd && whereis passwd',
        validate: (_s, cmd) => cmd.includes('which') || cmd.includes('whereis'),
      },
      {
        id: 'rf-2',
        prompt: '2. Comptez combien de fichiers spéciaux de type caractère (-type c) existent dans /dev.',
        hint: 'Utilisez find /dev -type c suivi d’un tube vers wc -l.',
        solution: 'find /dev -type c | wc -l',
        explanation: 'find filtre les périphériques caractère (tty, null, zero, random) et wc -l les dénombre.',
        quickCommand: 'find /dev -type c | wc -l',
        validate: (_s, cmd) => cmd.includes('find') && cmd.includes('/dev') && cmd.includes('-type c'),
      },
      {
        id: 'rf-3',
        prompt: '3. Trouvez les fichiers appartenant à l’utilisateur toure de taille supérieure à 1000 blocs.',
        hint: 'find /home -size +1000 -user toure 2>/dev/null',
        solution: 'find /home -size +1000 -user toure 2>/dev/null',
        explanation: '+1000 signifie strictement supérieur à 1000 blocs (512 Ko). Trouve /home/toure/bigdata.bin.',
        quickCommand: 'find /home -size +1000 -user toure 2>/dev/null',
        validate: (_s, cmd) => cmd.includes('find') && cmd.includes('toure') && cmd.includes('1000'),
      },
      {
        id: 'rf-4',
        prompt: '4. Dans ~/carnet-adresse, affichez les numéros de lignes des contacts habitant Ziguinchor.',
        hint: 'Utilisez grep -n "Ziguinchor" ~/carnet-adresse.',
        solution: 'grep -n "Ziguinchor" ~/carnet-adresse',
        explanation: '-n affiche le numéro de ligne devant chaque résultat.',
        quickCommand: 'grep -n "Ziguinchor" ~/carnet-adresse',
        validate: (_s, cmd) => cmd.includes('grep') && cmd.includes('Ziguinchor'),
      },
      {
        id: 'rf-5',
        prompt: '5. Affichez toutes les lignes de ~/carnet-adresse qui NE contiennent PAS "Dakar".',
        hint: 'Utilisez l’option d’inversion -v de grep.',
        solution: 'grep -v "Dakar" ~/carnet-adresse',
        explanation: 'grep -v inverse le filtre : seules les lignes sans le motif sont conservées.',
        quickCommand: 'grep -v "Dakar" ~/carnet-adresse',
        validate: (_s, cmd) => cmd.includes('grep') && cmd.includes('-v') && cmd.includes('Dakar'),
      },
    ],
  },
  {
    id: 'defis-experts',
    title: 'Défis Experts — SUID, Sticky Bit, Inodes & Pipelines',
    source: 'Compléments Experts LinuxLab',
    difficulty: 'Expert',
    description:
      'Des épreuves avancées pour impressionner votre professeur : liens physiques vs symboliques, droits spéciaux et pipelines d’administration.',
    steps: [
      {
        id: 'exp-1',
        prompt: '1. Créez un lien physique lien_dur et un lien symbolique lien_sym vers ~/test.txt, puis comparez leurs inodes avec ls -li.',
        hint: 'ln ~/test.txt ~/lien_dur && ln -s ~/test.txt ~/lien_sym && ls -li ~/test.txt ~/lien_*',
        solution: 'ln ~/test.txt ~/lien_dur && ln -s ~/test.txt ~/lien_sym && ls -li ~/test.txt ~/lien_*',
        explanation: 'lien_dur possède exactement le même numéro d’inode que test.txt, alors que lien_sym possède un nouvel inode !',
        quickCommand: 'ln ~/test.txt ~/lien_dur && ln -s ~/test.txt ~/lien_sym && ls -li ~/test.txt ~/lien_*',
        validate: (s) =>
          getNodeAtPath(s, '/home/etudiant/lien_dur', false)?.type === 'file' &&
          getNodeAtPath(s, '/home/etudiant/lien_sym', false)?.type === 'symlink',
      },
      {
        id: 'exp-2',
        prompt: '2. Créez un dossier ~/partage et appliquez-lui le Sticky Bit avec droits complets (1777).',
        hint: 'mkdir ~/partage && chmod 1777 ~/partage',
        solution: 'mkdir ~/partage && chmod 1777 ~/partage',
        explanation: '1777 (drwxrwxrwt) reproduit exactement le comportement de /tmp : chacun ne peut supprimer que ses propres fichiers.',
        quickCommand: 'mkdir ~/partage && chmod 1777 ~/partage',
        validate: (s) => {
          const n = getNodeAtPath(s, '/home/etudiant/partage');
          return n?.type === 'dir' && n.mode === 0o1777;
        },
      },
      {
        id: 'exp-3',
        prompt: '3. Extrayez uniquement la liste triée des logins (colonne 1) de /etc/passwd avec cut et sort.',
        hint: 'cut -d: -f1 /etc/passwd | sort',
        solution: 'cut -d: -f1 /etc/passwd | sort',
        explanation: 'cut découpe sur le séparateur : et garde le champ 1, puis sort trie alphabétiquement.',
        quickCommand: 'cut -d: -f1 /etc/passwd | sort',
        validate: (_s, cmd) => cmd.includes('cut') && cmd.includes('sort') && cmd.includes('/etc/passwd'),
      },
    ],
  },
];
