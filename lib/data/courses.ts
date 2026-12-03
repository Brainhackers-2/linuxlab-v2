export interface CourseTable {
  headers: string[];
  rows: string[][];
}

export interface CourseExample {
  command: string;
  explanation: string;
  expectedOutput?: string;
}

export interface CourseSection {
  id: string;
  title: string;
  summary: string;
  keyPoints?: string[];
  examples?: CourseExample[];
  table?: CourseTable;
  examTrap?: string;
  expertTip?: string;
}

export interface CourseModule {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  sourceRef: string;
  duration: string;
  level: 'Fondamental' | 'Intermédiaire' | 'Avancé' | 'Expert';
  sections: CourseSection[];
}

export const COURSE_MODULES: CourseModule[] = [
  {
    id: 'fondamentaux',
    number: '01',
    title: 'Histoire, Architecture & Arborescence FHS',
    subtitle: 'Origines Unix/GNU/Linux, licence GPL, noyau, shell, prompt et hiérarchie des répertoires.',
    sourceRef: 'Cours M. Sow (slides 1–20) · Cours Sfax (chap. 1–2)',
    duration: '20 min',
    level: 'Fondamental',
    sections: [
      {
        id: 'histoire-gpl',
        title: 'Des origines UNIX (1969) à GNU/Linux (1991)',
        summary:
          'Comprendre la naissance d’Unix aux laboratoires Bell, la séparation System V / BSD, le projet GNU de Richard Stallman et le noyau Linux créé par Linus Torvalds.',
        keyPoints: [
          '1969 : Ken Thompson crée Unix (réécrit en langage C avec Dennis Ritchie en 1973 pour devenir portable).',
          '1984 : Richard Stallman lance le projet GNU (compilateur GCC, outils système) et définit les 4 libertés du logiciel libre (exécuter, étudier, redistribuer, améliorer).',
          '1991 : Linus Torvalds publie le noyau Linux 0.01 sous licence GPL (copyleft : toute modification redistribuée doit rester libre).',
          'Notation des versions du noyau : avant 2.6, un second chiffre pair = stable (2.4), impair = développement (2.5). Après 2.6, schéma X.Y.Z continu.',
          'Architecture en 4 couches : Matériel → Noyau (Kernel : gestion CPU, RAM, disques, appels système) → Shell (sh, bash, ksh, csh, tcsh) → Applications & X-Window.',
        ],
        expertTip:
          'Si le prof demande la différence entre GNU et Linux : Linux est uniquement le noyau (kernel), tandis que GNU fournit les bibliothèques (glibc), le compilateur (gcc) et les utilitaires (ls, cp, bash). On parle donc de système GNU/Linux.',
      },
      {
        id: 'prompt-fhs',
        title: 'Prompt, partitions vitales et arborescence FHS',
        summary:
          'Décrypter l’invite de commande, les deux partitions minimales à l’installation et le rôle de chaque répertoire racine.',
        keyPoints: [
          'Prompt type [etudiant@linuxlab ~]$ : utilisateur @ machine, répertoire courant (~ = /home/etudiant), et privilège ($ = utilisateur standard, # = super-utilisateur root).',
          'Partitions obligatoires pour installer Linux : la partition racine / (ext4) et la partition d’échange swap (extension de la RAM sur disque).',
          'Raccourcis de chemins : / (racine), . (répertoire courant), .. (répertoire parent), ~ (répertoire personnel de l’utilisateur).',
        ],
        table: {
          headers: ['Répertoire', 'Rôle exact dans le système Linux (FHS)'],
          rows: [
            ['/', 'Racine unique de toute l’arborescence (contrairement aux lettres C:\\, D:\\ sous Windows)'],
            ['/bin & /sbin', 'Commandes essentielles (/bin pour tous, /sbin pour l’administration système)'],
            ['/etc', 'Fichiers de configuration du système (passwd, shadow, group, fstab, inittab)'],
            ['/home', 'Répertoires personnels des utilisateurs (/home/etudiant, /home/karim)'],
            ['/root', 'Répertoire personnel du super-utilisateur root (droits stricts 700 / drwx------)'],
            ['/dev', 'Fichiers spéciaux de périphériques (disques bloc sda/hda, terminaux caractère tty)'],
            ['/tmp', 'Fichiers temporaires accessibles à tous avec Sticky Bit (1777 / drwxrwxrwt)'],
            ['/usr/share & /usr/include', 'Documentation, pages man (/usr/share/man) et en-têtes C (/usr/include/*.h)'],
            ['/var/log', 'Journaux système (logs), files d’attente et données variables'],
          ],
        },
        examples: [
          {
            command: 'pwd && ls -la /',
            explanation: 'Affiche le répertoire courant puis liste la racine avec les fichiers cachés et détails.',
          },
          {
            command: 'uname -a',
            explanation: 'Affiche toutes les informations du noyau (nom, hôte, version du kernel, architecture x86_64).',
          },
        ],
      },
    ],
  },
  {
    id: 'fichiers-navigation',
    number: '02',
    title: 'Manipulation de Fichiers, Wildcards & Redirections',
    subtitle: 'Naviguer, créer, copier, déplacer, filtrer le texte, maîtriser le globbing et les pipes.',
    sourceRef: 'Cours M. Sow (slides 21–34, 66) · TP0 · Exercices Pratiques',
    duration: '25 min',
    level: 'Fondamental',
    sections: [
      {
        id: 'crud-fichiers',
        title: 'Création, copie, déplacement et suppression sécurisée',
        summary:
          'Maîtriser les options indispensables de ls, mkdir, rmdir, touch, cp, mv et rm pour manipuler des arborescences sans erreur.',
        keyPoints: [
          'Enchaîner plusieurs commandes sur une ligne : point-virgule ; (exécute tout à la suite) ou && (exécute la suite uniquement si la précédente réussit).',
          'mkdir -p a/b/c crée les répertoires parents manquants automatiquement. rmdir ne supprime qu’un répertoire vide ; sinon utiliser rm -r.',
          'cp -R (ou -r) est obligatoire pour copier un répertoire. -p préserve les permissions et horodatages, -i demande confirmation.',
          'mv sert à la fois à déplacer et à renommer. Option -b crée une sauvegarde (fichier~) si la cible existe, -u ne déplace que si la source est plus récente.',
        ],
        examples: [
          {
            command: 'mkdir -p PROJET/src PROJET/docs && tree PROJET',
            explanation: 'Crée toute l’arborescence du TP PROJET en une seule commande et l’affiche.',
          },
          {
            command: 'head -n 18 ~/Desktop/tuto.txt | tail -n 10',
            explanation: 'Pipeline classique du cours (slide 33) : extrait exactement les lignes 9 à 18 de tuto.txt.',
          },
          {
            command: 'wc -l -w ~/test.txt',
            explanation: 'Compte le nombre de lignes (-l) et de mots (-w). Autres options : -c (octets), -m (caractères), -L (ligne la plus longue).',
          },
        ],
      },
      {
        id: 'globbing-wildcards',
        title: 'Jokers du shell (Globbing) — Exercice Slide 66',
        summary:
          'Distinguer précisément les métacaractères du shell (*, ?, [...], [!...] / [^...]) des expressions régulières de grep.',
        keyPoints: [
          '* : remplace zéro, un ou plusieurs caractères quelconques.',
          '? : remplace exactement UN seul caractère quelconque.',
          '[abc] ou [a-z] : exactement UN caractère appartenant à la liste ou l’intervalle.',
          '[!abc] ou [^abc] : exactement UN caractère N’appartenant PAS à la liste.',
        ],
        table: {
          headers: ['Motif sur ~/globbing (Ita1, ita1, Ita2, ita2, ita, Ita, itaadarissa, istaadarissa)', 'Fichiers sélectionnés'],
          rows: [
            ['ls [Ii]ta*', 'Ita, Ita1, Ita2, ita, ita1, ita2, itaadarissa (commence par Ita ou ita)'],
            ['ls [Ii]ta?', 'Ita1, Ita2, ita1, ita2 (4 caractères exactement, finit par 1 caractère)'],
            ['ls [Ii]ta[!1]*', 'Ita, Ita2, ita, ita2, itaadarissa (4e car. différent de 1, ATTENTION : exclut Ita/ita si ? requis)'],
            ['ls *ita*', 'ita, ita1, ita2, itaadarissa (sensible à la casse : exclut Ita*)'],
            ['ls [a-z]*[0-9]', 'ita1, ita2 (commence par minuscule, finit par chiffre)'],
          ],
        },
        examTrap:
          'Ne confondez jamais le globbing du shell (* = n’importe quoi) avec la regex de grep (* = 0 ou plusieurs répétitions du caractère précédent) !',
      },
      {
        id: 'redirections-expert',
        title: 'Maîtrise Expert : Flux standard (0, 1, 2), Pipes & Tee',
        summary:
          'Contrôler l’entrée standard (stdin=0), la sortie standard (stdout=1) et la sortie d’erreur (stderr=2) comme un administrateur système.',
        keyPoints: [
          'cmd > fichier : redirige stdout en écrasant le fichier. cmd >> fichier : ajoute en fin de fichier.',
          'cmd 2> /dev/null : jette les messages d’erreur ("Permission denied") dans le trou noir /dev/null (indispensable avec find /).',
          'cmd > log.txt 2>&1 (ou &> log.txt) : fusionne stdout et stderr dans le même fichier.',
          'cmd | tee copie.txt : affiche le résultat à l’écran ET l’enregistre dans copie.txt simultanément.',
        ],
        examples: [
          {
            command: 'sort -r ~/carnet-adresse | head -n 3',
            explanation: 'Trie le carnet en ordre inverse puis affiche les 3 premières lignes.',
          },
          {
            command: 'cut -d: -f1,7 /etc/passwd | head -n 5',
            explanation: 'Extrait les colonnes 1 (login) et 7 (shell) séparées par : dans /etc/passwd.',
          },
        ],
      },
    ],
  },
  {
    id: 'permissions-droits',
    number: '03',
    title: 'Permissions, Octal, Umask & Droits Spéciaux',
    subtitle: 'r/w/x sur fichiers vs répertoires, chmod, chown, chgrp, umask, SUID, SGID et Sticky Bit.',
    sourceRef: 'Cours M. Sow (slides 35–44, 66) · Compléments Experts',
    duration: '25 min',
    level: 'Intermédiaire',
    sections: [
      {
        id: 'rwx-fichier-vs-dossier',
        title: 'Effet de r, w, x : Fichier vs Répertoire (Piège classique !)',
        summary:
          'La signification des droits change radicalement selon qu’il s’agisse d’un fichier ordinaire ou d’un répertoire.',
        table: {
          headers: ['Droit', 'Valeur octale', 'Sur un FICHIER', 'Sur un RÉPERTOIRE'],
          rows: [
            ['r (Read)', '4', 'Lire le contenu (cat, head, cp)', 'Lister les noms présents (ls)'],
            ['w (Write)', '2', 'Modifier ou écraser le contenu', 'Créer, renommer ou supprimer des fichiers dedans (si x aussi)'],
            ['x (Execute)', '1', 'Exécuter comme programme/script', 'Traverser / entrer dedans (cd) et accéder aux inodes'],
          ],
        },
        keyPoints: [
          'Pour supprimer un fichier dans un dossier, on n’a PAS besoin du droit w sur le fichier : il faut les droits w + x sur le RÉPERTOIRE parent !',
          'Si un répertoire a le droit r mais pas x (ex: r-- = 4), ls affiche les noms mais ls -l échoue sur les métadonnées et cd est refusé.',
        ],
        examples: [
          {
            command: 'chmod 750 ~/Dossier1 && stat ~/Dossier1',
            explanation: 'Donne rwx au propriétaire, r-x au groupe, rien aux autres, puis inspecte les métadonnées.',
          },
          {
            command: 'chmod g=u ~/app.php && ls -l ~/app.php',
            explanation: 'Notation symbolique du cours : attribue au groupe exactement les mêmes droits que le propriétaire.',
          },
        ],
      },
      {
        id: 'special-bits-umask',
        title: 'Droits spéciaux (4000, 2000, 1000) & Umask',
        summary:
          'Comprendre pourquoi /tmp est en drwxrwxrwt (1777), pourquoi /bin/passwd est en -rwsr-xr-x (4755), et comment Linux calcule les droits à la création.',
        keyPoints: [
          'SUID (4000, lettre s sur u) : un exécutable s’exécute avec les droits de son propriétaire (ex: /bin/passwd s’exécute en root pour modifier /etc/shadow).',
          'SGID (2000, lettre s sur g) : sur un dossier, les nouveaux fichiers héritent automatiquement du groupe du dossier (travail collaboratif).',
          'Sticky Bit (1000, lettre t sur o) : sur un dossier partagé comme /tmp (1777), tout le monde peut créer des fichiers mais SEUL le propriétaire d’un fichier (ou root) peut le supprimer.',
          'umask (souvent 0022) : masque soustrait aux droits maximaux par défaut (666 pour un fichier → 644 ; 777 pour un dossier → 755).',
        ],
        examples: [
          {
            command: 'ls -ld /tmp /root /bin/passwd',
            explanation: 'Compare le Sticky Bit (drwxrwxrwt) de /tmp, le mode privé (drwx------) de /root et le SUID (-rwsr-xr-x) de passwd.',
          },
          {
            command: 'umask',
            explanation: 'Affiche le masque de création par défaut (0022 → fichiers créés en 644, dossiers en 755).',
          },
        ],
        examTrap:
          'Un "S" ou "T" MAJUSCULE dans ls -l (ex: drwx-----T) signifie que le bit spécial est activé MAIS que le droit x sous-jacent est absent !',
      },
    ],
  },
  {
    id: 'utilisateurs-groupes',
    number: '04',
    title: 'Utilisateurs, Groupes & Comptes Système',
    subtitle: 'Anatomie de /etc/passwd, /etc/shadow, /etc/group et gestion complète des comptes.',
    sourceRef: 'Cours M. Sow (slides 45–54, 65, 67) · Aide-mémoire',
    duration: '20 min',
    level: 'Intermédiaire',
    sections: [
      {
        id: 'passwd-shadow-group',
        title: 'Décoder /etc/passwd, /etc/shadow et /etc/group',
        summary:
          'Connaître les 7 champs de /etc/passwd, les indicateurs de mot de passe et la différence entre groupe primaire et groupes secondaires.',
        keyPoints: [
          'Format de /etc/passwd (7 champs séparés par :) : login : mot-de-passe : UID : GID : commentaire/GECOS : répertoire_perso : shell.',
          'Signification du champ 2 (mot de passe) : x = chiffré dans /etc/shadow ; * = compte système bloqué ; !! = compte créé sans mot de passe ; ! = verrouillé ; vide = AUCUN mot de passe (connexion sans mot de passe avec passwd -d !).',
          'UID 0 = root (super-utilisateur). UID 1–999 = comptes système/services. UID ≥ 1000 = utilisateurs humains.',
          'Format de /etc/group : nom_groupe : mot_de_passe : GID : liste_membres_secondaires (séparés par virgule).',
        ],
        examples: [
          {
            command: 'tail -n 5 /etc/passwd',
            explanation: 'Affiche les 5 derniers comptes créés dans la base des utilisateurs.',
          },
          {
            command: 'id etudiant && groups etudiant',
            explanation: 'Affiche l’UID, le GID principal et tous les groupes secondaires d’un utilisateur.',
          },
        ],
      },
      {
        id: 'gestion-comptes',
        title: 'useradd, usermod, userdel, groupadd, passwd',
        summary:
          'Maîtriser toutes les commandes d’administration des comptes exigées dans l’Exercice 2 (slide 65) et le Slide 67.',
        keyPoints: [
          'useradd -m -g grp1 -G grp2,grp3 -s /bin/bash login : crée l’utilisateur avec son /home (-m), groupe principal (-g) et groupes secondaires (-G).',
          'ATTENTION piège d’examen (Slide 65 Q12) : useradd -p MOTDEPASSE attend un hash déjà chiffré (crypt), jamais un mot de passe en clair ! Utiliser passwd login.',
          'usermod -aG groupe user : AJOUTE (-a) un groupe secondaire sans écraser les groupes existants (-G seul écraserait les anciens !).',
          'usermod -e AAAA-MM-JJ user : fixe une date d’expiration du compte. passwd -d user : supprime le mot de passe.',
          'userdel -r user : supprime l’utilisateur ET son répertoire personnel (/home/user).',
        ],
        examples: [
          {
            command: 'groupadd dev && useradd -m -G dev alice && id alice',
            explanation: 'Crée le groupe dev, ajoute alice avec dossier personnel et vérifie son appartenance.',
          },
        ],
      },
    ],
  },
  {
    id: 'recherche-regex-archivage',
    number: '05',
    title: 'Recherche (find, which, whereis), Grep & Archivage (tar)',
    subtitle: 'Trouver n’importe quel fichier, filtrer avec les regex et compresser des archives.',
    sourceRef: 'Cours M. Sow (slides 55–77) · La recherche de fichiers · Exercices',
    duration: '25 min',
    level: 'Intermédiaire',
    sections: [
      {
        id: 'which-whereis-locate-find',
        title: 'which, whereis, locate vs find',
        summary:
          'Savoir choisir instantanément le bon outil de recherche selon qu’on cherche un exécutable, une page de manuel ou un fichier par ses attributs.',
        table: {
          headers: ['Commande', 'Fonctionnement et usage exact'],
          rows: [
            ['which cmd', 'Cherche le chemin exact d’un exécutable dans la variable $PATH (ex: /bin/ls)'],
            ['whereis cmd', 'Localise le binaire, les sources et les pages man (ex: whereis -u -M ... -f *)'],
            ['locate motif', 'Recherche ultra-rapide dans une base indexée (mise à jour par updatedb)'],
            ['find chemin critères', 'Parcourt le disque en temps réel par nom, type, taille, propriétaire, droits, date'],
          ],
        },
        examples: [
          {
            command: "find /dev -type c | wc -l",
            explanation: 'Compte le nombre de fichiers spéciaux en mode caractère dans /dev (exercice PDF recherche).',
          },
          {
            command: "find /home -size +1000 -user toure 2>/dev/null",
            explanation: 'Trouve les fichiers appartenant à toure dépassant 1000 blocs, en masquant les erreurs.',
          },
        ],
      },
      {
        id: 'grep-regex',
        title: 'grep & Expressions Régulières (Regex)',
        summary:
          'Extraire des motifs complexes dans les fichiers et les flux grâce aux options et métacaractères.',
        keyPoints: [
          'Options clés : -i (ignorer casse), -v (inverser : lignes NE contenant PAS), -c (compter), -n (numéros de ligne), -w (mot entier), -x (ligne entière), -l (noms des fichiers seulement).',
          'Ancres : ^ (début de ligne) et $ (fin de ligne). Ex: ^$ désigne une ligne vide !',
          'Quantificateurs : . (1 caractère), * (0 ou n fois), + (1 ou n fois), ? (0 ou 1 fois), \\{n\\} (exactement n fois).',
          'Classes : [0-9] (un chiffre), [^0-9] (tout sauf un chiffre).',
        ],
        examples: [
          {
            command: 'grep -n "Ziguinchor" ~/carnet-adresse',
            explanation: 'Affiche les lignes contenant Ziguinchor avec leur numéro de ligne.',
          },
          {
            command: 'grep -v "Dakar" ~/carnet-adresse',
            explanation: 'Affiche toutes les personnes qui n’habitent PAS à Dakar.',
          },
        ],
      },
      {
        id: 'tar-compression',
        title: 'Archivage (tar) et Compression (gzip, bzip2, zip, 7z)',
        summary:
          'Ne plus jamais confondre archivage (regrouper plusieurs fichiers en un seul .tar) et compression (réduire la taille en .gz, .bz2, .xz).',
        keyPoints: [
          'tar regroupe sans compresser par défaut (-c créer, -x extraire, -t lister, -r ajouter, -u mettre à jour, -f nom_archive, -v verbeux, -C dossier_cible).',
          'Compression intégrée à tar : -z pour gzip (.tar.gz / .tgz), -j pour bzip2 (.tar.bz2).',
          'Outils autonomes : gzip / gunzip / gzcat | bzip2 / bunzip2 / bzcat / bzgrep / bzip2recover | zip / unzip / zipcloak | 7z | unrar.',
        ],
        examples: [
          {
            command: 'tar -czvf projet.tar.gz ~/globbing && tar -tzf projet.tar.gz',
            explanation: 'Crée une archive compressée gzip puis liste son contenu sans l’extraire.',
          },
        ],
      },
    ],
  },
  {
    id: 'noyau-disques-inodes',
    number: '06',
    title: 'Système de Fichiers, Inodes, Disques & Liens',
    subtitle: 'Structure ext2, calcul des 13 pointeurs d’inode, liens physiques vs symboliques, périphériques /dev.',
    sourceRef: 'Cours Sfax (chap. 4–5) · Aide-mémoire',
    duration: '25 min',
    level: 'Avancé',
    sections: [
      {
        id: 'inodes-ext2',
        title: 'Organisation sur disque & Anatomie d’un Inode',
        summary:
          'Comprendre comment Linux stocke un fichier en séparant son nom (dans le répertoire) de ses métadonnées (dans l’inode).',
        keyPoints: [
          '4 zones d’une partition ext2 : Boot Bloc (amorçage) → Super Bloc (taille, nombre d’inodes/blocs libres) → Liste d’Inodes → Blocs de Données.',
          'Un inode contient : type, droits, UID, GID, taille, timestamps, compteur de liens physiques et 13 pointeurs d’adresses de blocs (PAS le nom du fichier !).',
          'Les 13 pointeurs d’un inode : 10 directs + 1 simple indirect + 1 double indirect + 1 triple indirect.',
          'Formule d’examen (avec blocs de 1 Ko et adresses de 4 octets = 256 pointeurs/bloc) : (10 + 256 + 256² + 256³) × 1 Ko ≈ 16 Go taille max d’un fichier !',
        ],
        examples: [
          {
            command: 'ls -i ~/test.txt && stat ~/test.txt',
            explanation: 'Affiche le numéro d’inode et le compteur de liens physiques du fichier.',
          },
        ],
      },
      {
        id: 'liens-dev-montage',
        title: 'Liens physiques vs symboliques, /dev & Montage',
        summary:
          'Maîtriser ln vs ln -s, la différence bloc/caractère, le partitionnement MBR et /etc/fstab.',
        table: {
          headers: ['Critère', 'Lien physique (ln cible lien)', 'Lien symbolique (ln -s cible lien)'],
          rows: [
            ['Numéro d’inode', 'Identique à la cible (même fichier sur disque)', 'Nouvel inode distinct (raccourci pointant sur le chemin)'],
            ['Suppression cible', 'Les données restent intactes tant que liens > 0', 'Lien cassé ("dangling link")'],
            ['Sur un répertoire', 'Interdit (pour éviter les boucles)', 'Autorisé'],
            ['Inter-partitions', 'Impossible (inodes locaux à une partition)', 'Possible entre systèmes de fichiers différents'],
          ],
        },
        keyPoints: [
          'Fichiers spéciaux /dev : mode bloc (b, accès aléatoire par tampons : disques IDE hda..hdd, SATA/SCSI/USB sda..sdz) vs mode caractère (c, flux d’octets : claviers, tty, /dev/null).',
          'Partitionnement MBR : maximum 4 partitions primaires (1 à 4), ou 3 primaires + 1 étendue contenant des lecteurs logiques numérotés à partir de 5 (ex: sda5).',
          'Montage : mkfs -t ext4 /dev/sda1 formate ; mount /dev/sda1 /mnt attache ; /etc/fstab automatise au démarrage ; df -h affiche l’occupation.',
        ],
        examples: [
          {
            command: 'ls -l /dev/sda* /dev/tty1 && cat /etc/fstab',
            explanation: 'Observe les lettres b (bloc) et c (caractère) dans /dev et la table de montage statique.',
          },
        ],
      },
    ],
  },
  {
    id: 'processus-boot-memoire',
    number: '07',
    title: 'Démarrage, Processus, Signaux & Gestion Mémoire',
    subtitle: 'Séquence de boot, Runlevels & systemd, fork/exec/wait/exit, signaux kill, Swapping & Clock Paging.',
    sourceRef: 'Cours Sfax (chap. 3, 6, 7) · Cours M. Sow (slides 29–30)',
    duration: '25 min',
    level: 'Avancé',
    sections: [
      {
        id: 'boot-runlevels',
        title: 'Séquence de démarrage & Niveaux d’exécution (Runlevels)',
        summary:
          'Suivre pas à pas ce qui se passe entre l’appui sur le bouton d’alimentation et l’invite de connexion.',
        keyPoints: [
          'Chaîne de boot : BIOS/UEFI → MBR (512 octets) → Chargeur (GRUB/LILO) charge le noyau vmlinuz + initrd.img → /sbin/init (PID 1) lit /etc/inittab (ou systemd).',
          'Runlevels SysVinit : 0 (Arrêt/Halt), 1 (Mono-utilisateur / maintenance), 2 (Multi-user sans réseau), 3 (Multi-user texte complet), 5 (Multi-user graphique X11), 6 (Redémarrage).',
          'Scripts de service dans /etc/rcX.d/ : SxxNom (Start au niveau X dans l’ordre xx) et KxxNom (Kill). Gestion via service, chkconfig ou systemctl (systèmes modernes).',
        ],
        examples: [
          {
            command: 'cat /etc/inittab && systemctl',
            explanation: 'Inspecte le niveau d’exécution par défaut et les unités de services actives.',
          },
        ],
      },
      {
        id: 'processus-signaux-memoire',
        title: 'Cycle de vie des processus, Signaux & Mémoire virtuelle',
        summary:
          'Comprendre la création fork()/exec()/wait(), les processus zombies, l’ordonnancement et le remplacement de pages.',
        keyPoints: [
          'Un processus possède : Code (Text), Données/BSS, Pile (Stack) et un PID/PPID. fork() duplique le père (retourne 0 au fils, PID du fils au père) ; exec() remplace l’image ; wait() attend le fils.',
          'État Zombie (Z) : processus terminé dont le père n’a pas encore lu le code de retour via wait().',
          'Signaux essentiels : SIGHUP (1, recharger conf), SIGINT (2, Ctrl+C), SIGQUIT (3), SIGKILL (9, arrêt forcé non interceptable), SIGSEGV (11, erreur mémoire), SIGTERM (15, arrêt propre par défaut).',
          'Ordonnancement : temps partagé Round Robin (tourniquet). Priorité dynamique = CPU_usage + nice (-20 haute à +19 basse) + priorité de base.',
          'Mémoire virtuelle : Swapper (déplace des processus entiers) vs Paging Daemon (toutes les 250 ms, algorithme de l’Horloge à 2 aiguilles jusqu’au seuil lotsfree). Éviter le Thrashing (écroulement par pagination excessive).',
        ],
        examples: [
          {
            command: 'ps aux',
            explanation: 'Affiche tous les processus avec USER, PID, %CPU, %MEM, VSZ, RSS, STAT et COMMAND.',
          },
          {
            command: 'kill -9 296615 && ps aux',
            explanation: 'Envoie SIGKILL (9) au processus xclock (exercice slide 67) puis vérifie sa disparition.',
          },
        ],
      },
    ],
  },
  {
    id: 'masterclass-expert',
    number: '08',
    title: 'Masterclass Expert : Bash Scripting, awk/sed & Administration',
    subtitle: 'Aller au-delà du cours : scripts Bash automatisés, cut/awk/sed, variables PATH/PS1 et man sections.',
    sourceRef: 'TP0 (man sections, PS1) · Bonus Expert LinuxLab',
    duration: '20 min',
    level: 'Expert',
    sections: [
      {
        id: 'man-sections-vars',
        title: 'Sections du manuel (man 1..8) et Variables d’environnement',
        summary:
          'Maîtriser les subtilités du TP0 : numéros de sections du manuel, différence entre guillemets simples et doubles, et personnalisation de PS1.',
        table: {
          headers: ['Section man', 'Domaine couvert', 'Exemple concret'],
          rows: [
            ['1', 'Commandes utilisateur exécutables', 'man 1 ls'],
            ['2', 'Appels système du noyau (Syscalls)', 'man 2 fork'],
            ['3', 'Fonctions des bibliothèques C', 'man 3 printf'],
            ['4', 'Fichiers spéciaux (/dev)', 'man 4 null'],
            ['5', 'Formats de fichiers de config', 'man 5 passwd / man 5 ext2'],
            ['7', 'Conventions et vues d’ensemble', 'man 7 man'],
            ['8', 'Commandes d’administration (root)', 'man 8 useradd'],
          ],
        },
        keyPoints: [
          'Guillemets doubles "..." interprètent les variables ($HOME, $USER), alors que les guillemets simples \'...\' protègent tout littéralement.',
          'Pour afficher littéralement 5$ : echo "je veux 5\\$" ou echo \'je veux 5$\'.',
          'PS1 contrôle l’apparence du prompt (\\u = utilisateur, \\h = hôte, \\W = dossier courant, \\$ = $ ou #).',
        ],
        examples: [
          {
            command: 'man 2 fork',
            explanation: 'Consulte la section 2 (appel système) pour fork().',
          },
          {
            command: 'echo "Utilisateur: $USER | Dossier: $PWD"',
            explanation: 'Teste l’expansion des variables d’environnement dans les guillemets doubles.',
          },
        ],
      },
      {
        id: 'bash-awk-sed',
        title: 'Scripts Bash, cut/awk/sed & Réflexes pour épater le prof',
        summary:
          'Écrire des scripts propres avec shebang, paramètres positionnels, boucles et traitement de colonnes.',
        keyPoints: [
          'En-tête obligatoire d’un script : #!/bin/bash suivi de chmod +x mon_script.sh puis ./mon_script.sh.',
          'Variables automatiques Bash : $0 (nom du script), $1..$9 (arguments), $# (nombre d’arguments), $? (code retour de la dernière commande : 0 = succès).',
          'Pipeline de pro pour analyser /etc/passwd : cut -d: -f1,3 /etc/passwd | sort -t: -k2 -n.',
          'awk \'{print $1, $3}\' fichier : extrait des colonnes séparées par espaces/tabulations. sed \'s/ancien/nouveau/g\' : remplace du texte à la volée.',
        ],
        expertTip:
          'Lors d’un TP noté, vérifiez toujours vos commandes destructrices avec ls ou echo avant d’exécuter rm, utilisez find ... 2>/dev/null pour garder une sortie propre, et citez toujours la différence entre "useradd -p" (hash) et "passwd" !',
      },
    ],
  },
];
