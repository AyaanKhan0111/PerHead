import { jsPDF } from 'jspdf';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Trip, Expense } from '../types';
import { calculateTripSummary, generateSettlements } from './calculations';

export async function generateAndShareReceiptPDF(trip: Trip, expenses: Expense[]): Promise<void> {
  const doc = new jsPDF();
  const summary = calculateTripSummary(trip, expenses);
  const settlements = generateSettlements(summary.participantSummaries);
  const tripExpenses = expenses
    .filter(e => e.tripId === trip.id)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let y = 15;
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > 280) {
      doc.addPage();
      y = 15;
    }
  };

  // --- BRAND HEADER ---
  doc.setFillColor(16, 185, 129); // Emerald primary
  doc.rect(margin, y, contentWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PerHead — Trip Expense Receipt', margin + 8, y + 11);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated on: ${new Date().toLocaleDateString()}`, margin + 8, y + 18);
  y += 32;

  // --- TRIP INFORMATION ---
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(trip.name, margin, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);

  let dateInfo = '';
  if (trip.tripType === 'single') {
    dateInfo = `Single Visit Date: ${trip.startDate || new Date(trip.createdAt).toLocaleDateString()}`;
  } else if (trip.startDate) {
    dateInfo = `Trip Dates: ${trip.startDate}${trip.endDate ? ' to ' + trip.endDate : ''}`;
  } else {
    dateInfo = `Created: ${new Date(trip.createdAt).toLocaleDateString()}`;
  }
  doc.text(dateInfo, margin, y);
  y += 5;

  if (trip.note) {
    doc.text(`Note: ${trip.note}`, margin, y);
    y += 5;
  }
  doc.text(`Currency: ${trip.defaultCurrency} | Total Splitters: ${trip.participants.length}`, margin, y);
  y += 10;

  // Horizontal divider
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, margin + contentWidth, y);
  y += 8;

  // --- SUMMARY STATS ---
  checkPageBreak(30);
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text('TRIP SUMMARY', margin, y);
  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105); // slate-600
  
  doc.setFont('helvetica', 'normal');
  doc.text('TOTAL EXPENSES:', margin, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${summary.totalExpense.toLocaleString()} ${trip.defaultCurrency}`, pageWidth - margin, y, { align: 'right' });
  y += 6;

  if (!summary.hasNonEqualSplits) {
    doc.setFont('helvetica', 'normal');
    doc.text('PER-HEAD SHARE:', margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`${summary.perHeadTotal.toLocaleString()} ${trip.defaultCurrency}`, pageWidth - margin, y, { align: 'right' });
    y += 8;
  } else {
    y += 2;
  }

  // --- EXPENSES BREAKDOWN ---
  checkPageBreak(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text('Expense Details', margin, y);
  y += 8;

  if (tripExpenses.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(148, 163, 184);
    doc.text('No expenses recorded for this trip.', margin, y);
    y += 10;
  } else {
    tripExpenses.forEach((exp, idx) => {
      checkPageBreak(40);
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentWidth, 7, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      const payerName = exp.payerId === 'multiple'
        ? 'Multiple Payers'
        : trip.participants.find(p => p.id === exp.payerId)?.name || 'Unknown';

      doc.text(`#${idx + 1} ${exp.description}`, margin + 3, y + 5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${exp.amount.toLocaleString()} ${exp.currency} (${exp.category}) — Paid by ${payerName}`, margin + contentWidth - 3, y + 5, { align: 'right' });
      y += 10;

      // Splits summary line
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      const splitInfo = exp.splits
        .filter(s => s.amount > 0)
        .map(s => {
          const pName = trip.participants.find(p => p.id === s.participantId)?.name || 'User';
          return `${pName}: ${s.amount.toLocaleString()} ${trip.defaultCurrency}`;
        })
        .join(' | ');
      
      doc.text(`Splits: ${splitInfo}`, margin + 3, y);
      y += 6;

      // Item breakdown if custom_share
      if (exp.shareItems && exp.shareItems.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text('Itemized breakdown:', margin + 6, y);
        y += 5;

        exp.shareItems.forEach(item => {
          checkPageBreak(8);
          const whoOrdered = item.participantIds
            .map(id => {
              const name = trip.participants.find(p => p.id === id)?.name;
              if (item.splitMode === 'shared') return name; // No qty for shared mode
              const qty = item.quantities?.[id] || 1;
              return name ? (qty > 1 ? `${name} (x${qty})` : name) : null;
            })
            .filter(Boolean)
            .join(', ');

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          const label = item.splitMode === 'shared' ? 'total' : 'each';
          let dividedText = '';
          if (item.splitMode === 'shared' && item.participantIds.length > 0) {
            const perPerson = item.price / item.participantIds.length;
            // Need our custom round func or just toFixed
            dividedText = ` (${perPerson.toLocaleString()} ${trip.defaultCurrency}/person)`;
          }
          doc.text(`• ${item.description || 'Item'} — ${item.price.toLocaleString()} ${trip.defaultCurrency} ${label}${dividedText} (${whoOrdered})`, margin + 10, y);
          y += 4.5;
        });
        y += 2;
      }

      // Receipt/Menu image embeds
      if (exp.receiptImage || exp.menuImage) {
        checkPageBreak(45);
        let imgX = margin + 6;
        if (exp.receiptImage) {
          try {
            doc.addImage(exp.receiptImage, 'JPEG', imgX, y, 35, 35);
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text('Receipt Photo', imgX, y + 38);
            imgX += 42;
          } catch (e) {
            console.error('Error adding receipt image to PDF', e);
          }
        }
        if (exp.menuImage) {
          try {
            doc.addImage(exp.menuImage, 'JPEG', imgX, y, 35, 35);
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text('Menu Photo', imgX, y + 38);
          } catch (e) {
            console.error('Error adding menu image to PDF', e);
          }
        }
        y += 42;
      }

      y += 4;
    });
  }

  // --- BALANCE SHEET ---
  checkPageBreak(35);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text('Balance Sheet', margin, y);
  y += 8;

  // Header row
  doc.setFillColor(226, 232, 240);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('PARTICIPANT', margin + 3, y + 4.5);
  doc.text('SPENT', margin + 60, y + 4.5);
  doc.text('SHARE', margin + 100, y + 4.5);
  doc.text('NET BALANCE', margin + contentWidth - 3, y + 4.5, { align: 'right' });
  y += 8;

  summary.participantSummaries.forEach(p => {
    checkPageBreak(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(p.name, margin + 3, y);
    doc.text(`${p.totalSpent.toLocaleString()} ${trip.defaultCurrency}`, margin + 60, y);
    doc.text(`${p.totalShare.toLocaleString()} ${trip.defaultCurrency}`, margin + 100, y);

    if (p.netBalance > 0.01) {
      doc.setTextColor(16, 185, 129);
      doc.text(`+${p.netBalance.toLocaleString()} ${trip.defaultCurrency} (gets back)`, margin + contentWidth - 3, y, { align: 'right' });
    } else if (p.netBalance < -0.01) {
      doc.setTextColor(239, 68, 68);
      doc.text(`-${Math.abs(p.netBalance).toLocaleString()} ${trip.defaultCurrency} (owes)`, margin + contentWidth - 3, y, { align: 'right' });
    } else {
      doc.setTextColor(148, 163, 184);
      doc.text('Settled', margin + contentWidth - 3, y, { align: 'right' });
    }
    y += 6;
  });

  // --- SETTLEMENT INSTRUCTIONS GUIDE ---
  checkPageBreak(30);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text('Settlement Guide (Who Pays Whom)', margin, y);
  y += 8;

  if (settlements.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(16, 185, 129);
    doc.text('Everything is fully settled! No payments required.', margin, y);
    y += 10;
  } else {
    settlements.forEach(s => {
      checkPageBreak(8);
      doc.setFillColor(243, 244, 246);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(`👉 ${s.fromName} pays ${s.toName}`, margin + 4, y + 5);
      doc.setTextColor(16, 185, 129);
      doc.text(`${s.amount.toLocaleString()} ${trip.defaultCurrency}`, margin + contentWidth - 4, y + 5, { align: 'right' });
      y += 10;
    });
  }

  // --- FOOTER ---
  y += 10;
  checkPageBreak(15);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Generated via PerHead App — Smart Trip Expense Manager', margin + contentWidth / 2, y, { align: 'center' });

  // SAVE AND SHARE LOGIC
  const filename = `PerHead_Receipt_${trip.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;

  // Base64 output from jsPDF
  const pdfBase64 = doc.output('datauristring').split(',')[1];

  try {
    // Try native Capacitor file save + share
    const savedFile = await Filesystem.writeFile({
      path: filename,
      data: pdfBase64,
      directory: Directory.Cache,
    });

    await Share.share({
      title: `${trip.name} - Expense Receipt PDF`,
      text: `Here is the full PDF expense receipt for ${trip.name}. Generated by PerHead.`,
      url: savedFile.uri,
      dialogTitle: 'Share Receipt PDF',
    });
  } catch (err) {
    console.log('Native share failed or web environment, falling back to direct PDF download:', err);
    doc.save(filename);
  }
}
