import DOMPurify from 'dompurify';

/** Mirrors the server allowlist in services/invoices/richtext.py; applied before HTML reaches the DOM. */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['a', 'b', 'blockquote', 'br', 'div', 'em', 'font', 'h1', 'h2', 'h3', 'hr', 'i', 'li', 'ol', 'p', 's', 'span', 'strike', 'strong', 'u', 'ul'],
    ALLOWED_ATTR: ['href', 'style', 'face', 'size'],
    ALLOW_DATA_ATTR: false,
  });
}
