import { Fragment } from 'react';

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/g;

function renderInline(text) {
  const parts = text.split(INLINE_PATTERN);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={index} className="chat-widget__inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

/** Render a safe subset of Markdown (bold, inline code, lists, paragraphs) without HTML injection. */
export function renderFormattedMessage(content) {
  if (!content) return null;
  const blocks = String(content).split(/\n{2,}/);
  return blocks.map((block, blockIndex) => {
    const lines = block.split('\n').filter((line) => line.trim() !== '');
    if (lines.length === 0) return null;

    const isUnorderedList = lines.every((line) => /^\s*[-*]\s+/.test(line));
    if (isUnorderedList) {
      return (
        <ul key={blockIndex} className="chat-widget__md-list">
          {lines.map((line, lineIndex) => (
            <li key={lineIndex}>{renderInline(line.replace(/^\s*[-*]\s+/, ''))}</li>
          ))}
        </ul>
      );
    }

    const isOrderedList = lines.every((line) => /^\s*\d+\.\s+/.test(line));
    if (isOrderedList) {
      return (
        <ol key={blockIndex} className="chat-widget__md-list">
          {lines.map((line, lineIndex) => (
            <li key={lineIndex}>{renderInline(line.replace(/^\s*\d+\.\s+/, ''))}</li>
          ))}
        </ol>
      );
    }

    return (
      <p key={blockIndex} className="chat-widget__md-paragraph">
        {lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {lineIndex > 0 && <br />}
            {renderInline(line)}
          </Fragment>
        ))}
      </p>
    );
  });
}
