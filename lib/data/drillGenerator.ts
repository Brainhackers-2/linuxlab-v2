import { VfsState, getNodeAtPath } from '@/lib/linux/vfs';

export type DrillCategory =
  | 'mix'
  | 'arborescence'
  | 'utilisateurs'
  | 'permissions'
  | 'texte_pipes'
  | 'tp0_base'
  | 'recherche_archives';

export interface DrillChallenge {
  id: string;
  roundNumber: number;
  category: Exclude<DrillCategory, 'mix'>;
  categoryLabel: string;
  sourceMirror: string;
  prompt: string;
  hint: string;
  solution: string;
  explanation: string;
  quickCommand: string;
  validate: (state: VfsState, lastCmd: string) => boolean;
}

export const DRILL_CATEGORY_OPTIONS: Array<{ id: DrillCategory; label: string; desc: string }> = [
  { id: 'mix', label: 'Mix Complet (Tous les types)', desc: 'Alterne tous les exercices du prof sans fin' },
  { id: 'arborescence', label: 'Arborescence, Copie & Nettoyage', desc: 'Style TP PROJET & Exercice 2 (rep1..rep3)' },
  { id: 'utilisateurs', label: 'Groupes & Utilisateurs', desc: 'Style photo Exercice 2 & Slide 67 (groupadd, useradd, usermod -aG)' },
  { id: 'permissions', label: 'Permissions & chmod', desc: 'Octal, symbolique (rwx, g=u, +x) & bits spéciaux' },
  { id: 'texte_pipes', label: 'Extraction & Pipelines', desc: 'head | tail, wc, sort, cut sur tuto.txt & carnet-adresse' },
  { id: 'tp0_base', label: 'Bases TP0 (echo, ncal, man, whatis)', desc: 'Guillemets, calendriers ncal, sections man & historique' },
  { id: 'recherche_archives', label: 'Recherche, Globbing & Archives', desc: 'find, grep, wildcards [Ii]ta?, tar & gzip' },
];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function generateArborescenceDrill(round: number, seed: number): DrillChallenge {
  const variant = seed % 4;
  const projectNames = ['LAB', 'APP', 'SYS', 'TP_LINUX', 'CORE', 'PORTAIL', 'MODULE', 'WORKSPACE'];
  const subA = ['src', 'app', 'code', 'bin', 'core'];
  const subB = ['docs', 'logs', 'assets', 'conf', 'tests'];
  const files = ['main.txt', 'notes.txt', 'doc.txt', 'index.txt', 'rapport.txt', 'script.sh'];

  const proj = `${pick(projectNames, seed)}_${round}`;
  const dA = pick(subA, seed + 1);
  const dB = pick(subB, seed + 2);
  const f1 = pick(files, seed);
  const f2 = pick(files, seed + 3);

  if (variant === 0) {
    // Style tp_linux.pdf : Création arborescence + fichiers
    return {
      id: `drill-arb-${round}-${seed}`,
      roundNumber: round,
      category: 'arborescence',
      categoryLabel: 'Arborescence & Fichiers',
      sourceMirror: 'Miroir de tp_linux.pdf (PROJET / src / docs)',
      prompt: `Créez en une commande l'arborescence ~/${proj}/${dA} et ~/${proj}/${dB}, puis créez dedans ${f1} (dans ${dA}) et ${f2} (dans ${dB}).`,
      hint: `Utilisez mkdir -p ~/${proj}/${dA} ~/${proj}/${dB} puis touch sur les deux fichiers.`,
      solution: `mkdir -p ~/${proj}/${dA} ~/${proj}/${dB} && touch ~/${proj}/${dA}/${f1} ~/${proj}/${dB}/${f2}`,
      explanation: `mkdir -p crée automatiquement le dossier parent ${proj} et ses deux sous-dossiers, puis touch crée les fichiers vides.`,
      quickCommand: `mkdir -p ~/${proj}/${dA} ~/${proj}/${dB} && touch ~/${proj}/${dA}/${f1} ~/${proj}/${dB}/${f2}`,
      validate: (s) =>
        getNodeAtPath(s, `/home/etudiant/${proj}/${dA}/${f1}`)?.type === 'file' &&
        getNodeAtPath(s, `/home/etudiant/${proj}/${dB}/${f2}`)?.type === 'file',
    };
  }

  if (variant === 1) {
    // Style Exercice 2 Q5-Q9 : Création multiple + copie récursive cp -r
    const r1 = `repA_${round}`;
    const r2 = `repB_${round}`;
    const f = `fich_${round}.txt`;
    return {
      id: `drill-arb-${round}-${seed}`,
      roundNumber: round,
      category: 'arborescence',
      categoryLabel: 'Arborescence & Copie',
      sourceMirror: 'Miroir de Exercice 2 (photo TV Q5–Q9)',
      prompt: `Créez deux répertoires ~/${r1} et ~/${r2} en une ligne, créez ${f} dans ~/${r1}, puis copiez récursivement ~/${r1} à l'intérieur de ~/${r2}.`,
      hint: `mkdir ~/${r1} ~/${r2} && touch ~/${r1}/${f} && cp -r ~/${r1} ~/${r2}`,
      solution: `mkdir ~/${r1} ~/${r2} && touch ~/${r1}/${f} && cp -r ~/${r1} ~/${r2}`,
      explanation: `Sans l'option -r (ou -R), cp refuse de copier un répertoire.`,
      quickCommand: `mkdir ~/${r1} ~/${r2} && touch ~/${r1}/${f} && cp -r ~/${r1} ~/${r2}`,
      validate: (s) => getNodeAtPath(s, `/home/etudiant/${r2}/${r1}/${f}`)?.type === 'file',
    };
  }

  if (variant === 2) {
    // Style mv + cp + ls -la
    const box = `BOITE_${round}`;
    return {
      id: `drill-arb-${round}-${seed}`,
      roundNumber: round,
      category: 'arborescence',
      categoryLabel: 'Déplacement & Copie',
      sourceMirror: 'Miroir de tp_linux.pdf (Étape 2)',
      prompt: `Créez ~/${box}/archive et le fichier ~/${box}/${f1}, déplacez ${f1} dans ~/${box}/archive/, puis renommez-le en ${f1}.bak.`,
      hint: `mkdir -p ~/${box}/archive && touch ~/${box}/${f1} && mv ~/${box}/${f1} ~/${box}/archive/${f1}.bak`,
      solution: `mkdir -p ~/${box}/archive && touch ~/${box}/${f1} && mv ~/${box}/${f1} ~/${box}/archive/${f1}.bak`,
      explanation: `La commande mv permet à la fois de déplacer vers un autre dossier et de renommer en une seule opération.`,
      quickCommand: `mkdir -p ~/${box}/archive && touch ~/${box}/${f1} && mv ~/${box}/${f1} ~/${box}/archive/${f1}.bak`,
      validate: (s) =>
        getNodeAtPath(s, `/home/etudiant/${box}/archive/${f1}.bak`)?.type === 'file' &&
        !getNodeAtPath(s, `/home/etudiant/${box}/${f1}`),
    };
  }

  // Variant 3 : Création puis suppression propre rm -r vs rmdir
  const tmpDir = `TMP_${round}`;
  return {
    id: `drill-arb-${round}-${seed}`,
    roundNumber: round,
    category: 'arborescence',
    categoryLabel: 'Nettoyage & Suppression',
    sourceMirror: 'Miroir de tp_linux.pdf (Étape 4) & Exercice 1 Q8',
    prompt: `Créez ~/${tmpDir}/sous_dos avec un fichier dedans, puis supprimez toute l'arborescence ~/${tmpDir} en une commande.`,
    hint: `mkdir -p ~/${tmpDir}/sous_dos && touch ~/${tmpDir}/sous_dos/a.txt && rm -rf ~/${tmpDir}`,
    solution: `mkdir -p ~/${tmpDir}/sous_dos && touch ~/${tmpDir}/sous_dos/a.txt && rm -rf ~/${tmpDir}`,
    explanation: `rmdir échoue dès qu'un répertoire n'est pas vide ; rm -rf supprime tout récursivement sans demande de confirmation.`,
    quickCommand: `mkdir -p ~/${tmpDir}/sous_dos && touch ~/${tmpDir}/sous_dos/a.txt && rm -rf ~/${tmpDir}`,
    validate: (s, cmd) =>
      cmd.includes('rm') && cmd.includes(tmpDir) && !getNodeAtPath(s, `/home/etudiant/${tmpDir}`),
  };
}

function generateUtilisateursDrill(round: number, seed: number): DrillChallenge {
  const variant = seed % 4;
  const gA = `grpA_${round}`;
  const gB = `grpB_${round}`;
  const u1 = `etu${round}a`;
  const u2 = `etu${round}b`;

  if (variant === 0) {
    // Miroir Exercice 2 Q1-Q3 (groupadd + useradd + usermod -aG croisé)
    return {
      id: `drill-usr-${round}-${seed}`,
      roundNumber: round,
      category: 'utilisateurs',
      categoryLabel: 'Groupes & Appartenances croisées',
      sourceMirror: 'Miroir de Exercice 2 (photo TV Q1–Q4)',
      prompt: `Créez deux groupes ${gA} et ${gB}, créez les utilisateurs ${u1} et ${u2} avec dossier perso (-m), puis rendez ${u1} membre de ${gA} et ${u2} membre des DEUX groupes (${gA} et ${gB}).`,
      hint: `groupadd ${gA} && groupadd ${gB} && useradd -m ${u1} && useradd -m ${u2} && usermod -aG ${gA} ${u1} && usermod -aG ${gA},${gB} ${u2}`,
      solution: `groupadd ${gA} && groupadd ${gB} && useradd -m ${u1} && useradd -m ${u2} && usermod -aG ${gA} ${u1} && usermod -aG ${gA},${gB} ${u2}`,
      explanation: `usermod -aG ajoute aux groupes secondaires sans effacer les groupes existants. Vérifiable ensuite avec grep "${gA}" /etc/group ou id ${u2}.`,
      quickCommand: `groupadd ${gA} && groupadd ${gB} && useradd -m ${u1} && useradd -m ${u2} && usermod -aG ${gA} ${u1} && usermod -aG ${gA},${gB} ${u2}`,
      validate: (s) => {
        const ga = s.groups.find((g) => g.name === gA)?.members || [];
        const gb = s.groups.find((g) => g.name === gB)?.members || [];
        return ga.includes(u1) && ga.includes(u2) && gb.includes(u2);
      },
    };
  }

  if (variant === 1) {
    // Miroir Slide 67 Q8 : passwd -d
    return {
      id: `drill-usr-${round}-${seed}`,
      roundNumber: round,
      category: 'utilisateurs',
      categoryLabel: 'Mot de passe & /etc/passwd',
      sourceMirror: 'Miroir de Slide 67 (passwd -d)',
      prompt: `Créez l'utilisateur ${u1}, supprimez son mot de passe (connexion sans mot de passe), puis affichez sa ligne dans /etc/passwd.`,
      hint: `useradd -m ${u1} && passwd -d ${u1} && grep "^${u1}:" /etc/passwd`,
      solution: `useradd -m ${u1} && passwd -d ${u1} && grep "^${u1}:" /etc/passwd`,
      explanation: `passwd -d vide le 2e champ de /etc/passwd (qui devient :: au lieu de :x:).`,
      quickCommand: `useradd -m ${u1} && passwd -d ${u1} && grep "^${u1}:" /etc/passwd`,
      validate: (s) => s.users.find((u) => u.username === u1)?.passwordState === '',
    };
  }

  if (variant === 2) {
    // Miroir Slide 67 Q10 : userdel -r
    return {
      id: `drill-usr-${round}-${seed}`,
      roundNumber: round,
      category: 'utilisateurs',
      categoryLabel: 'Suppression de compte',
      sourceMirror: 'Miroir de Slide 67 (userdel -r)',
      prompt: `Créez temporairement le compte ${u1} avec son /home (-m), vérifiez avec id ${u1}, puis supprimez totalement ce compte ET son répertoire personnel.`,
      hint: `useradd -m ${u1} && id ${u1} && userdel -r ${u1}`,
      solution: `useradd -m ${u1} && id ${u1} && userdel -r ${u1}`,
      explanation: `userdel sans -r laisse /home/${u1} sur le disque ; l'option -r supprime le compte et son dossier personnel.`,
      quickCommand: `useradd -m ${u1} && id ${u1} && userdel -r ${u1}`,
      validate: (s, cmd) =>
        cmd.includes('userdel') &&
        cmd.includes(u1) &&
        !s.users.some((u) => u.username === u1) &&
        !getNodeAtPath(s, `/home/${u1}`),
    };
  }

  // Variant 3 : tail /etc/passwd + id + groups
  const nLines = 4 + (seed % 8);
  return {
    id: `drill-usr-${round}-${seed}`,
    roundNumber: round,
    category: 'utilisateurs',
    categoryLabel: 'Audit des comptes',
    sourceMirror: 'Miroir de Slide 67 Q7 & Aide-mémoire',
    prompt: `Affichez les ${nLines} dernières lignes de /etc/passwd puis inspectez la liste des comptes avec lslogins.`,
    hint: `tail -n ${nLines} /etc/passwd && lslogins`,
    solution: `tail -n ${nLines} /etc/passwd && lslogins`,
    explanation: `tail -n ${nLines} /etc/passwd montre les derniers comptes ajoutés ; lslogins synthétise UID, verrouillage et répertoire HOME.`,
    quickCommand: `tail -n ${nLines} /etc/passwd && lslogins`,
    validate: (_s, cmd) => cmd.includes('tail') && cmd.includes('/etc/passwd'),
  };
}

function generatePermissionsDrill(round: number, seed: number): DrillChallenge {
  const presets = [
    { rwx: 'drwx---r-x', oct: '705', desc: 'u=rwx(7), g=---(0), o=r-x(5)' },
    { rwx: 'drwxr-x---', oct: '750', desc: 'u=rwx(7), g=r-x(5), o=---(0)' },
    { rwx: 'drwx------', oct: '700', desc: 'u=rwx(7), g=---(0), o=---(0) — accès strict propriétaire' },
    { rwx: 'drwxr-xr-x', oct: '755', desc: 'u=rwx(7), g=r-x(5), o=r-x(5) — standard dossier public' },
    { rwx: 'dr-xr-x---', oct: '550', desc: 'u=r-x(5), g=r-x(5), o=---(0) — lecture et traversée sans écriture' },
    { rwx: 'drwxrwxrwt', oct: '1777', desc: 'Sticky bit (1000) + 777 : dossier partagé protégé contre suppression par tiers' },
  ];
  const p = pick(presets, seed);
  const variant = seed % 3;
  const dirName = `perm_${round}`;
  const fileName = `script_${round}.sh`;

  if (variant === 0) {
    return {
      id: `drill-perm-${round}-${seed}`,
      roundNumber: round,
      category: 'permissions',
      categoryLabel: 'Conversion rwx ↔ Octal',
      sourceMirror: 'Miroir de Slide 66/67 (droits liage2 & Dossiers)',
      prompt: `Créez le répertoire ~/${dirName} puis attribuez-lui exactement les droits ${p.rwx}.`,
      hint: `Convertissez chaque triplet en octal (r=4, w=2, x=1) pour obtenir ${p.oct}.`,
      solution: `mkdir ~/${dirName} && chmod ${p.oct} ~/${dirName}`,
      explanation: `${p.rwx} correspond à ${p.desc} → chmod ${p.oct}.`,
      quickCommand: `mkdir ~/${dirName} && chmod ${p.oct} ~/${dirName}`,
      validate: (s) => {
        const n = getNodeAtPath(s, `/home/etudiant/${dirName}`);
        return n?.type === 'dir' && n.mode === parseInt(p.oct, 8);
      },
    };
  }

  if (variant === 1) {
    // Notation symbolique g=u ou +x
    return {
      id: `drill-perm-${round}-${seed}`,
      roundNumber: round,
      category: 'permissions',
      categoryLabel: 'Droits Symboliques (g=u / +x)',
      sourceMirror: 'Miroir de tp_linux.pdf (Étape 3) & Cours slide 43',
      prompt: `Créez ~/${fileName}, rendez-le exécutable pour tous (+x) puis donnez au groupe les mêmes droits que le propriétaire (g=u).`,
      hint: `touch ~/${fileName} && chmod +x ~/${fileName} && chmod g=u ~/${fileName}`,
      solution: `touch ~/${fileName} && chmod +x ~/${fileName} && chmod g=u ~/${fileName}`,
      explanation: `chmod g=u copie exactement les bits rwx du propriétaire (u) vers le groupe (g).`,
      quickCommand: `touch ~/${fileName} && chmod +x ~/${fileName} && chmod g=u ~/${fileName}`,
      validate: (s) => {
        const n = getNodeAtPath(s, `/home/etudiant/${fileName}`);
        if (!n) return false;
        const u = (n.mode >> 6) & 0o7;
        const g = (n.mode >> 3) & 0o7;
        return (n.mode & 0o111) !== 0 && u === g;
      },
    };
  }

  // Variant 2 : chmod + stat vérification
  return {
    id: `drill-perm-${round}-${seed}`,
    roundNumber: round,
    category: 'permissions',
    categoryLabel: 'Inspection stat & chmod 755',
    sourceMirror: 'Miroir de tp_linux.pdf & Cours slide 38',
    prompt: `Créez ~/${dirName}, donnez-lui les droits 755 puis inspectez son inode et ses droits octaux avec stat.`,
    hint: `mkdir ~/${dirName} && chmod 755 ~/${dirName} && stat ~/${dirName}`,
    solution: `mkdir ~/${dirName} && chmod 755 ~/${dirName} && stat ~/${dirName}`,
    explanation: `stat affiche la double représentation octale (0755) et symbolique (drwxr-xr-x) ainsi que l'inode.`,
    quickCommand: `mkdir ~/${dirName} && chmod 755 ~/${dirName} && stat ~/${dirName}`,
    validate: (s, cmd) => {
      const n = getNodeAtPath(s, `/home/etudiant/${dirName}`);
      return n?.type === 'dir' && (n.mode & 0o777) === 0o755 && cmd.includes('stat');
    },
  };
}

function generateTextePipesDrill(round: number, seed: number): DrillChallenge {
  const variant = seed % 3;
  if (variant === 0) {
    // Miroir slide 33 : extraire lignes A à B de ~/Desktop/tuto.txt
    const start = 4 + (seed % 11); // 4..14
    const len = 5 + (seed % 6);    // 5..10
    const end = start + len - 1;   // max 23 <= 25
    return {
      id: `drill-txt-${round}-${seed}`,
      roundNumber: round,
      category: 'texte_pipes',
      categoryLabel: 'Pipeline head | tail',
      sourceMirror: 'Miroir de Cours slide 33 & Exercice 1',
      prompt: `Affichez exactement les lignes ${start} à ${end} du fichier ~/Desktop/tuto.txt (qui contient 25 lignes).`,
      hint: `Prenez les ${end} premières lignes avec head -n ${end}, puis gardez les ${len} dernières avec tail -n ${len}.`,
      solution: `head -n ${end} ~/Desktop/tuto.txt | tail -n ${len}`,
      explanation: `Formule générale : pour les lignes A à B, faites head -n B fichier | tail -n (B - A + 1). Ici ${end} - ${start} + 1 = ${len}.`,
      quickCommand: `head -n ${end} ~/Desktop/tuto.txt | tail -n ${len}`,
      validate: (_s, cmd) =>
        cmd.includes('head') &&
        cmd.includes(String(end)) &&
        cmd.includes('tail') &&
        cmd.includes(String(len)),
    };
  }

  if (variant === 1) {
    // wc + sort
    const targets = ['~/carnet-adresse', '~/Desktop/tuto.txt', '~/test.txt', '/etc/passwd'];
    const target = pick(targets, seed);
    return {
      id: `drill-txt-${round}-${seed}`,
      roundNumber: round,
      category: 'texte_pipes',
      categoryLabel: 'Comptage & Tri inverse',
      sourceMirror: 'Miroir de Cours slides 31–32 (wc & sort -r)',
      prompt: `Comptez le nombre de lignes et de mots de ${target}, puis affichez son contenu trié par ordre alphabétique inverse.`,
      hint: `wc -l -w ${target} && sort -r ${target}`,
      solution: `wc -l -w ${target} && sort -r ${target}`,
      explanation: `wc -l -w affiche lignes et mots ; sort -r trie de Z vers A.`,
      quickCommand: `wc -l -w ${target} && sort -r ${target}`,
      validate: (_s, cmd) => cmd.includes('wc') && cmd.includes('sort'),
    };
  }

  // Variant 2 : cut + sort
  const col = (seed % 2) === 0 ? '1,7' : '1,3,6';
  return {
    id: `drill-txt-${round}-${seed}`,
    roundNumber: round,
    category: 'texte_pipes',
    categoryLabel: 'Découpage cut & sort',
    sourceMirror: 'Complément Expert /etc/passwd',
    prompt: `Extrayez les colonnes ${col} de /etc/passwd (séparateur :) et triez le résultat.`,
    hint: `cut -d: -f${col} /etc/passwd | sort`,
    solution: `cut -d: -f${col} /etc/passwd | sort`,
    explanation: `-d: précise le délimiteur deux-points et -f sélectionne les numéros de champs.`,
    quickCommand: `cut -d: -f${col} /etc/passwd | sort`,
    validate: (_s, cmd) => cmd.includes('cut') && cmd.includes('/etc/passwd'),
  };
}

function generateTp0BaseDrill(round: number, seed: number): DrillChallenge {
  const variant = seed % 4;
  if (variant === 0) {
    const prix = 5 + (seed % 45);
    return {
      id: `drill-tp0-${round}-${seed}`,
      roundNumber: round,
      category: 'tp0_base',
      categoryLabel: 'Échappement & Guillemets (TP0)',
      sourceMirror: 'Miroir de TP0 Section 3.1 (Z-1)',
      prompt: `Affichez exactement la phrase "le prix est ${prix}$" sans que le signe $ soit avalé comme une variable.`,
      hint: `Échappez avec \\$ entre guillemets doubles, ou utilisez des guillemets simples.`,
      solution: `echo "le prix est ${prix}\\$"`,
      explanation: `Entre guillemets doubles, $ suivi de texte est interprété comme une variable ; \\$ ou '...' protège le dollar.`,
      quickCommand: `echo "le prix est ${prix}\\$"`,
      validate: (_s, cmd) => cmd.includes('echo') && cmd.includes(String(prix)),
    };
  }

  if (variant === 1) {
    const ncalModes = [
      { flag: '-3', desc: 'mois précédent, courant et suivant' },
      { flag: '-j', desc: 'jours juliens (1 à 365/366)' },
      { flag: '-w', desc: 'numéros de semaines' },
      { flag: '-m 10', desc: 'mois d’octobre de l’année courante' },
      { flag: '-d 2001-05', desc: 'mois de mai 2001' },
    ];
    const m = pick(ncalModes, seed);
    return {
      id: `drill-tp0-${round}-${seed}`,
      roundNumber: round,
      category: 'tp0_base',
      categoryLabel: 'Calendrier ncal (TP0)',
      sourceMirror: 'Miroir de TP0 Section 3.1 (Y/Z)',
      prompt: `Affichez avec ncal le calendrier correspondant à : ${m.desc}.`,
      hint: `Utilisez ncal avec l'option ${m.flag}.`,
      solution: `ncal ${m.flag}`,
      explanation: `ncal ${m.flag} produit l'affichage demandé (${m.desc}).`,
      quickCommand: `ncal ${m.flag}`,
      validate: (_s, cmd) => cmd.includes('ncal') && cmd.includes(m.flag.split(' ')[0]),
    };
  }

  if (variant === 2) {
    const manTopics = [
      { cmd: '2 fork', label: 'l’appel système fork (section 2)' },
      { cmd: '5 ext2', label: 'le format du système de fichiers ext2 (section 5)' },
      { cmd: '7 man', label: 'la structure des sections du manuel (section 7)' },
      { cmd: '8 useradd', label: 'la commande d’administration useradd (section 8)' },
      { cmd: '1 ls', label: 'la commande utilisateur ls (section 1)' },
    ];
    const t = pick(manTopics, seed);
    return {
      id: `drill-tp0-${round}-${seed}`,
      roundNumber: round,
      category: 'tp0_base',
      categoryLabel: 'Sections du manuel man (TP0)',
      sourceMirror: 'Miroir de TP0 Section 4.1',
      prompt: `Affichez la page de manuel exacte pour ${t.label} en précisant le numéro de section.`,
      hint: `Syntaxe : man SECTION sujet.`,
      solution: `man ${t.cmd}`,
      explanation: `Préciser le numéro de section évite les homonymes (ex: passwd commande en 1 vs /etc/passwd fichier en 5).`,
      quickCommand: `man ${t.cmd}`,
      validate: (_s, cmd) => cmd.includes('man') && cmd.includes(t.cmd.split(' ')[1]),
    };
  }

  const kw = pick(['pwd', 'ls', 'find', 'tar', 'chmod', 'grep'], seed);
  return {
    id: `drill-tp0-${round}-${seed}`,
    roundNumber: round,
    category: 'tp0_base',
    categoryLabel: 'whatis & apropos (TP0)',
    sourceMirror: 'Miroir de TP0 Section 4.2',
    prompt: `Affichez la description courte de "${kw}" (whatis) puis recherchez toutes les entrées liées au mot-clé "${kw}" (apropos).`,
    hint: `whatis ${kw} && apropos ${kw}`,
    solution: `whatis ${kw} && apropos ${kw}`,
    explanation: `whatis cible le nom exact ; apropos recherche dans toutes les descriptions courtes.`,
    quickCommand: `whatis ${kw} && apropos ${kw}`,
    validate: (_s, cmd) => (cmd.includes('whatis') || cmd.includes('apropos')) && cmd.includes(kw),
  };
}

function generateRechercheArchivesDrill(round: number, seed: number): DrillChallenge {
  const variant = seed % 4;
  if (variant === 0) {
    const cities = ['Dakar', 'Ziguinchor', 'Thies', 'Kaolack'];
    const city = pick(cities, seed);
    const invert = seed % 2 === 1;
    return {
      id: `drill-rec-${round}-${seed}`,
      roundNumber: round,
      category: 'recherche_archives',
      categoryLabel: 'Filtrage grep',
      sourceMirror: 'Miroir de Cours slide 57 (carnet-adresse)',
      prompt: invert
        ? `Affichez dans ~/carnet-adresse toutes les lignes qui NE contiennent PAS "${city}".`
        : `Affichez dans ~/carnet-adresse les lignes contenant "${city}" avec leur numéro de ligne.`,
      hint: invert ? `Utilisez grep -v "${city}" ~/carnet-adresse` : `Utilisez grep -n "${city}" ~/carnet-adresse`,
      solution: invert ? `grep -v "${city}" ~/carnet-adresse` : `grep -n "${city}" ~/carnet-adresse`,
      explanation: invert
        ? `-v inverse la sélection de grep.`
        : `-n préfixe chaque ligne trouvée par son numéro.`,
      quickCommand: invert ? `grep -v "${city}" ~/carnet-adresse` : `grep -n "${city}" ~/carnet-adresse`,
      validate: (_s, cmd) =>
        cmd.includes('grep') && cmd.includes(city) && (!invert || cmd.includes('-v')),
    };
  }

  if (variant === 1) {
    const devType = seed % 2 === 0 ? 'c' : 'b';
    const label = devType === 'c' ? 'caractère (-type c)' : 'bloc (-type b)';
    return {
      id: `drill-rec-${round}-${seed}`,
      roundNumber: round,
      category: 'recherche_archives',
      categoryLabel: 'Recherche find /dev',
      sourceMirror: 'Miroir de La recherche de fichiers.pdf',
      prompt: `Trouvez tous les fichiers spéciaux de type ${label} dans /dev et comptez-les avec wc -l.`,
      hint: `find /dev -type ${devType} | wc -l`,
      solution: `find /dev -type ${devType} | wc -l`,
      explanation: `-type b filtre les périphériques bloc (disques), -type c filtre les périphériques caractère (tty, null).`,
      quickCommand: `find /dev -type ${devType} | wc -l`,
      validate: (_s, cmd) => cmd.includes('find') && cmd.includes(`/dev`) && cmd.includes(`-type ${devType}`),
    };
  }

  if (variant === 2) {
    const globs = [
      { pat: '[Ii]ta?', desc: 'commençant par Ita ou ita suivi d’exactement 1 caractère' },
      { pat: '*ita*', desc: 'contenant exactement "ita" en minuscules' },
      { pat: '[a-z]*[0-9]', desc: 'commençant par une minuscule et finissant par un chiffre' },
      { pat: '[Ii]ta[!1]*', desc: 'commençant par Ita/ita dont le 4e caractère n’est pas 1' },
    ];
    const g = pick(globs, seed);
    return {
      id: `drill-rec-${round}-${seed}`,
      roundNumber: round,
      category: 'recherche_archives',
      categoryLabel: 'Globbing Shell (Slide 66)',
      sourceMirror: 'Miroir de Cours slide 66 (Ita1, ita1, Ita2...)',
      prompt: `Dans ~/globbing, listez les fichiers ${g.desc}.`,
      hint: `ls ~/globbing/${g.pat}`,
      solution: `ls ~/globbing/${g.pat}`,
      explanation: `Les jokers du shell (?, *, [...], [!...] ) filtrent les noms directement avant l’exécution de ls.`,
      quickCommand: `ls ~/globbing/${g.pat}`,
      validate: (_s, cmd) => cmd.includes('ls') && cmd.includes(g.pat),
    };
  }

  // Variant 3 : Archive tar + gzip + gunzip (Slide 67)
  const arch = `save_${round}.tar`;
  return {
    id: `drill-rec-${round}-${seed}`,
    roundNumber: round,
    category: 'recherche_archives',
    categoryLabel: 'Archivage tar & gzip',
    sourceMirror: 'Miroir de Slide 67 Q4 (karim.tar -> .gz -> gunzip)',
    prompt: `Archivez ~/globbing dans ~/${arch}, compressez l'archive avec gzip, puis décompressez-la avec gunzip.`,
    hint: `tar -cvf ~/${arch} ~/globbing && gzip ~/${arch} && gunzip ~/${arch}.gz`,
    solution: `tar -cvf ~/${arch} ~/globbing && gzip ~/${arch} && gunzip ~/${arch}.gz`,
    explanation: `tar regroupe sans compresser ; gzip produit ${arch}.gz ; gunzip restitue ${arch}.`,
    quickCommand: `tar -cvf ~/${arch} ~/globbing && gzip ~/${arch} && gunzip ~/${arch}.gz`,
    validate: (s) => getNodeAtPath(s, `/home/etudiant/${arch}`)?.type === 'file',
  };
}

export function generateDrillChallenge(
  category: DrillCategory,
  roundNumber: number,
  salt = 0
): DrillChallenge {
  const seed = roundNumber * 7 + salt * 13;
  const categories: Array<Exclude<DrillCategory, 'mix'>> = [
    'arborescence',
    'utilisateurs',
    'permissions',
    'texte_pipes',
    'tp0_base',
    'recherche_archives',
  ];

  const chosen: Exclude<DrillCategory, 'mix'> =
    category === 'mix' ? categories[(roundNumber - 1 + salt) % categories.length] : category;

  switch (chosen) {
    case 'arborescence':
      return generateArborescenceDrill(roundNumber, seed);
    case 'utilisateurs':
      return generateUtilisateursDrill(roundNumber, seed);
    case 'permissions':
      return generatePermissionsDrill(roundNumber, seed);
    case 'texte_pipes':
      return generateTextePipesDrill(roundNumber, seed);
    case 'tp0_base':
      return generateTp0BaseDrill(roundNumber, seed);
    case 'recherche_archives':
      return generateRechercheArchivesDrill(roundNumber, seed);
  }
}
