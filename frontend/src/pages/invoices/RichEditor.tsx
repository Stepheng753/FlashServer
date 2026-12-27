import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { sanitizeHtml } from '../../lib/sanitize';

const COMMANDS: [string, ReactNode, string][] = [
  ['bold', <b>B</b>, 'Bold (Ctrl+B)'],
  ['italic', <i>I</i>, 'Italic (Ctrl+I)'],
  ['underline', <u>U</u>, 'Underline (Ctrl+U)'],
  ['insertUnorderedList', '• List', 'Bulleted list'],
  ['insertOrderedList', '1. List', 'Numbered list'],
  ['createLink', 'Link', 'Add link to selected text'],
  ['removeFormat', 'Clear', 'Clear formatting from selected text'],
];

function addLink() {
  const selection = window.getSelection();
  if (!selection) return;
  const range = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  let url = (prompt('Link address') || '').trim();
  if (!url) return;
  if (!/^(https?:|mailto:|tel:)/i.test(url)) url = url.includes('@') ? `mailto:${url}` : `https://${url}`;
  if (range) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
  if (selection.isCollapsed) {
    document.execCommand('insertText', false, url);
    (selection as Selection & { modify?: (a: string, d: string, g: string) => void }).modify?.('extend', 'backward', 'lineboundary');
  }
  document.execCommand('createLink', false, url);
}

interface Props { editorRef: RefObject<HTMLDivElement | null>; initialHtml: string; className?: string; placeholder?: string; id?: string }

/** A small formatting toolbar over a contenteditable; read the result from editorRef.current.innerHTML. */
export function RichEditor({ editorRef, initialHtml, className = '', placeholder, id }: Props) {
  const [active, setActive] = useState<string[]>([]);

  useLayoutEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeHtml(initialHtml);
  }, [editorRef, initialHtml]);

  useEffect(() => {
    const highlight = () => {
      if (document.activeElement !== editorRef.current) return;
      setActive(
        COMMANDS.map((c) => c[0]).filter((c) => c !== 'createLink' && c !== 'removeFormat' && document.queryCommandState?.(c)),
      );
    };
    document.addEventListener('selectionchange', highlight);
    return () => document.removeEventListener('selectionchange', highlight);
  }, [editorRef]);

  return (
    <>
      <div className="rich-toolbar">
        {COMMANDS.map(([command, label, title]) => (
          <button
            key={command}
            type="button"
            title={title}
            className={active.includes(command) ? 'active' : ''}
            // Keeps the text selection while clicking the button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editorRef.current?.focus();
              if (command === 'createLink') addLink();
              else document.execCommand(command, false);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div ref={editorRef} id={id} className={`form-textarea rich-editor ${className}`} contentEditable suppressContentEditableWarning data-placeholder={placeholder} />
    </>
  );
}
