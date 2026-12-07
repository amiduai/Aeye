export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: InlineNode[] }
  | { type: 'italic'; children: InlineNode[] }
  | { type: 'strike'; children: InlineNode[] }
  | { type: 'code'; text: string }
  | { type: 'link'; label: InlineNode[]; url: string };

export type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'codeblock'; lang: string; code: string }
  | { type: 'blockquote'; blocks: BlockNode[] }
  | { type: 'hr' }
  | {
      type: 'list';
      items: Array<{
        ordered: boolean;
        marker: string;
        depth: number;
        children: InlineNode[];
      }>;
    }
  | {
      type: 'table';
      headers: InlineNode[][];
      alignments: Array<'left' | 'center' | 'right'>;
      rows: InlineNode[][][];
    };

function findClosingBackticks(str: string, start: number, tickLen: number): number {
  let i = start;
  while (i < str.length) {
    if (str[i] === '`') {
      let run = 0;
      while (i + run < str.length && str[i + run] === '`') {
        run++;
      }
      if (run === tickLen) {
        return i;
      }
      i += run;
    } else {
      i++;
    }
  }
  return -1;
}

function findMatchingParen(str: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '\\' && i + 1 < str.length) {
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    } else if (ch === '\n') {
      return -1;
    }
  }
  return -1;
}

function findClosingMarker(str: string, start: number, marker: string): number {
  for (let i = start; i <= str.length - marker.length; i++) {
    if (str[i] === '\\' && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === '`') {
      let tickLen = 0;
      while (i + tickLen < str.length && str[i + tickLen] === '`') tickLen++;
      const closeTick = findClosingBackticks(str, i + tickLen, tickLen);
      if (closeTick !== -1) {
        i = closeTick + tickLen - 1;
        continue;
      }
    }
    if (str.startsWith(marker, i)) {
      if (i > start) {
        return i;
      }
    }
  }
  return -1;
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

export function parseInline(input: string, depth = 0): InlineNode[] {
  if (!input) return [];
  if (depth > 8) return [{ type: 'text', text: input }];

  const nodes: InlineNode[] = [];
  let textBuf = '';
  let i = 0;

  const flushText = () => {
    if (textBuf) {
      nodes.push({ type: 'text', text: textBuf });
      textBuf = '';
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Escaped punctuation
    if (ch === '\\' && i + 1 < input.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(input[i + 1])) {
      textBuf += input[i + 1];
      i += 2;
      continue;
    }

    // Inline code span: `...` or ``...``
    if (ch === '`') {
      let tickLen = 0;
      while (i + tickLen < input.length && input[i + tickLen] === '`') tickLen++;
      const closeIdx = findClosingBackticks(input, i + tickLen, tickLen);
      if (closeIdx !== -1) {
        flushText();
        const rawCode = input.slice(i + tickLen, closeIdx);
        const trimmed =
          rawCode.length >= 2 && rawCode.startsWith(' ') && rawCode.endsWith(' ') && rawCode.trim()
            ? rawCode.slice(1, -1)
            : rawCode;
        nodes.push({ type: 'code', text: trimmed });
        i = closeIdx + tickLen;
        continue;
      }
    }

    // Image ![alt](url) -> render cleanly as [图片: alt] or link
    if (ch === '!' && input[i + 1] === '[') {
      const closeBracket = input.indexOf(']', i + 2);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = findMatchingParen(input, closeBracket + 1);
        if (closeParen !== -1) {
          flushText();
          const alt = input.slice(i + 2, closeBracket).trim();
          const url = input.slice(closeBracket + 2, closeParen).trim();
          nodes.push({
            type: 'link',
            label: [{ type: 'text', text: alt ? `[图片: ${alt}]` : '[图片]' }],
            url,
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Link [label](url)
    if (ch === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = findMatchingParen(input, closeBracket + 1);
        if (closeParen !== -1) {
          flushText();
          const rawLabel = input.slice(i + 1, closeBracket);
          const url = input.slice(closeBracket + 2, closeParen).trim();
          nodes.push({
            type: 'link',
            label: parseInline(rawLabel, depth + 1),
            url,
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **...** or __...__
    if ((ch === '*' && input[i + 1] === '*') || (ch === '_' && input[i + 1] === '_')) {
      const marker = ch + ch;
      const closeIdx = findClosingMarker(input, i + 2, marker);
      if (closeIdx !== -1) {
        const inner = input.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushText();
          nodes.push({
            type: 'bold',
            children: parseInline(inner.trimEnd(), depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Strikethrough ~~...~~
    if (ch === '~' && input[i + 1] === '~') {
      const closeIdx = findClosingMarker(input, i + 2, '~~');
      if (closeIdx !== -1) {
        const inner = input.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushText();
          nodes.push({
            type: 'strike',
            children: parseInline(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Italic *...* or boundary-aware _..._
    if (ch === '*' || ch === '_') {
      const prev = i > 0 ? input[i - 1] : undefined;
      const next = input[i + 1];
      const canOpen =
        Boolean(next && !/\s/.test(next)) &&
        (ch === '*' || !isWordChar(prev));
      if (canOpen) {
        let closeIdx = -1;
        let searchFrom = i + 1;
        while (searchFrom < input.length) {
          const candidate = findClosingMarker(input, searchFrom, ch);
          if (candidate === -1) break;
          const beforeClose = input[candidate - 1];
          const afterClose = input[candidate + 1];
          const isDouble = input[candidate + 1] === ch;
          const canClose =
            !isDouble &&
            Boolean(beforeClose && !/\s/.test(beforeClose)) &&
            (ch === '*' || !isWordChar(afterClose));
          if (canClose) {
            closeIdx = candidate;
            break;
          }
          searchFrom = candidate + 1;
        }
        if (closeIdx !== -1) {
          flushText();
          const inner = input.slice(i + 1, closeIdx);
          nodes.push({
            type: 'italic',
            children: parseInline(inner, depth + 1),
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    textBuf += ch;
    i++;
  }

  flushText();
  return nodes;
}

function isHorizontalRule(line: string): boolean {
  const trimmed = line.trim();
  return /^(\*{3,}|-{3,}|_{3,})$/.test(trimmed.replace(/\s+/g, ''));
}

function parseHeading(line: string): { level: 1 | 2 | 3 | 4 | 5 | 6; text: string } | null {
  const match = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
  if (!match) return null;
  const level = match[1].length as 1 | 2 | 3 | 4 | 5 | 6;
  return { level, text: match[2] };
}

function parseListLine(
  line: string
): { ordered: boolean; marker: string; depth: number; content: string } | null {
  const unordered = line.match(/^(\s*)[-*+]\s+(.*)$/);
  if (unordered) {
    const spaces = unordered[1].replace(/\t/g, '  ').length;
    return {
      ordered: false,
      marker: spaces >= 2 ? '◦' : '•',
      depth: Math.min(Math.floor(spaces / 2), 4),
      content: unordered[2],
    };
  }
  const ordered = line.match(/^(\s*)(\d+\.)\s+(.*)$/);
  if (ordered) {
    const spaces = ordered[1].replace(/\t/g, '  ').length;
    return {
      ordered: true,
      marker: ordered[2],
      depth: Math.min(Math.floor(spaces / 2), 4),
      content: ordered[3],
    };
  }
  return null;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let buf = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      buf += '|';
      i++;
      continue;
    }
    if (trimmed[i] === '|') {
      cells.push(buf.trim());
      buf = '';
      continue;
    }
    buf += trimmed[i];
  }
  cells.push(buf.trim());
  return cells;
}

function parseTableSeparator(line: string): Array<'left' | 'center' | 'right'> | null {
  if (!line.includes('|')) return null;
  const cells = splitTableRow(line);
  if (!cells.length) return null;
  const alignments: Array<'left' | 'center' | 'right'> = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) alignments.push('center');
    else if (cell.endsWith(':')) alignments.push('right');
    else alignments.push('left');
  }
  return alignments;
}

function isFenceStart(line: string): { fence: string; lang: string } | null {
  const match = line.match(/^\s{0,3}(`{3,}|~{3,})\s*([^\s`~]*).*$/);
  if (!match) return null;
  return { fence: match[1], lang: match[2] || '' };
}

function isBlockStart(lines: string[], idx: number): boolean {
  const line = lines[idx];
  if (!line.trim()) return true;
  if (isFenceStart(line)) return true;
  if (parseHeading(line)) return true;
  if (isHorizontalRule(line)) return true;
  if (/^\s{0,3}>\s?/.test(line)) return true;
  if (parseListLine(line)) return true;
  if (
    idx + 1 < lines.length &&
    line.includes('|') &&
    parseTableSeparator(lines[idx + 1]) !== null
  ) {
    return true;
  }
  return false;
}

export function parseMarkdownBlocks(markdown: string): BlockNode[] {
  const normalized = markdown.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block (``` or ~~~), also handles unclosed streaming block
    const fence = isFenceStart(line);
    if (fence) {
      const fenceChar = fence.fence[0];
      const minLen = fence.fence.length;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        const closeMatch = lines[i].match(new RegExp(`^\\s{0,3}${fenceChar}{${minLen},}\\s*$`));
        if (closeMatch) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({
        type: 'codeblock',
        lang: fence.lang,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // Heading
    const heading = parseHeading(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading.level,
        children: parseInline(heading.text),
      });
      i++;
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Blockquote
    if (/^\s{0,3}>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
        i++;
      }
      blocks.push({
        type: 'blockquote',
        blocks: parseMarkdownBlocks(quoteLines.join('\n')),
      });
      continue;
    }

    // Table
    if (i + 1 < lines.length && line.includes('|')) {
      const alignments = parseTableSeparator(lines[i + 1]);
      if (alignments) {
        const headerCells = splitTableRow(line);
        const colCount = Math.max(alignments.length, headerCells.length);
        const headers = Array.from({ length: colCount }, (_, c) =>
          parseInline(headerCells[c] || '')
        );
        const normAlign = Array.from({ length: colCount }, (_, c) => alignments[c] || 'left');
        i += 2;
        const rows: InlineNode[][][] = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          if (isFenceStart(lines[i])) break;
          const rowCells = splitTableRow(lines[i]);
          rows.push(
            Array.from({ length: colCount }, (_, c) => parseInline(rowCells[c] || ''))
          );
          i++;
        }
        blocks.push({
          type: 'table',
          headers,
          alignments: normAlign,
          rows,
        });
        continue;
      }
    }

    // List
    const firstList = parseListLine(line);
    if (firstList) {
      const items: Array<{
        ordered: boolean;
        marker: string;
        depth: number;
        children: InlineNode[];
      }> = [];
      while (i < lines.length) {
        const li = parseListLine(lines[i]);
        if (li) {
          let content = li.content;
          i++;
          // Continuation lines indented under the list item
          while (
            i < lines.length &&
            lines[i].trim() &&
            !isBlockStart(lines, i) &&
            /^\s{2,}/.test(lines[i])
          ) {
            content += `\n${lines[i].trim()}`;
            i++;
          }
          items.push({
            ordered: li.ordered,
            marker: li.marker,
            depth: li.depth,
            children: parseInline(content),
          });
          continue;
        }
        // Allow single blank line between list items if next line continues list
        if (!lines[i].trim() && i + 1 < lines.length && parseListLine(lines[i + 1])) {
          i++;
          continue;
        }
        break;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [line];
    i++;
    while (i < lines.length && !isBlockStart(lines, i)) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInline(paraLines.join('\n')),
    });
  }

  return blocks;
}
