import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getGeminiClient } from './aiProvider.ts';

export type DocumentTemplateKind =
  | 'cv'
  | 'cover_letter'
  | 'official_letter'
  | 'business_doc'
  | 'image_to_pdf';

export interface GeneratePdfInput {
  kind: DocumentTemplateKind;
  title: string;
  bodyText: string;
  authorName?: string;
  imageDataUrl?: string;
}

function wrapLines(text: string, maxCharsPerLine = 84): string[] {
  const out: string[] = [];
  for (const paragraph of text.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = paragraph.trimEnd();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxCharsPerLine) {
        if (current) out.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || 'hush-document.pdf';
}

export function sanitizeForWinAnsi(text: string): string {
  const mapped = text
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u00A0/g, ' ');
  let out = '';
  for (let i = 0; i < mapped.length; i++) {
    const code = mapped.charCodeAt(i);
    if (code === 10 || code === 13 || code === 9 || (code >= 32 && code <= 255)) {
      out += mapped[i];
    }
  }
  return out;
}

export async function generatePdfDocument(
  input: GeneratePdfInput
): Promise<{
  fileName: string;
  mimeType: string;
  base64Pdf: string;
  byteLength: number;
  pageCount: number;
}> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const safeTitle = sanitizeForWinAnsi(input.title.trim()).slice(0, 90);
  const safeAuthor = input.authorName
    ? sanitizeForWinAnsi(input.authorName.trim()).slice(0, 80)
    : '';
  const safeBody = sanitizeForWinAnsi(input.bodyText || '');

  if (input.kind === 'image_to_pdf' && input.imageDataUrl) {
    const commaIdx = input.imageDataUrl.indexOf(',');
    const meta = commaIdx >= 0 ? input.imageDataUrl.slice(0, commaIdx) : '';
    const b64 = commaIdx >= 0 ? input.imageDataUrl.slice(commaIdx + 1) : input.imageDataUrl;
    const imgBytes = Buffer.from(b64, 'base64');
    const isPngMagic =
      imgBytes.length >= 4 &&
      imgBytes[0] === 0x89 &&
      imgBytes[1] === 0x50 &&
      imgBytes[2] === 0x4e &&
      imgBytes[3] === 0x47;
    const embedded =
      isPngMagic || meta.includes('png')
        ? await pdfDoc.embedPng(imgBytes).catch(() => pdfDoc.embedJpg(imgBytes))
        : await pdfDoc.embedJpg(imgBytes).catch(() => pdfDoc.embedPng(imgBytes));

    const pageWidth = 595.28; // A4
    const pageHeight = 841.89;
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const margin = 40;
    const maxW = pageWidth - margin * 2;
    const maxH = pageHeight - margin * 2 - 36;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    if (safeTitle) {
      page.drawText(safeTitle, {
        x: margin,
        y: pageHeight - margin - 14,
        size: 13,
        font: fontBold,
        color: rgb(0.12, 0.12, 0.16),
      });
    }

    page.drawImage(embedded, {
      x: (pageWidth - drawW) / 2,
      y: pageHeight - margin - 32 - drawH,
      width: drawW,
      height: drawH,
    });
  } else {
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 52;
    let page = pdfDoc.addPage([pageWidth, pageHeight]);
    let cursorY = pageHeight - margin;

    page.drawText(safeTitle || 'HUSH Document', {
      x: margin,
      y: cursorY,
      size: 18,
      font: fontBold,
      color: rgb(0.11, 0.11, 0.15),
    });
    cursorY -= 22;

    if (safeAuthor) {
      page.drawText(`Prepared for: ${safeAuthor}`, {
        x: margin,
        y: cursorY,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.35, 0.35, 0.42),
      });
      cursorY -= 16;
    }

    page.drawLine({
      start: { x: margin, y: cursorY },
      end: { x: pageWidth - margin, y: cursorY },
      thickness: 0.8,
      color: rgb(0.82, 0.82, 0.88),
    });
    cursorY -= 22;

    const lines = wrapLines(safeBody, 82);
    for (const line of lines) {
      if (cursorY < margin + 20) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - margin;
      }
      if (line === '') {
        cursorY -= 10;
        continue;
      }
      const isHeading = line.endsWith(':') && line.length <= 48;
      page.drawText(line, {
        x: margin,
        y: cursorY,
        size: isHeading ? 12 : 10.8,
        font: isHeading ? fontBold : fontRegular,
        color: rgb(0.15, 0.15, 0.19),
      });
      cursorY -= isHeading ? 18 : 15;
    }
  }

  const pdfBytes = await pdfDoc.save();
  const base64Pdf = Buffer.from(pdfBytes).toString('base64');
  const rawName = `${input.title || input.kind}`.toLowerCase();
  const fileName = sanitizeFileName(
    rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`
  );

  return {
    fileName,
    mimeType: 'application/pdf',
    base64Pdf,
    byteLength: pdfBytes.length,
    pageCount: pdfDoc.getPageCount(),
  };
}

export async function extractDocumentContent(params: {
  fileName: string;
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
}): Promise<{
  extractedText: string;
  detectedLanguage: 'en' | 'rw' | 'fr';
  summary: string;
}> {
  if (params.textContent && params.textContent.trim()) {
    const clean = params.textContent.trim().slice(0, 18000);
    return {
      extractedText: clean,
      detectedLanguage: detectTextLanguage(clean),
      summary: `Extracted ${clean.length} characters from ${params.fileName}.`,
    };
  }

  if (!params.dataUrl) {
    throw new Error('Document data is empty.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is required for OCR extraction.');
  }

  const commaIdx = params.dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? params.dataUrl.slice(commaIdx + 1) : params.dataUrl;
  const prompt =
    'Extract all readable text accurately from this document/image (OCR) and preserve headings and bullet structure. Do not invent missing words.';

  let extractedText = '';
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'image/png',
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      },
    });
    extractedText = (res.text ?? '').trim();
  } catch {
    const fallback = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'image/png',
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      },
    });
    extractedText = (fallback.text ?? '').trim();
  }

  return {
    extractedText,
    detectedLanguage: detectTextLanguage(extractedText),
    summary: `OCR completed for ${params.fileName} (${extractedText.length} chars).`,
  };
}

export function detectTextLanguage(text: string): 'en' | 'rw' | 'fr' {
  const lower = ` ${text.toLowerCase()} `;
  const rwHints = [
    ' muraho ',
    ' amakuru ',
    ' ndashaka ',
    ' icyo ',
    ' uko ',
    ' kandi ',
    ' mugihe ',
    ' igisubizo ',
    ' irembo ',
    ' umusoro ',
    ' ikoranabuhanga ',
    ' urakoze ',
    ' umeze ',
    ' ukora ',
    ' mfasha ',
    ' nyigisha ',
  ];
  const frHints = [
    ' bonjour ',
    ' merci ',
    ' comment ',
    ' pourquoi ',
    ' avec ',
    ' pour ',
    ' je veux ',
    " s'il vous ",
    ' est-ce ',
    ' utiliser ',
    ' mon ',
    ' dans ',
  ];
  const enHints = [
    ' the ',
    ' and ',
    ' for ',
    ' my ',
    ' how ',
    ' create ',
    ' build ',
    ' what ',
    ' with ',
    ' your ',
  ];
  let rwScore = 0;
  let frScore = 0;
  let enScore = 0;
  for (const h of rwHints) if (lower.includes(h)) rwScore += 1;
  for (const h of frHints) if (lower.includes(h)) frScore += 1;
  for (const h of enHints) if (lower.includes(h)) enScore += 1;
  if (rwScore > 0 && rwScore >= frScore && rwScore >= enScore) return 'rw';
  if (frScore > 0 && frScore > enScore) return 'fr';
  return 'en';
}
