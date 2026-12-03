'use client';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MemberRankingEntry, ReportFrequency } from '@/lib/supabase';

export function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function getFrequencyLabelFr(frequency: ReportFrequency): string {
  switch (frequency) {
    case 'every_two_days':
      return 'Tous les deux jours';
    case 'weekly':
      return 'Chaque semaine';
    case 'manual':
    default:
      return 'Manuel';
  }
}

export function generateRankingPdf(
  rankings: MemberRankingEntry[],
  options?: {
    title?: string;
    subtitle?: string;
    frequency?: ReportFrequency;
    topN?: number;
    filename?: string;
  }
): { exportedCount: number; filename: string } {
  const topN = options?.topN ?? rankings.length;
  const rows = rankings.slice(0, Math.max(1, topN));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const dateStr = now.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Top Header Band
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 34, 'F');

  doc.setFillColor(14, 165, 233); // sky-500 accent line
  doc.rect(0, 34, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(options?.title || 'LinuxLab — Classement des Membres', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(186, 230, 253); // sky-200
  const freqLabel = options?.frequency
    ? ` · Fréquence : ${getFrequencyLabelFr(options.frequency)}`
    : '';
  doc.text(
    options?.subtitle ||
      `Rapport généré le ${dateStr} à ${timeStr}${freqLabel} · ${rows.length} membre(s)`,
    14,
    24
  );

  // Scoring legend
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text(
    'Barème automatique : TP validé (15 pts) + Module terminé (25 pts) + Commandes réussies (max 500 pts) + Meilleur Duel (10 pts).',
    14,
    43
  );

  const tableBody = rows.map((m) => [
    `#${m.rank}`,
    m.display_name,
    String(m.tp_count),
    String(m.modules_count),
    String(m.commands_count),
    formatDurationCompact(m.terminal_seconds),
    String(m.duel_best_score),
    `${m.score_total} pts`,
  ]);

  autoTable(doc, {
    startY: 48,
    head: [['Rang', 'Membre', 'TP', 'Cours', 'Cmd', 'Temps', 'Duel', 'Score']],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [14, 165, 233],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      1: { halign: 'left', cellWidth: 58 },
      2: { halign: 'right', cellWidth: 15 },
      3: { halign: 'right', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', cellWidth: 22 },
      6: { halign: 'right', cellWidth: 15 },
      7: { halign: 'right', fontStyle: 'bold', cellWidth: 22 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index < 3 && data.column.index === 0) {
        data.cell.styles.textColor = [180, 83, 9];
      }
      if (data.section === 'body' && data.column.index === 7) {
        data.cell.styles.textColor = [3, 105, 161];
      }
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `LinuxLab · Maîtrise & Pratique GNU/Linux — Page ${i}/${pageCount}`,
      14,
      288
    );
  }

  const isoDate = now.toISOString().slice(0, 10);
  const filename = options?.filename || `linuxlab-classement-${isoDate}.pdf`;
  doc.save(filename);

  return { exportedCount: rows.length, filename };
}
