import { jsPDF } from 'jspdf';
import type { ConsultationRecord, TranscriptMessage } from '../types';
import { getMeetGramLogoPngDataUrl } from '../components/MeetGramLogo';

function formatReportDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function sanitizeFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `meet-gram-ai-report-${cleaned || 'summary'}.pdf`;
}

function hasNonLatinScript(text: string): boolean {
  // jsPDF built-in fonts only cover basic Latin-1 reliably; detect Indic/Urdu/other scripts
  return /[^\u0000-\u00FF]/.test(text);
}

function applyVectorWatermark(doc: jsPDF, logoDataUrl: string | null) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Save graphics state & draw subtle watermark crest + diagonal "MEET GRAM AI" text
  doc.saveGraphicsState();
  const GStateCtor = (doc as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState;
  if (GStateCtor) {
    doc.setGState(new GStateCtor({ opacity: 0.06 }));
  }

  if (logoDataUrl) {
    const logoSize = 68;
    doc.addImage(logoDataUrl, 'PNG', (pageW - logoSize) / 2, (pageH - logoSize) / 2 - 12, logoSize, logoSize);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(46);
  doc.setTextColor(15, 118, 110);
  doc.text('MEET GRAM AI', pageW / 2, pageH / 2 + 28, {
    align: 'center',
    angle: 35,
  });

  doc.setFontSize(13);
  doc.text('OFFICIAL CONSULTATION SUMMARY', pageW / 2, pageH / 2 + 40, {
    align: 'center',
    angle: 35,
  });

  // Subtle top-right & bottom-left repeated watermark stamps
  doc.setFontSize(18);
  doc.text('MEET GRAM AI', pageW * 0.25, pageH * 0.22, { align: 'center', angle: 35 });
  doc.text('MEET GRAM AI', pageW * 0.78, pageH * 0.82, { align: 'center', angle: 35 });

  doc.restoreGraphicsState();
}

function drawVectorPageHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  record: ConsultationRecord,
  isFirstPage: boolean
) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 15;

  // Deep teal top accent stripe
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageW, 4, 'F');

  if (isFirstPage) {
    // Full official header band
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 4, pageW, 28, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(0, 32, pageW, 32);

    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', margin, 9, 17, 17);
    }

    const textStartX = logoDataUrl ? margin + 21 : margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(15, 23, 42);
    doc.text('Meet Gram AI', textStartX, 16.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 118, 110);
    doc.text('OFFICIAL CONSULTATION & SUMMARY REPORT', textStartX, 22.5);

    // Right side metadata
    const reportId = `MG-${(record.id || 'SESSION').slice(0, 8).toUpperCase()}`;
    const generatedDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(`Report ID: ${reportId}`, pageW - margin, 14.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Issued: ${generatedDate}`, pageW - margin, 19.5, { align: 'right' });
    doc.text(`Domain: ${record.domain.toUpperCase()}`, pageW - margin, 24.2, { align: 'right' });
  } else {
    // Compact continuation header
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', margin, 7.5, 8, 8);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Meet Gram AI', logoDataUrl ? margin + 10.5 : margin, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(record.chiefConcern.slice(0, 72), pageW - margin, 13, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, 17.5, pageW - margin, 17.5);
  }
}

function drawVectorPageFooter(doc: jsPDF, pageNum: number, totalPages: number, domain: string) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, pageH - 16, pageW - margin, pageH - 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  const footerNote =
    domain === 'healthcare'
      ? 'Meet Gram AI · Educational triage summary only; consult a licensed physician for formal diagnosis or prescriptions.'
      : 'Meet Gram AI · Official AI Specialist Consultation Summary Report.';
  doc.text(footerNote, margin, pageH - 10.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 10.5, { align: 'right' });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Fallback high-DPI canvas renderer for reports containing non-Latin scripts
 * (Hindi, Odia, Tamil, Telugu, Urdu, Sanskrit, Bengali, etc.) so Unicode fonts
 * render crisply inside the downloaded PDF alongside the logo and watermark.
 */
async function downloadUnicodeCanvasPdf(
  record: ConsultationRecord,
  transcript: TranscriptMessage[],
  logoDataUrl: string | null
) {
  const W = 1240; // ~150 DPI A4 width
  const H = 1754; // ~150 DPI A4 height
  const M = 76;
  const contentW = W - M * 2;
  const bottomLimit = H - 104;

  const logoImg = logoDataUrl
    ? await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = logoDataUrl;
      })
    : null;

  const pages: HTMLCanvasElement[] = [];
  let canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;

  const startNewPage = (first: boolean) => {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d')!;
    pages.push(canvas);

    // White background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Watermark
    ctx.save();
    ctx.globalAlpha = 0.065;
    if (logoImg) {
      ctx.drawImage(logoImg, (W - 340) / 2, (H - 340) / 2 - 40, 340, 340);
    }
    ctx.translate(W / 2, H / 2 + 80);
    ctx.rotate((-32 * Math.PI) / 180);
    ctx.font = 'bold 116px "Plus Jakarta Sans", "DM Sans", sans-serif';
    ctx.fillStyle = '#0F766E';
    ctx.textAlign = 'center';
    ctx.fillText('MEET GRAM AI', 0, 0);
    ctx.font = '600 32px "DM Sans", sans-serif';
    ctx.fillText('OFFICIAL CONSULTATION SUMMARY', 0, 52);
    ctx.restore();

    // Top teal stripe
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, W, 18);

    if (first) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 18, W, 148);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 166);
      ctx.lineTo(W, 166);
      ctx.stroke();

      if (logoImg) {
        ctx.drawImage(logoImg, M, 46, 86, 86);
      }
      const tx = logoImg ? M + 108 : M;
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'left';
      ctx.font = 'bold 42px "Plus Jakarta Sans", "DM Sans", sans-serif';
      ctx.fillText('Meet Gram AI', tx, 88);

      ctx.fillStyle = '#0F766E';
      ctx.font = '600 20px "DM Sans", sans-serif';
      ctx.fillText('OFFICIAL CONSULTATION & SUMMARY REPORT', tx, 120);

      const reportId = `MG-${(record.id || 'SESSION').slice(0, 8).toUpperCase()}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 22px "DM Sans", sans-serif';
      ctx.fillText(`Report ID: ${reportId}`, W - M, 76);
      ctx.fillStyle = '#64748B';
      ctx.font = '20px "DM Sans", sans-serif';
      ctx.fillText(`Domain: ${record.domain.toUpperCase()}`, W - M, 108);
      ctx.fillText(`Language: ${record.language}`, W - M, 136);
      ctx.textAlign = 'left';
      return 212;
    }

    if (logoImg) {
      ctx.drawImage(logoImg, M, 38, 42, 42);
    }
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px "Plus Jakarta Sans", "DM Sans", sans-serif';
    ctx.fillText('Meet Gram AI', logoImg ? M + 56 : M, 68);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, 98);
    ctx.lineTo(W - M, 98);
    ctx.stroke();
    return 140;
  };

  let y = startNewPage(true);

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      y = startNewPage(false);
    }
  };

  const drawTextBlock = (text: string, font: string, color: string, lineH: number, indent = 0) => {
    ctx.font = font;
    ctx.fillStyle = color;
    const lines = wrapCanvasText(ctx, text, contentW - indent);
    for (const line of lines) {
      ensureSpace(lineH);
      ctx.fillText(line, M + indent, y);
      y += lineH;
    }
  };

  // Title & Metadata
  drawTextBlock(record.chiefConcern, 'bold 34px "DM Sans", sans-serif', '#0F172A', 44);
  y += 8;
  drawTextBlock(
    `${record.agentName}  ·  ${record.agentTitle}  ·  Duration: ${formatReportDuration(record.durationSeconds)}  ·  ${record.createdAtDisplay || new Date().toLocaleDateString()}`,
    '22px "DM Sans", sans-serif',
    '#475569',
    32
  );
  y += 28;

  // Summary
  ensureSpace(64);
  ctx.fillStyle = '#0F766E';
  ctx.fillRect(M, y - 22, 6, 28);
  drawTextBlock('Executive Summary', 'bold 26px "DM Sans", sans-serif', '#0F172A', 36, 18);
  y += 8;
  drawTextBlock(record.summary, '24px "DM Sans", sans-serif', '#334155', 36);
  y += 26;

  // Key Findings
  if (record.keyFindings?.length) {
    ensureSpace(64);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(M, y - 22, 6, 28);
    drawTextBlock(
      record.domain === 'interview' ? 'Evaluation & Observations' : 'Key Findings',
      'bold 26px "DM Sans", sans-serif',
      '#0F172A',
      36,
      18
    );
    y += 8;
    for (const item of record.keyFindings) {
      drawTextBlock(`•  ${item}`, '23px "DM Sans", sans-serif', '#334155', 34, 14);
      y += 6;
    }
    y += 20;
  }

  // Recommendations
  if (record.recommendations?.length) {
    ensureSpace(64);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(M, y - 22, 6, 28);
    drawTextBlock(
      record.domain === 'interview' ? 'Practice Plan & Next Steps' : 'Recommendations & Next Steps',
      'bold 26px "DM Sans", sans-serif',
      '#0F172A',
      36,
      18
    );
    y += 8;
    for (const item of record.recommendations) {
      drawTextBlock(`•  ${item}`, '23px "DM Sans", sans-serif', '#334155', 34, 14);
      y += 6;
    }
    y += 20;
  }

  // Detected ML intents
  if (record.detectedIntents?.length) {
    ensureSpace(50);
    drawTextBlock(
      `ML Classified Topics: ${record.detectedIntents.join('  ·  ')}`,
      '600 21px "DM Sans", sans-serif',
      '#0F766E',
      30
    );
    y += 24;
  }

  // Transcript
  if (transcript.length > 0) {
    ensureSpace(70);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(M, y - 22, 6, 28);
    drawTextBlock('Session Transcript', 'bold 26px "DM Sans", sans-serif', '#0F172A', 36, 18);
    y += 10;
    for (const msg of transcript) {
      const speaker = msg.role === 'user' ? 'You' : record.agentName;
      drawTextBlock(
        `${speaker}${msg.mlIntent ? ` · ${msg.mlIntent}` : ''}`,
        'bold 20px "DM Sans", sans-serif',
        msg.role === 'user' ? '#0F766E' : '#1E293B',
        28
      );
      drawTextBlock(msg.text, '21px "DM Sans", sans-serif', '#334155', 30, 12);
      y += 12;
    }
  }

  // Paint footers with total page count and pack into jsPDF
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWmm = doc.internal.pageSize.getWidth();
  const pageHmm = doc.internal.pageSize.getHeight();

  pages.forEach((pCanvas, idx) => {
    const pCtx = pCanvas.getContext('2d')!;
    pCtx.strokeStyle = '#E2E8F0';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.moveTo(M, H - 72);
    pCtx.lineTo(W - M, H - 72);
    pCtx.stroke();
    pCtx.fillStyle = '#64748B';
    pCtx.font = '19px "DM Sans", sans-serif';
    pCtx.textAlign = 'left';
    pCtx.fillText(
      record.domain === 'healthcare'
        ? 'Meet Gram AI · Educational triage summary; consult a licensed physician for diagnosis or prescriptions.'
        : 'Meet Gram AI · Official AI Specialist Consultation Summary Report.',
      M,
      H - 42
    );
    pCtx.textAlign = 'right';
    pCtx.font = 'bold 19px "DM Sans", sans-serif';
    pCtx.fillText(`Page ${idx + 1} of ${pages.length}`, W - M, H - 42);

    if (idx > 0) doc.addPage();
    doc.addImage(pCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageWmm, pageHmm);
  });

  doc.save(sanitizeFilename(record.chiefConcern));
}

export async function downloadConsultationReportPdf(
  record: ConsultationRecord,
  transcript: TranscriptMessage[] = []
): Promise<void> {
  let logoDataUrl: string | null = null;
  try {
    logoDataUrl = await getMeetGramLogoPngDataUrl(256);
  } catch {
    logoDataUrl = null;
  }

  const combinedText = [
    record.chiefConcern,
    record.summary,
    record.agentName,
    record.agentTitle,
    ...(record.keyFindings || []),
    ...(record.recommendations || []),
    ...(record.detectedIntents || []),
    ...transcript.map((m) => m.text),
  ].join(' ');

  if (hasNonLatinScript(combinedText)) {
    await downloadUnicodeCanvasPdf(record, transcript, logoDataUrl);
    return;
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const bottomY = pageH - 22;

  applyVectorWatermark(doc, logoDataUrl);
  drawVectorPageHeader(doc, logoDataUrl, record, true);

  let y = 42;

  const startContinuationPage = () => {
    doc.addPage();
    applyVectorWatermark(doc, logoDataUrl);
    drawVectorPageHeader(doc, logoDataUrl, record, false);
    y = 26;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomY) {
      startContinuationPage();
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y - 3.6, 1.8, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin + 4.5, y);
    y += 6.5;
  };

  // Report title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(record.chiefConcern, contentW) as string[];
  for (const line of titleLines) {
    ensureSpace(7);
    doc.text(line, margin, y);
    y += 7;
  }
  y += 2;

  // Session metadata card
  const metaRows = [
    ['Specialist', `${record.agentName} (${record.agentTitle})`],
    ['Language', record.language],
    ['Duration', formatReportDuration(record.durationSeconds)],
    ['Session Date', record.createdAtDisplay || new Date().toLocaleDateString('en-IN')],
  ];
  const cardH = 22;
  ensureSpace(cardH + 6);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, cardH, 2.5, 2.5, 'FD');

  doc.setFontSize(8.2);
  metaRows.forEach(([label, val], idx) => {
    const colX = idx % 2 === 0 ? margin + 4 : margin + contentW / 2 + 2;
    const rowY = idx < 2 ? y + 7.5 : y + 16;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(`${label.toUpperCase()}:`, colX, rowY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const maxValW = contentW / 2 - 28;
    const truncated = doc.splitTextToSize(String(val), maxValW)[0] || '';
    doc.text(truncated, colX + 24, rowY);
  });
  y += cardH + 9;

  // Executive Summary
  drawSectionHeading('Executive Summary');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(record.summary, contentW) as string[];
  for (const line of summaryLines) {
    ensureSpace(5.2);
    doc.text(line, margin, y);
    y += 5;
  }
  y += 5;

  // Key Findings
  if (record.keyFindings?.length) {
    drawSectionHeading(
      record.domain === 'interview' ? 'Candidate Evaluation & Observations' : 'Key Findings'
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    for (const item of record.keyFindings) {
      const lines = doc.splitTextToSize(item, contentW - 7) as string[];
      ensureSpace(lines.length * 4.8 + 2);
      doc.setFillColor(15, 118, 110);
      doc.circle(margin + 2, y - 1.2, 0.9, 'F');
      for (const line of lines) {
        doc.text(line, margin + 6, y);
        y += 4.8;
      }
      y += 1.4;
    }
    y += 4;
  }

  // Recommendations
  if (record.recommendations?.length) {
    drawSectionHeading(
      record.domain === 'interview' ? 'Practice Plan & Next Steps' : 'Recommendations & Care Plan'
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    for (const item of record.recommendations) {
      const lines = doc.splitTextToSize(item, contentW - 7) as string[];
      ensureSpace(lines.length * 4.8 + 2);
      doc.setFillColor(30, 41, 59);
      doc.circle(margin + 2, y - 1.2, 0.9, 'F');
      for (const line of lines) {
        doc.text(line, margin + 6, y);
        y += 4.8;
      }
      y += 1.4;
    }
    y += 4;
  }

  // ML Classified Topics
  if (record.detectedIntents?.length) {
    drawSectionHeading('ML Classified Topics');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 118, 110);
    const topicLines = doc.splitTextToSize(record.detectedIntents.join('  ·  '), contentW) as string[];
    for (const line of topicLines) {
      ensureSpace(5);
      doc.text(line, margin, y);
      y += 4.8;
    }
    y += 4;
  }

  // Optional Transcript
  if (transcript.length > 0) {
    drawSectionHeading('Session Transcript');
    for (const msg of transcript) {
      const speaker = msg.role === 'user' ? 'You' : record.agentName;
      const meta = msg.mlIntent ? `  ·  ${msg.mlIntent}` : '';
      const bodyLines = doc.splitTextToSize(msg.text, contentW - 6) as string[];
      ensureSpace(Math.min(bodyLines.length * 4.5 + 8, 36));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(msg.role === 'user' ? 15 : 30, msg.role === 'user' ? 118 : 41, msg.role === 'user' ? 110 : 59);
      doc.text(`${speaker}${meta}`, margin, y);
      y += 4.3;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(51, 65, 85);
      for (const line of bodyLines) {
        ensureSpace(4.6);
        doc.text(line, margin + 3, y);
        y += 4.4;
      }
      y += 2.6;
    }
  }

  // Stamp footers with accurate Page X of Y on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawVectorPageFooter(doc, i, totalPages, record.domain);
  }

  doc.save(sanitizeFilename(record.chiefConcern));
}
