import React from 'react';

interface MarkdownTextProps {
  content: string;
  className?: string;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  // Tokenize **bold**, *italic*, and [n] citations safely into React nodes (no raw HTML injection).
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*\n]+\*|\[\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[#182622]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-em-${i}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(
        <span
          key={`${keyPrefix}-c-${i}`}
          className="ml-0.5 inline-block rounded bg-[#e8e2f3] px-1 py-0 text-[11px] font-semibold text-[#4c3d75] align-baseline"
        >
          {token}
        </span>
      );
    }
    lastIndex = match.index + token.length;
    i += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownText({ content, className = '' }: MarkdownTextProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const raw = lines[idx];
    const trimmed = raw.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level <= 2
          ? "mt-3 first:mt-0 font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1c2b26]"
          : "mt-2.5 first:mt-0 font-['Plus_Jakarta_Sans'] text-[14px] font-bold text-[#244239]";
      blocks.push(
        <h4 key={`h-${idx}`} className={cls}>
          {renderInline(text, `h-${idx}`)}
        </h4>
      );
      idx += 1;
      continue;
    }

    // Unordered list (* or -)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^[-*•]\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc space-y-1 pl-5">
          {items.map((item, j) => (
            <li key={`li-${idx}-${j}`} className="leading-relaxed">
              {renderInline(item, `ul-${idx}-${j}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^\d+[.)]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^\d+[.)]\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ol key={`ol-${idx}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, j) => (
            <li key={`oli-${idx}-${j}`} className="leading-relaxed">
              {renderInline(item, `ol-${idx}-${j}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (
      idx < lines.length &&
      lines[idx].trim() !== '' &&
      !/^(#{1,4})\s+/.test(lines[idx].trim()) &&
      !/^[-*•]\s+/.test(lines[idx].trim()) &&
      !/^\d+[.)]\s+/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim());
      idx += 1;
    }
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(paraLines.join(' '), `p-${idx}`)}
      </p>
    );
  }

  return <div className={`space-y-2 ${className}`}>{blocks}</div>;
}
