import React, { useState } from 'react';
import { Copy, Check, Maximize2 } from 'lucide-react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

interface MarkdownMessageProps {
  content: string;
  className?: string;
  isUser?: boolean;
  highlightQuery?: string;
  onImageClick?: (src: string, alt?: string) => void;
}

export function extractMarkdownImages(text: string): Array<{ src: string; alt: string }> {
  if (!text) return [];
  const results: Array<{ src: string; alt: string }> = [];
  const lines = text.split('\n');
  let inCode = false;
  const imgRegex = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    let match: RegExpExecArray | null;
    while ((match = imgRegex.exec(line)) !== null) {
      results.push({ alt: match[1] || '', src: match[2] });
    }
  }
  return results;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  className = '',
  isUser = false,
  highlightQuery = '',
  onImageClick,
}) => {
  // If it's a user message, render with sleek user-message typography and clickable images if present
  if (isUser) {
    const imgs = extractMarkdownImages(content);
    if (imgs.length === 0) {
      return (
        <div className={`whitespace-pre-wrap font-user-msg text-[13px] leading-relaxed tracking-normal font-medium ${className}`}>
          {renderWithHighlight(content, highlightQuery)}
        </div>
      );
    }
  }

  // Parse blocks including headings, lists, tables, code blocks, quotes, images
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className={`space-y-2.5 text-[13px] leading-[1.75] font-ai-msg tracking-normal ${className}`}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'image':
            return (
              <div
                key={index}
                onClick={() => onImageClick?.(block.content, block.alt)}
                className={`my-2 rounded-2xl overflow-hidden border border-white/15 bg-slate-950/70 backdrop-blur-xl shadow-lg group relative ${
                  onImageClick ? 'cursor-zoom-in hover:border-cyan-400/45 transition-all' : ''
                }`}
              >
                <img
                  src={block.content}
                  alt={block.alt || 'Chat media'}
                  referrerPolicy="no-referrer"
                  className="w-auto max-w-full max-h-[300px] object-contain mx-auto block transition-transform duration-300 group-hover:scale-[1.015]"
                />
                {onImageClick && (
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2.5 right-2.5 px-2 py-1 rounded-xl bg-slate-950/75 backdrop-blur-xl border border-white/15 text-[9.5px] font-medium text-white flex items-center gap-1 shadow-lg">
                    <Maximize2 className="w-3 h-3 text-cyan-300" />
                    <span>View</span>
                  </div>
                )}
                {block.alt && (
                  <div className="px-3 py-1.5 border-t border-white/10 bg-black/30 text-[10.5px] text-slate-300 truncate">
                    {block.alt}
                  </div>
                )}
              </div>
            );
          case 'code':
            return <CodeBlock key={index} code={block.content} language={block.language} />;
          case 'table':
            return (
              <div key={index} className="my-2.5 rounded-xl border border-white/15 bg-black/35 overflow-x-auto">
                <table className="w-full text-[11.5px] border-collapse text-start tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 bg-white/[0.04]">
                      {(block.headers || []).map((header, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-3 py-2 font-semibold text-cyan-200 whitespace-nowrap text-start"
                        >
                          {renderInlineMarkdown(header, highlightQuery, onImageClick)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {(block.rows || []).map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-white/[0.03] transition-colors">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-slate-200 leading-relaxed">
                            {renderInlineMarkdown(cell, highlightQuery, onImageClick)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'math':
            return <MathFormula key={index} latex={block.content} displayMode={true} />;
          case 'heading':
            if (block.level === 1) {
              return (
                <h1 key={index} dir="auto" className="text-[18px] font-semibold text-white pt-3 pb-1 font-ai-msg">
                  {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={index} dir="auto" className="text-[16.5px] font-semibold text-white pt-3 font-ai-msg">
                  {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3 key={index} dir="auto" className="text-[15.5px] font-semibold text-slate-100 pt-2 font-ai-msg">
                  {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
                </h3>
              );
            }
            return (
              <h4 key={index} dir="auto" className="text-[15px] font-semibold text-slate-200 pt-2 font-ai-msg">
                {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
              </h4>
            );
          case 'list':
            if (block.ordered) {
              return (
                <ol key={index} className="list-decimal list-outside pr-4 rtl:pr-4 pl-4 rtl:pl-0 space-y-1.5 my-1.5">
                  {block.items.map((item, i) => (
                    <li key={i} dir="auto" className="text-slate-200 pl-1 leading-[1.8]">
                      {renderInlineMarkdown(item, highlightQuery, onImageClick)}
                    </li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={index} className="space-y-1.5 my-1.5">
                {block.items.map((item, i) => (
                  <li key={i} dir="auto" className="flex items-start gap-2.5 text-slate-200 leading-[1.8]">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500 mt-[0.7em] shrink-0" />
                    <span className="flex-1">{renderInlineMarkdown(item, highlightQuery, onImageClick)}</span>
                  </li>
                ))}
              </ul>
            );
          case 'quote':
            return (
              <blockquote
                key={index}
                dir="auto" className="border-s-2 border-white/20 ps-3.5 py-1 my-2 text-slate-300 leading-relaxed"
              >
                {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
              </blockquote>
            );
          case 'hr':
            return <hr key={index} className="border-white/10 my-2.5" />;
          case 'paragraph':
          default:
            return (
              <p key={index} dir="auto" className="text-slate-100 leading-[1.85] font-normal">
                {renderInlineMarkdown(block.content, highlightQuery, onImageClick)}
              </p>
            );
        }
      })}
    </div>
  );
};

interface Block {
  type: 'paragraph' | 'heading' | 'code' | 'list' | 'quote' | 'hr' | 'table' | 'image' | 'math';
  content: string;
  alt?: string;
  level?: number;
  language?: string;
  ordered?: boolean;
  items: string[];
  headers?: string[];
  rows?: string[][];
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseMarkdownBlocks(text: string): Block[] {
  const lines = text.split('\n');
  const blocks: Block[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let codeLang = '';
  let currentList: { ordered: boolean; items: string[] } | null = null;
  let paragraphBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      const content = paragraphBuffer.join('\n').trim();
      if (content) {
        blocks.push({ type: 'paragraph', content, items: [] });
      }
      paragraphBuffer = [];
    }
  };

  const flushList = () => {
    if (currentList && currentList.items.length > 0) {
      blocks.push({
        type: 'list',
        content: '',
        ordered: currentList.ordered,
        items: currentList.items,
      });
      currentList = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check code fence
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        blocks.push({
          type: 'code',
          content: codeBuffer.join('\n'),
          language: codeLang || 'plaintext',
          items: [],
        });
        codeBuffer = [];
        codeLang = '';
        inCodeBlock = false;
      } else {
        flushParagraph();
        flushList();
        inCodeBlock = true;
        codeLang = line.trim().replace(/^```/, '').trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    const trimmedLine = line.trim();

    // Display Math Blocks: \[ ... \] or $$ ... $$ (single-line or multi-line)
    if (trimmedLine.startsWith('\\[') || trimmedLine.startsWith('$$')) {
      const isBracket = trimmedLine.startsWith('\\[');
      const closeDelim = isBracket ? '\\]' : '$$';
      const openLen = 2;

      // Single-line display math e.g. \[ B = ... \] or $$ ... $$
      if (trimmedLine.length > openLen && trimmedLine.endsWith(closeDelim)) {
        flushParagraph();
        flushList();
        const expr = trimmedLine.slice(openLen, -closeDelim.length).trim();
        if (expr) {
          blocks.push({ type: 'math', content: expr, items: [] });
        }
        continue;
      }

      // Multi-line display math
      const mathLines: string[] = [];
      const firstRest = trimmedLine.slice(openLen).trim();
      if (firstRest) mathLines.push(firstRest);
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        const nextTrim = lines[j].trim();
        if (nextTrim.endsWith(closeDelim)) {
          const beforeClose = nextTrim.slice(0, -closeDelim.length).trim();
          if (beforeClose) mathLines.push(beforeClose);
          closed = true;
          break;
        }
        mathLines.push(lines[j]);
        j++;
      }
      if (closed) {
        flushParagraph();
        flushList();
        const expr = mathLines.join('\n').trim();
        if (expr) {
          blocks.push({ type: 'math', content: expr, items: [] });
        }
        i = j;
        continue;
      }
    }

    // Markdown Table Detection (header row followed by | --- | --- | separator)
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flushParagraph();
      flushList();
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 1) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      i--; // Step back one so outer loop increments cleanly
      blocks.push({
        type: 'table',
        content: '',
        items: [],
        headers,
        rows,
      });
      continue;
    }

    // Standalone Markdown Image (![alt](url))
    const imageMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
    if (imageMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'image',
        content: imageMatch[2],
        alt: imageMatch[1] || '',
        items: [],
      });
      continue;
    }

    // Horizontal Rule
    if (/^(---|___|\*\*\*)\s*$/.test(line.trim())) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'hr', content: '', items: [] });
      continue;
    }

    // Headings (# through ######)
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      blocks.push({
        type: 'heading',
        level,
        content: headingMatch[2].trim(),
        items: [],
      });
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      flushParagraph();
      flushList();
      const quoteText = line.replace(/^\s*>\s*/, '');
      blocks.push({
        type: 'quote',
        content: quoteText,
        items: [],
      });
      continue;
    }

    // Unordered List (- or *)
    const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (!currentList || currentList.ordered) {
        flushList();
        currentList = { ordered: false, items: [] };
      }
      currentList.items.push(ulMatch[1]);
      continue;
    }

    // Ordered List (1. 2. etc)
    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (!currentList || !currentList.ordered) {
        flushList();
        currentList = { ordered: true, items: [] };
      }
      currentList.items.push(olMatch[1]);
      continue;
    }

    // Empty line separates paragraphs and ends lists
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    // Normal text line
    flushList();
    paragraphBuffer.push(line);
  }

  if (inCodeBlock && codeBuffer.length > 0) {
    blocks.push({
      type: 'code',
      content: codeBuffer.join('\n'),
      language: codeLang || 'plaintext',
      items: [],
    });
  }
  flushParagraph();
  flushList();

  return blocks;
}

function renderWithHighlight(text: string, query: string): React.ReactNode {
  const cleanQuery = query.trim();
  if (!cleanQuery || cleanQuery.length < 2) return text;

  const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const segments = text.split(regex);
  if (segments.length <= 1) return text;

  return segments.map((seg, i) =>
    regex.test(seg) ? (
      <mark key={i} className="bg-amber-400/35 text-amber-100 px-0.5 rounded">
        {seg}
      </mark>
    ) : (
      <React.Fragment key={i}>{seg}</React.Fragment>
    )
  );
}

const MathFormula: React.FC<{ latex: string; displayMode: boolean }> = ({
  latex,
  displayMode,
}) => {
  const trimmed = latex.trim();

  // Detect boxed Arabic conclusion statements like \boxed{\text{النقطة أبعد...}} so they render with crisp RTL Arabic typography
  const boxedArabicMatch = trimmed.match(/^\\boxed\{\s*(?:\\text\{([\s\S]+)\}|([\s\S]+))\s*\}$/);
  if (displayMode && boxedArabicMatch) {
    const innerText = (boxedArabicMatch[1] || boxedArabicMatch[2] || '').trim();
    if (/[\u0600-\u06FF]/.test(innerText) && !/\\(frac|sqrt|sum|int|alpha|beta|mu|pi)/.test(innerText)) {
      return (
        <div
          dir="rtl"
          className="my-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/40 text-emerald-100 text-[12.5px] font-semibold text-center leading-relaxed shadow-sm"
        >
          {innerText}
        </div>
      );
    }
  }

  let html = '';
  try {
    html = katex.renderToString(trimmed, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    html = '';
  }

  if (!html) {
    return displayMode ? (
      <div
        dir="ltr"
        className="my-2 px-3 py-2 rounded-xl bg-black/35 border border-white/10 font-mono text-xs text-cyan-200 text-center overflow-x-auto"
      >
        {trimmed}
      </div>
    ) : (
      <code dir="ltr" className="font-mono text-cyan-200 px-1">
        {trimmed}
      </code>
    );
  }

  if (displayMode) {
    const isBoxed = trimmed.startsWith('\\boxed{');
    return (
      <div
        dir="ltr"
        className={`my-2 px-3 py-2 rounded-xl overflow-x-auto text-center ${
          isBoxed
            ? 'bg-emerald-500/10 border border-emerald-400/35 shadow-xs'
            : 'bg-black/30 border border-white/10'
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      dir="ltr"
      className="inline-block align-middle mx-0.5 px-1 py-0.2 rounded bg-white/[0.04]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

/**
 * Parses inline formatting including inline math \(...\) / $...$, **bold**, *italic*, `code`, ![img](url), and [links](url)
 */
function renderInlineMarkdown(
  text: string,
  highlightQuery = '',
  onImageClick?: (src: string, alt?: string) => void
): React.ReactNode[] {
  const tokenRegex =
    /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$(?!\s)(?:[^$\n]|\\\$)+?(?<!\s)\$|\*\*.*?\*\*|__.*?__|`.*?`|\*[^*\n]+?\*|!\[.*?\]\(.*?\)|\[.*?\]\(.*?\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, index) => {
    if (!part) return null;

    if (part.startsWith('\\(') && part.endsWith('\\)') && part.length >= 4) {
      return <MathFormula key={index} latex={part.slice(2, -2)} displayMode={false} />;
    }

    if (part.startsWith('\\[') && part.endsWith('\\]') && part.length >= 4) {
      return <MathFormula key={index} latex={part.slice(2, -2)} displayMode={true} />;
    }

    if (part.startsWith('$$') && part.endsWith('$$') && part.length >= 4) {
      return <MathFormula key={index} latex={part.slice(2, -2)} displayMode={true} />;
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length >= 3) {
      return <MathFormula key={index} latex={part.slice(1, -1)} displayMode={false} />;
    }

    if ((part.startsWith('**') && part.endsWith('**') && part.length >= 4) ||
        (part.startsWith('__') && part.endsWith('__') && part.length >= 4)) {
      const inner = part.slice(2, -2);
      return (
        <strong key={index} className="font-bold text-white tracking-wide">
          {renderWithHighlight(inner, highlightQuery)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const inner = part.slice(1, -1);
      return (
        <code
          key={index}
          className="font-mono bg-black/50 text-cyan-300 px-1.5 py-0.5 rounded text-[11px] border border-white/10 mx-0.5"
        >
          {inner}
        </code>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
      const inner = part.slice(1, -1);
      return (
        <em key={index} className="italic text-slate-200">
          {renderWithHighlight(inner, highlightQuery)}
        </em>
      );
    }

    const inlineImgMatch = part.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (inlineImgMatch) {
      const [, alt, src] = inlineImgMatch;
      return (
        <span
          key={index}
          onClick={() => onImageClick?.(src, alt)}
          className={`block my-2 rounded-xl overflow-hidden border border-white/15 bg-black/40 group relative ${
            onImageClick ? 'cursor-zoom-in hover:border-cyan-400/45 transition-all' : ''
          }`}
        >
          <img
            src={src}
            alt={alt || 'Chat media'}
            referrerPolicy="no-referrer"
            className="w-auto max-w-full max-h-[260px] object-contain mx-auto block"
          />
          {onImageClick && (
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/80 backdrop-blur-xl border border-white/15 text-[9px] text-white flex items-center gap-1">
              <Maximize2 className="w-2.5 h-2.5 text-cyan-300" />
              <span>View</span>
            </span>
          )}
        </span>
      );
    }

    const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
    if (linkMatch) {
      const [, label, url] = linkMatch;
      return (
        <a
          key={index}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:text-blue-300 underline font-medium"
        >
          {label}
        </a>
      );
    }

    return <span key={index}>{renderWithHighlight(part, highlightQuery)}</span>;
  });
}

/**
 * Clean Frosted Code Block with Copy Button
 */
const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div dir="ltr" className="my-3 rounded-xl overflow-hidden border border-white/10 bg-black/40 text-left">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 text-xs text-slate-400 font-mono">
        <span className="text-slate-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] font-mono text-slate-200 leading-relaxed whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
};
