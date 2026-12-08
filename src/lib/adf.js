/**
 * Pure helpers to build Atlassian Document Format (ADF) payloads for Jira
 * issue descriptions and comments. No Forge imports — unit-testable.
 */

export function paragraph(text) {
  return { type: 'paragraph', content: text ? [{ type: 'text', text: String(text) }] : [] };
}

/** Paragraph mixing plain text and links: segments = [{text} | {text, url}] */
export function richParagraph(segments) {
  return {
    type: 'paragraph',
    content: (segments || []).map((seg) =>
      seg.url
        ? { type: 'text', text: String(seg.text), marks: [{ type: 'link', attrs: { href: seg.url } }] }
        : { type: 'text', text: String(seg.text) },
    ),
  };
}

export function bulletList(items) {
  return {
    type: 'bulletList',
    content: (items || []).map((item) => ({
      type: 'listItem',
      content: [typeof item === 'string' ? paragraph(item) : item],
    })),
  };
}

export function doc(...blocks) {
  return { type: 'doc', version: 1, content: blocks };
}
