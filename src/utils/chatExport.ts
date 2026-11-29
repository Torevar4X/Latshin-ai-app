import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { Conversation, Message } from '../types';

export type ExportFormat = 'pdf' | 'docx' | 'md' | 'html' | 'txt' | 'json' | 'rtf' | 'custom';
export type ExportTemplate = 'executive' | 'academic' | 'minimal';

export interface ConversationExportBundle {
  conversation: Conversation;
  messages: Message[];
}

export interface MarkdownExportOptions {
  includeTimestamps?: boolean;
  includeMetadataHeader?: boolean;
  isRtl?: boolean;
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function hasArabic(text: string): boolean {
  return ARABIC_CHAR_REGEX.test(text);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(0, 64) || 'latshin-chat-export';
}

function formatMessageTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatMessageMarkdownBody(msg: Message, isRtl = false): string {
  const sections: string[] = [];

  if (msg.media_type === 'video' && msg.video_data) {
    const v = msg.video_data;
    const meta = [v.model || 'Video Studio', v.aspect_ratio, v.duration, v.resolution || '1080p']
      .filter(Boolean)
      .join(' · ');
    sections.push(`> **${isRtl ? 'فيديو مولّد' : 'Generated Video'}** (${meta})`);
    if (v.prompt) {
      sections.push(`**${isRtl ? 'الوصف' : 'Prompt'}:** ${v.prompt}`);
    }
    if (v.video_url && !v.video_url.startsWith('data:')) {
      sections.push(`[${isRtl ? 'رابط الفيديو' : 'Video Asset'}](${v.video_url})`);
    }
  } else if (msg.media_type === 'image' && msg.image_data) {
    const img = msg.image_data;
    const label = img.caption || img.prompt || (isRtl ? 'صورة مرفقة' : 'Image');
    if (img.image_url && !img.image_url.startsWith('data:')) {
      sections.push(`![${label}](${img.image_url})`);
    } else {
      sections.push(`> **[${isRtl ? 'صورة' : 'Image'}]** ${label}`);
    }
    if (msg.content && msg.content !== label) {
      sections.push(msg.content);
    }
  } else if (msg.content?.trim()) {
    sections.push(msg.content.trim());
  }

  if (Array.isArray(msg.sources) && msg.sources.length > 0) {
    const srcLines = msg.sources.map(
      (s) =>
        `- **[${s.index}] [${s.title}](${s.url})** — ${s.provider}${s.year ? ` (${s.year})` : ''}`
    );
    sections.push(`#### ${isRtl ? 'المصادر الموثوقة' : 'Verified Sources'}\n${srcLines.join('\n')}`);
  }

  if (Array.isArray(msg.research_videos) && msg.research_videos.length > 0) {
    const vidLines = msg.research_videos.map(
      (v) =>
        `- **[${v.title}](${v.url})** — ${v.channel}${v.duration ? ` (${v.duration})` : ''}`
    );
    sections.push(`#### ${isRtl ? 'مقاطع الفيديو الشارحة' : 'Explanatory Videos'}\n${vidLines.join('\n')}`);
  }

  return sections.join('\n\n') || (isRtl ? '(رسالة فارغة)' : '(Empty message)');
}

/**
 * Generates a clean, well-structured Markdown version of one or more conversations.
 */
export function generateConversationMarkdown(
  bundles: ConversationExportBundle[],
  options: MarkdownExportOptions = {}
): string {
  const { includeTimestamps = true, includeMetadataHeader = true, isRtl = false } = options;
  if (bundles.length === 0) return '';

  const totalMessages = bundles.reduce((acc, b) => acc + b.messages.length, 0);
  const exportedAt = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const parts: string[] = [];

  if (includeMetadataHeader) {
    const docTitle =
      bundles.length === 1
        ? bundles[0].conversation.title || (isRtl ? 'محادثة لاتشين' : 'Latshin AI Conversation')
        : isRtl
        ? `تصدير ${bundles.length} محادثات — Latshin AI`
        : `Latshin AI Conversation Archive (${bundles.length} Chats)`;

    parts.push(`# ${docTitle}`);
    parts.push(
      [
        `> **${isRtl ? 'المصدر' : 'Source'}:** Latshin AI`,
        `> **${isRtl ? 'تاريخ التصدير' : 'Exported'}:** ${exportedAt}`,
        `> **${isRtl ? 'عدد المحادثات' : 'Conversations'}:** ${bundles.length} · **${
          isRtl ? 'إجمالي الرسائل' : 'Total Messages'
        }:** ${totalMessages}`,
      ].join('\n')
    );
    parts.push('---');
  }

  bundles.forEach((bundle, bIdx) => {
    const { conversation, messages } = bundle;
    if (bundles.length > 1) {
      parts.push(`## ${bIdx + 1}. ${conversation.title || 'Untitled Chat'}`);
      parts.push(
        `*${messages.length} ${isRtl ? 'رسالة' : 'messages'} · ${
          isRtl ? 'آخر تحديث' : 'Updated'
        }: ${formatMessageTime(conversation.updated_at)}*`
      );
    }

    if (messages.length === 0) {
      parts.push(isRtl ? '*لا توجد رسائل في هذه المحادثة.*' : '*No messages in this conversation.*');
    } else {
      messages.forEach((msg) => {
        const roleLabel =
          msg.role === 'user'
            ? isRtl
              ? 'أنت'
              : 'You'
            : msg.role === 'assistant'
            ? 'Latshin AI'
            : isRtl
            ? 'النظام'
            : 'System';

        const metaBits: string[] = [];
        if (includeTimestamps) metaBits.push(formatMessageTime(msg.created_at));
        if (msg.model_used && msg.role === 'assistant') metaBits.push(msg.model_used);

        const heading =
          metaBits.length > 0
            ? `### ${roleLabel} · *${metaBits.join(' · ')}*`
            : `### ${roleLabel}`;

        parts.push(heading);
        parts.push(formatMessageMarkdownBody(msg, isRtl));
      });
    }

    if (bIdx < bundles.length - 1) {
      parts.push('---');
    }
  });

  return parts.join('\n\n').trim() + '\n';
}

interface ParsedContentSegment {
  kind: 'heading' | 'code' | 'table' | 'bullet' | 'numbered' | 'quote' | 'paragraph';
  text: string;
  level?: number;
  language?: string;
  rows?: string[][];
}

function parseMarkdownForDocExport(raw: string): ParsedContentSegment[] {
  const lines = raw.split('\n');
  const out: ParsedContentSegment[] = [];
  let inCode = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      const joined = paraLines.join('\n').trim();
      if (joined) out.push({ kind: 'paragraph', text: joined });
      paraLines = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      if (inCode) {
        out.push({ kind: 'code', text: codeLines.join('\n'), language: codeLang || 'code' });
        codeLines = [];
        codeLang = '';
        inCode = false;
      } else {
        flushPara();
        inCode = true;
        codeLang = line.trim().replace(/^```/, '').trim();
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      lines[i + 1].includes('|') &&
      /^\|?(\s*:?-{2,}:?\s*\|)+\s*$/.test(lines[i + 1].trim() + (lines[i + 1].trim().endsWith('|') ? '' : '|'))
    ) {
      flushPara();
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const rows: string[][] = [parseCells(line)];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim().length > 1) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      i--;
      out.push({ kind: 'table', text: '', rows });
      continue;
    }

    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushPara();
      out.push({ kind: 'heading', level: hMatch[1].length, text: hMatch[2].replace(/\*\*/g, '').trim() });
      continue;
    }

    if (line.trim().startsWith('>')) {
      flushPara();
      out.push({ kind: 'quote', text: line.replace(/^\s*>\s*/, '').trim() });
      continue;
    }

    const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      out.push({ kind: 'bullet', text: ulMatch[1].trim() });
      continue;
    }

    const olMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
    if (olMatch) {
      flushPara();
      out.push({ kind: 'numbered', text: `${olMatch[1]} ${olMatch[2].trim()}` });
      continue;
    }

    if (!line.trim()) {
      flushPara();
      continue;
    }

    paraLines.push(line);
  }

  if (inCode && codeLines.length > 0) {
    out.push({ kind: 'code', text: codeLines.join('\n'), language: codeLang || 'code' });
  }
  flushPara();
  return out;
}

function buildInlineRuns(text: string, baseColor: string, sizePt: number, isCode = false): TextRun[] {
  if (isCode) {
    return [
      new TextRun({
        text,
        font: 'Consolas',
        size: sizePt,
        color: baseColor,
      }),
    ];
  }
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`|\*.*?\*)/g);
  return tokens
    .filter(Boolean)
    .map((tok) => {
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
        return new TextRun({
          text: tok.slice(2, -2),
          bold: true,
          color: baseColor,
          size: sizePt,
          font: 'Calibri',
        });
      }
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
        return new TextRun({
          text: tok.slice(1, -1),
          font: 'Consolas',
          color: '0369A1',
          size: Math.max(18, sizePt - 2),
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
        });
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length >= 2) {
        return new TextRun({
          text: tok.slice(1, -1),
          italics: true,
          color: baseColor,
          size: sizePt,
          font: 'Calibri',
        });
      }
      return new TextRun({
        text: tok,
        color: baseColor,
        size: sizePt,
        font: 'Calibri',
      });
    });
}

function getTemplateTokens(template: ExportTemplate) {
  if (template === 'academic') {
    return {
      label: 'Academic Study Brief',
      labelAr: 'ملخص دراسة أكاديمي',
      bannerHex: '1E293B',
      accentHex: '0F766E',
      userBgHex: 'F0FDFA',
      userBorderHex: '0F766E',
      aiBgHex: 'FFFBEB',
      aiBorderHex: 'B45309',
      codeBgHex: 'F8FAFC',
      textHex: '1E293B',
      mutedHex: '475569',
    };
  }
  if (template === 'minimal') {
    return {
      label: 'Minimal Transcript',
      labelAr: 'نص محادثة مبسط',
      bannerHex: '18181B',
      accentHex: '52525B',
      userBgHex: 'F4F4F5',
      userBorderHex: '71717A',
      aiBgHex: 'FFFFFF',
      aiBorderHex: 'D4D4D8',
      codeBgHex: 'F4F4F5',
      textHex: '18181B',
      mutedHex: '71717A',
    };
  }
  // executive
  return {
    label: 'Modern Executive',
    labelAr: 'تقرير احترافي حديث',
    bannerHex: '0F172A',
    accentHex: '2563EB',
    userBgHex: 'EFF6FF',
    userBorderHex: '2563EB',
    aiBgHex: 'F8FAFC',
    aiBorderHex: '10B981',
    codeBgHex: '0F172A',
    textHex: '0F172A',
    mutedHex: '64748B',
  };
}

/**
 * Generates a native styled OpenXML Word (.docx) document using conversation templates.
 */
async function buildDocxBlob(
  bundles: ConversationExportBundle[],
  template: ExportTemplate,
  isRtl: boolean
): Promise<Blob> {
  const theme = getTemplateTokens(template);
  const totalMessages = bundles.reduce((acc, b) => acc + b.messages.length, 0);
  const exportedAt = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const mainTitle =
    bundles.length === 1
      ? bundles[0].conversation.title || (isRtl ? 'تقرير المحادثة' : 'Conversation Export')
      : isRtl
      ? `أرشيف محادثات لاتشين (${bundles.length})`
      : `Latshin AI Conversation Archive (${bundles.length} Chats)`;

  const children: Array<Paragraph | Table> = [];

  // 1. Styled Header Banner Table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: theme.bannerHex },
        bottom: { style: BorderStyle.SINGLE, size: 12, color: theme.accentHex },
        left: { style: BorderStyle.NONE, size: 0, color: theme.bannerHex },
        right: { style: BorderStyle.NONE, size: 0, color: theme.bannerHex },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: theme.bannerHex },
              margins: { top: 220, bottom: 220, left: 260, right: 260 },
              children: [
                new Paragraph({
                  bidirectional: isRtl || hasArabic(mainTitle),
                  spacing: { after: 60 },
                  children: [
                    new TextRun({
                      text: `LATSHIN AI · ${(isRtl ? theme.labelAr : theme.label).toUpperCase()}`,
                      bold: true,
                      size: 18,
                      color: '93C5FD',
                      font: 'Calibri',
                    }),
                  ],
                }),
                new Paragraph({
                  bidirectional: isRtl || hasArabic(mainTitle),
                  spacing: { after: 80 },
                  children: [
                    new TextRun({
                      text: mainTitle,
                      bold: true,
                      size: 36,
                      color: 'FFFFFF',
                      font: 'Calibri',
                    }),
                  ],
                }),
                new Paragraph({
                  bidirectional: isRtl,
                  children: [
                    new TextRun({
                      text: isRtl
                        ? `تاريخ التصدير: ${exportedAt}   |   المحادثات: ${bundles.length}   |   الرسائل: ${totalMessages}`
                        : `Exported: ${exportedAt}   |   Conversations: ${bundles.length}   |   Messages: ${totalMessages}`,
                      size: 19,
                      color: 'CBD5E1',
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  children.push(new Paragraph({ spacing: { after: 180 }, children: [] }));

  // 2. Render each conversation bundle with clean role cards
  bundles.forEach((bundle, bIdx) => {
    const { conversation, messages } = bundle;
    const convRtl = isRtl || hasArabic(conversation.title || '');

    if (bundles.length > 1) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          bidirectional: convRtl,
          spacing: { before: 240, after: 100 },
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: theme.accentHex },
          },
          children: [
            new TextRun({
              text: `${bIdx + 1}. ${conversation.title || 'Untitled Chat'}`,
              bold: true,
              size: 28,
              color: theme.textHex,
              font: 'Calibri',
            }),
          ],
        })
      );
    }

    messages.forEach((msg) => {
      const isUser = msg.role === 'user';
      const roleTitle = isUser
        ? convRtl
          ? 'أنت (المستخدم)'
          : 'You'
        : msg.role === 'assistant'
        ? 'Latshin AI'
        : 'System';
      const metaLine = [formatMessageTime(msg.created_at), msg.model_used].filter(Boolean).join(' · ');
      const bodyMd = formatMessageMarkdownBody(msg, convRtl);
      const segments = parseMarkdownForDocExport(bodyMd);

      const cellParagraphs: Array<Paragraph | Table> = [
        new Paragraph({
          bidirectional: convRtl || hasArabic(roleTitle),
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: roleTitle,
              bold: true,
              size: 22,
              color: isUser ? theme.userBorderHex : theme.aiBorderHex,
              font: 'Calibri',
            }),
            new TextRun({
              text: `   ${metaLine}`,
              size: 17,
              color: theme.mutedHex,
              font: 'Calibri',
            }),
          ],
        }),
      ];

      segments.forEach((seg) => {
        const segRtl = convRtl || hasArabic(seg.text);
        if (seg.kind === 'heading') {
          cellParagraphs.push(
            new Paragraph({
              bidirectional: segRtl,
              spacing: { before: 120, after: 60 },
              children: [
                new TextRun({
                  text: seg.text,
                  bold: true,
                  size: seg.level === 1 ? 26 : seg.level === 2 ? 23 : 21,
                  color: theme.textHex,
                  font: 'Calibri',
                }),
              ],
            })
          );
        } else if (seg.kind === 'code') {
          const isDarkCode = template === 'executive';
          cellParagraphs.push(
            new Paragraph({
              spacing: { before: 80, after: 80 },
              shading: {
                type: ShadingType.CLEAR,
                color: 'auto',
                fill: isDarkCode ? '0F172A' : theme.codeBgHex,
              },
              border: {
                left: { style: BorderStyle.SINGLE, size: 12, color: theme.accentHex },
              },
              children: buildInlineRuns(seg.text, isDarkCode ? 'E2E8F0' : theme.textHex, 19, true),
            })
          );
        } else if (seg.kind === 'table' && seg.rows && seg.rows.length > 0) {
          cellParagraphs.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: seg.rows.map(
                (row, rIdx) =>
                  new TableRow({
                    children: row.map(
                      (cell) =>
                        new TableCell({
                          shading:
                            rIdx === 0
                              ? { type: ShadingType.CLEAR, color: 'auto', fill: 'E2E8F0' }
                              : undefined,
                          margins: { top: 80, bottom: 80, left: 100, right: 100 },
                          children: [
                            new Paragraph({
                              bidirectional: hasArabic(cell) || convRtl,
                              children: [
                                new TextRun({
                                  text: cell.replace(/\*\*/g, ''),
                                  bold: rIdx === 0,
                                  size: 19,
                                  color: theme.textHex,
                                  font: 'Calibri',
                                }),
                              ],
                            }),
                          ],
                        })
                    ),
                  })
              ),
            })
          );
        } else if (seg.kind === 'quote') {
          cellParagraphs.push(
            new Paragraph({
              bidirectional: segRtl,
              spacing: { before: 60, after: 60 },
              indent: { left: 260 },
              border: {
                left: { style: BorderStyle.SINGLE, size: 10, color: theme.mutedHex },
              },
              children: buildInlineRuns(seg.text, theme.mutedHex, 20),
            })
          );
        } else if (seg.kind === 'bullet' || seg.kind === 'numbered') {
          cellParagraphs.push(
            new Paragraph({
              bidirectional: segRtl,
              spacing: { before: 40, after: 40 },
              indent: { left: 280 },
              children: buildInlineRuns(
                seg.kind === 'bullet' ? `•  ${seg.text}` : seg.text,
                theme.textHex,
                21
              ),
            })
          );
        } else {
          cellParagraphs.push(
            new Paragraph({
              bidirectional: segRtl,
              spacing: { before: 40, after: 80 },
              children: buildInlineRuns(seg.text, theme.textHex, 21),
            })
          );
        }
      });

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            left: {
              style: BorderStyle.SINGLE,
              size: 18,
              color: isUser ? theme.userBorderHex : theme.aiBorderHex,
            },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  shading: {
                    type: ShadingType.CLEAR,
                    color: 'auto',
                    fill: isUser ? theme.userBgHex : theme.aiBgHex,
                  },
                  margins: { top: 140, bottom: 140, left: 200, right: 200 },
                  children: cellParagraphs,
                }),
              ],
            }),
          ],
        })
      );

      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    });
  });

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Latshin AI · ${theme.label}`,
                    size: 16,
                    color: theme.mutedHex,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Latshin AI Conversation Transcript  ·  Page ',
                    size: 16,
                    color: theme.mutedHex,
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 16,
                    color: theme.mutedHex,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

/**
 * Wraps text onto an HTML5 Canvas supporting both LTR and RTL (Arabic) scripts cleanly.
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/**
 * Renders high-DPI A4 styled conversation template pages via Canvas and packages them
 * into a multi-page PDF via jsPDF — supporting both English and Arabic (RTL) scripts without font garbling.
 */
async function buildPdfBlob(
  bundles: ConversationExportBundle[],
  template: ExportTemplate,
  isRtl: boolean
): Promise<Blob> {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN_X = 76;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const FOOTER_Y = PAGE_H - 54;
  const MAX_Y = PAGE_H - 96;

  const theme = getTemplateTokens(template);
  const pages: HTMLCanvasElement[] = [];

  const createPage = (isFirst: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;

    // Page background
    ctx.fillStyle = template === 'academic' ? '#FFFDF9' : '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Subtle top accent stripe on subsequent pages
    if (!isFirst) {
      ctx.fillStyle = `#${theme.accentHex}`;
      ctx.fillRect(0, 0, PAGE_W, 8);
    }

    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage(true);
  let y = 0;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > MAX_Y) {
      ({ ctx } = createPage(false));
      y = 76;
    }
  };

  const totalMessages = bundles.reduce((acc, b) => acc + b.messages.length, 0);
  const exportedAt = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const docTitle =
    bundles.length === 1
      ? bundles[0].conversation.title || (isRtl ? 'تقرير المحادثة' : 'Latshin AI Conversation')
      : isRtl
      ? `أرشيف محادثات لاتشين (${bundles.length})`
      : `Latshin AI Conversation Archive (${bundles.length} Chats)`;

  // Cover Header Banner
  const bannerH = 216;
  ctx.fillStyle = `#${theme.bannerHex}`;
  ctx.fillRect(0, 0, PAGE_W, bannerH);
  ctx.fillStyle = `#${theme.accentHex}`;
  ctx.fillRect(0, bannerH - 8, PAGE_W, 8);

  const headerRtl = isRtl || hasArabic(docTitle);
  ctx.direction = headerRtl ? 'rtl' : 'ltr';
  ctx.textAlign = headerRtl ? 'right' : 'left';
  const anchorX = headerRtl ? PAGE_W - MARGIN_X : MARGIN_X;

  ctx.fillStyle = '#93C5FD';
  ctx.font = 'bold 20px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
  ctx.fillText(
    `LATSHIN AI  ·  ${(isRtl ? theme.labelAr : theme.label).toUpperCase()}`,
    anchorX,
    62
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 36px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
  const titleLines = wrapCanvasText(ctx, docTitle, CONTENT_W).slice(0, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, anchorX, 114 + idx * 42);
  });

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px "Public Sans", "Cairo", system-ui, sans-serif';
  ctx.fillText(
    isRtl
      ? `تاريخ التصدير: ${exportedAt}   ·   المحادثات: ${bundles.length}   ·   الرسائل: ${totalMessages}`
      : `Exported: ${exportedAt}   ·   Conversations: ${bundles.length}   ·   Messages: ${totalMessages}`,
    anchorX,
    bannerH - 28
  );

  y = bannerH + 46;

  // Render Messages
  for (let bIdx = 0; bIdx < bundles.length; bIdx++) {
    const { conversation, messages } = bundles[bIdx];
    const convRtl = isRtl || hasArabic(conversation.title || '');

    if (bundles.length > 1) {
      ensureSpace(74);
      ctx.direction = convRtl ? 'rtl' : 'ltr';
      ctx.textAlign = convRtl ? 'right' : 'left';
      ctx.fillStyle = `#${theme.textHex}`;
      ctx.font = 'bold 28px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
      ctx.fillText(
        `${bIdx + 1}. ${conversation.title || 'Untitled Chat'}`,
        convRtl ? PAGE_W - MARGIN_X : MARGIN_X,
        y
      );
      ctx.fillStyle = `#${theme.accentHex}`;
      ctx.fillRect(MARGIN_X, y + 14, CONTENT_W, 3);
      y += 48;
    }

    for (const msg of messages) {
      const isUser = msg.role === 'user';
      const roleTitle = isUser ? (convRtl ? 'أنت' : 'You') : msg.role === 'assistant' ? 'Latshin AI' : 'System';
      const meta = [formatMessageTime(msg.created_at), msg.model_used].filter(Boolean).join(' · ');
      const cleanBody = formatMessageMarkdownBody(msg, convRtl);
      const segments = parseMarkdownForDocExport(cleanBody);

      // Build flattened drawable lines for this message card
      interface DrawLine {
        text: string;
        font: string;
        color: string;
        lineHeight: number;
        isCode?: boolean;
        rtl: boolean;
      }

      const drawLines: DrawLine[] = [];
      for (const seg of segments) {
        const plain =
          seg.kind === 'table' && seg.rows
            ? seg.rows.map((r) => r.join('  |  ')).join('\n')
            : seg.text.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
        const subLines = plain.split('\n');

        for (const rawLine of subLines) {
          const lineRtl = convRtl || hasArabic(rawLine);
          const font =
            seg.kind === 'code'
              ? '20px "JetBrains Mono", monospace'
              : seg.kind === 'heading'
              ? 'bold 25px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif'
              : '22px "Public Sans", "Cairo", system-ui, sans-serif';
          ctx.font = font;
          const wrapped = wrapCanvasText(ctx, rawLine || ' ', CONTENT_W - 64);
          wrapped.forEach((w) => {
            drawLines.push({
              text: w,
              font,
              color: seg.kind === 'code' ? '#0F172A' : `#${theme.textHex}`,
              lineHeight: seg.kind === 'heading' ? 36 : 32,
              isCode: seg.kind === 'code',
              rtl: lineRtl,
            });
          });
        }
        drawLines.push({
          text: '',
          font: '12px sans-serif',
          color: '#000',
          lineHeight: 10,
          rtl: convRtl,
        });
      }

      // Chunk message across pages if very long
      let cursor = 0;
      let chunkIndex = 0;
      while (cursor < drawLines.length) {
        const headerSpace = chunkIndex === 0 ? 52 : 24;
        const availableH = MAX_Y - y - headerSpace - 24;
        if (availableH < 64) {
          ({ ctx } = createPage(false));
          y = 76;
          continue;
        }

        let usedH = 0;
        let endIdx = cursor;
        while (endIdx < drawLines.length && usedH + drawLines[endIdx].lineHeight <= availableH) {
          usedH += drawLines[endIdx].lineHeight;
          endIdx++;
        }
        if (endIdx === cursor) endIdx = cursor + 1;

        const slice = drawLines.slice(cursor, endIdx);
        const cardH = headerSpace + usedH + 22;
        const cardBg = isUser ? `#${theme.userBgHex}` : `#${theme.aiBgHex}`;
        const borderCol = isUser ? `#${theme.userBorderHex}` : `#${theme.aiBorderHex}`;

        // Card container
        ctx.fillStyle = cardBg;
        ctx.beginPath();
        ctx.roundRect(MARGIN_X, y, CONTENT_W, cardH, 14);
        ctx.fill();

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left / Right accent bar
        ctx.fillStyle = borderCol;
        if (convRtl) {
          ctx.fillRect(PAGE_W - MARGIN_X - 8, y + 8, 8, cardH - 16);
        } else {
          ctx.fillRect(MARGIN_X, y + 8, 8, cardH - 16);
        }

        let innerY = y + 36;
        if (chunkIndex === 0) {
          ctx.direction = convRtl ? 'rtl' : 'ltr';
          ctx.textAlign = convRtl ? 'right' : 'left';
          const textX = convRtl ? PAGE_W - MARGIN_X - 28 : MARGIN_X + 28;
          ctx.fillStyle = borderCol;
          ctx.font = 'bold 21px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
          ctx.fillText(`${roleTitle}   ·   ${meta}`, textX, innerY);
          innerY += 34;
        } else {
          innerY = y + 30;
        }

        for (const dl of slice) {
          if (dl.text.trim()) {
            if (dl.isCode) {
              ctx.fillStyle = '#E2E8F0';
              ctx.fillRect(MARGIN_X + 24, innerY - 22, CONTENT_W - 48, dl.lineHeight);
            }
            ctx.direction = dl.rtl ? 'rtl' : 'ltr';
            ctx.textAlign = dl.rtl ? 'right' : 'left';
            const lineX = dl.rtl ? PAGE_W - MARGIN_X - 28 : MARGIN_X + 28;
            ctx.fillStyle = dl.color;
            ctx.font = dl.font;
            ctx.fillText(dl.text, lineX, innerY);
          }
          innerY += dl.lineHeight;
        }

        y += cardH + 20;
        cursor = endIdx;
        chunkIndex++;
      }
    }
  }

  // Paint page footers and compile into jsPDF
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();

  pages.forEach((canvas, idx) => {
    const pCtx = canvas.getContext('2d')!;
    pCtx.direction = 'ltr';
    pCtx.textAlign = 'center';
    pCtx.fillStyle = `#${theme.mutedHex}`;
    pCtx.font = '500 18px "Public Sans", system-ui, sans-serif';
    pCtx.fillText(
      `Latshin AI  ·  ${theme.label}  ·  Page ${idx + 1} of ${pages.length}`,
      PAGE_W / 2,
      FOOTER_Y
    );

    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
  });

  return doc.output('blob');
}

/**
 * Generates a standalone styled HTML conversation document following the chosen template.
 */
export function generateStyledHtmlDocument(
  bundles: ConversationExportBundle[],
  template: ExportTemplate,
  isRtl: boolean
): string {
  const theme = getTemplateTokens(template);
  const totalMessages = bundles.reduce((acc, b) => acc + b.messages.length, 0);
  const exportedAt = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const docTitle =
    bundles.length === 1
      ? bundles[0].conversation.title || 'Latshin AI Conversation'
      : `Latshin AI Archive (${bundles.length} Chats)`;

  const bodyHtml = bundles
    .map(({ conversation, messages }, bIdx) => {
      const convTitle = escapeHtml(conversation.title || 'Untitled Chat');
      const cardsHtml = messages
        .map((msg) => {
          const isUser = msg.role === 'user';
          const role = isUser ? (isRtl ? 'أنت' : 'You') : msg.role === 'assistant' ? 'Latshin AI' : 'System';
          const meta = escapeHtml([formatMessageTime(msg.created_at), msg.model_used].filter(Boolean).join(' · '));
          const body = escapeHtml(formatMessageMarkdownBody(msg, isRtl)).replace(/\n/g, '<br/>');
          return `
            <article class="card ${isUser ? 'user' : 'ai'}">
              <div class="card-head">
                <span class="role">${escapeHtml(role)}</span>
                <span class="meta">${meta}</span>
              </div>
              <div class="card-body">${body}</div>
            </article>
          `;
        })
        .join('\n');

      return `
        <section class="conv-section">
          ${bundles.length > 1 ? `<h2 class="conv-title">${bIdx + 1}. ${convTitle}</h2>` : ''}
          ${cardsHtml}
        </section>
      `;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${isRtl ? 'ar' : 'en'}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, 'Cairo', sans-serif; background: #f1f5f9; color: #${theme.textHex}; line-height: 1.65; }
    .page { max-width: 860px; margin: 32px auto; background: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 50px rgba(15,23,42,0.12); }
    .banner { background: #${theme.bannerHex}; color: #fff; padding: 32px 36px; border-bottom: 5px solid #${theme.accentHex}; }
    .banner .kicker { font-size: 12px; letter-spacing: 0.1em; color: #93c5fd; font-weight: 700; text-transform: uppercase; }
    .banner h1 { margin: 8px 0 6px; font-size: 24px; }
    .banner .stats { font-size: 13px; color: #cbd5e1; }
    .content { padding: 28px 36px; }
    .conv-title { font-size: 18px; border-bottom: 2px solid #${theme.accentHex}; padding-bottom: 6px; margin: 28px 0 16px; }
    .card { border-radius: 12px; padding: 16px 20px; margin-bottom: 14px; border: 1px solid #e2e8f0; border-inline-start: 5px solid; }
    .card.user { background: #${theme.userBgHex}; border-inline-start-color: #${theme.userBorderHex}; }
    .card.ai { background: #${theme.aiBgHex}; border-inline-start-color: #${theme.aiBorderHex}; }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; font-size: 12px; }
    .card.user .role { color: #${theme.userBorderHex}; font-weight: 700; }
    .card.ai .role { color: #${theme.aiBorderHex}; font-weight: 700; }
    .meta { color: #${theme.mutedHex}; font-family: ui-monospace, monospace; font-size: 11px; }
    .card-body { font-size: 14px; word-break: break-word; }
    footer { text-align: center; font-size: 12px; color: #${theme.mutedHex}; padding: 18px; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="page">
    <header class="banner">
      <div class="kicker">LATSHIN AI · ${escapeHtml(theme.label)}</div>
      <h1>${escapeHtml(docTitle)}</h1>
      <div class="stats">${escapeHtml(exportedAt)} · ${bundles.length} ${bundles.length === 1 ? 'Conversation' : 'Conversations'} · ${totalMessages} Messages</div>
    </header>
    <main class="content">
      ${bodyHtml}
    </main>
    <footer>Latshin AI Conversation Export · ${escapeHtml(theme.label)}</footer>
  </div>
</body>
</html>`;
}

function generatePlainTextDocument(bundles: ConversationExportBundle[], isRtl: boolean): string {
  const md = generateConversationMarkdown(bundles, { isRtl });
  return md
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`{3}[a-zA-Z0-9]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1');
}

function generateRtfDocument(bundles: ConversationExportBundle[], template: ExportTemplate, isRtl: boolean): string {
  const theme = getTemplateTokens(template);
  const encodeRtf = (str: string) => {
    let out = '';
    for (const ch of str) {
      const code = ch.codePointAt(0) || 32;
      if (ch === '\\' || ch === '{' || ch === '}') {
        out += `\\${ch}`;
      } else if (ch === '\n') {
        out += '\\line ';
      } else if (code < 128) {
        out += ch;
      } else {
        // RTF \uN signed 16-bit representation with '?' fallback
        const signed = code > 32767 ? code - 65536 : code;
        out += `\\u${signed}?`;
      }
    }
    return out;
  };

  const title =
    bundles.length === 1
      ? bundles[0].conversation.title || 'Latshin AI Conversation'
      : `Latshin AI Archive (${bundles.length} Chats)`;

  const paragraphs: string[] = [
    `{\\pard\\sa140\\b\\fs32 ${encodeRtf(title)}\\par}`,
    `{\\pard\\sa200\\i\\fs20 ${encodeRtf(`Latshin AI · ${theme.label}`)}\\par}`,
  ];

  bundles.forEach((bundle) => {
    bundle.messages.forEach((msg) => {
      const role = msg.role === 'user' ? (isRtl ? 'You' : 'You') : 'Latshin AI';
      const meta = formatMessageTime(msg.created_at);
      const body = formatMessageMarkdownBody(msg, isRtl)
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1');
      paragraphs.push(
        `{\\pard\\sb100\\sa40\\b\\fs22 ${encodeRtf(`${role}  (${meta})`)}\\par}`
      );
      paragraphs.push(`{\\pard\\sa140\\fs21 ${encodeRtf(body)}\\par}`);
    });
  });

  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\uc1\n${paragraphs.join('\n')}\n}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportConversations(params: {
  bundles: ConversationExportBundle[];
  format: ExportFormat;
  template: ExportTemplate;
  customExtension?: string;
  isRtl?: boolean;
}): Promise<{ success: boolean; filename: string; markdown: string; error?: string }> {
  const { bundles, format, template, customExtension = 'md', isRtl = false } = params;
  if (!bundles || bundles.length === 0) {
    return { success: false, filename: '', markdown: '', error: 'No conversation selected' };
  }

  const baseName =
    bundles.length === 1
      ? sanitizeFilename(bundles[0].conversation.title || 'latshin-chat')
      : `latshin-chats-archive-${bundles.length}`;
  const markdown = generateConversationMarkdown(bundles, { isRtl });

  const resolvedExt =
    format === 'custom'
      ? customExtension.trim().replace(/^\.+/, '').toLowerCase() || 'txt'
      : format;
  const filename = `${baseName}-${template}.${resolvedExt}`;

  try {
    if (format === 'pdf') {
      const pdfBlob = await buildPdfBlob(bundles, template, isRtl);
      triggerBlobDownload(pdfBlob, filename);
      return { success: true, filename, markdown };
    }

    if (format === 'docx') {
      const docxBlob = await buildDocxBlob(bundles, template, isRtl);
      triggerBlobDownload(docxBlob, filename);
      return { success: true, filename, markdown };
    }

    if (format === 'html') {
      const html = generateStyledHtmlDocument(bundles, template, isRtl);
      triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), filename);
      return { success: true, filename, markdown };
    }

    if (format === 'rtf') {
      const rtf = generateRtfDocument(bundles, template, isRtl);
      triggerBlobDownload(new Blob([rtf], { type: 'application/rtf;charset=utf-8' }), filename);
      return { success: true, filename, markdown };
    }

    if (format === 'json') {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          source: 'Latshin AI',
          template,
          conversationCount: bundles.length,
          markdown,
          conversations: bundles,
        },
        null,
        2
      );
      triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), filename);
      return { success: true, filename, markdown };
    }

    if (format === 'txt') {
      const txt = generatePlainTextDocument(bundles, isRtl);
      triggerBlobDownload(new Blob([txt], { type: 'text/plain;charset=utf-8' }), filename);
      return { success: true, filename, markdown };
    }

    // Markdown (.md) or any custom extension
    const content =
      resolvedExt === 'html'
        ? generateStyledHtmlDocument(bundles, template, isRtl)
        : resolvedExt === 'txt'
        ? generatePlainTextDocument(bundles, isRtl)
        : markdown;

    triggerBlobDownload(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename);
    return { success: true, filename, markdown };
  } catch (err: any) {
    return {
      success: false,
      filename,
      markdown,
      error: err?.message || 'Failed to generate export file',
    };
  }
}
