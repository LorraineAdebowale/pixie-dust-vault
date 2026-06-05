import DOMPurify from 'dompurify';

/** Sanitize untrusted HTML before rendering with dangerouslySetInnerHTML. */
export const sanitizeHtml = (html: string): string =>
  DOMPurify.sanitize(html ?? '', {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick'],
  });
