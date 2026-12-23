import { Parser } from 'htmlparser2';

/** The document tags a link preview is built from, as written in the page. */
export interface HtmlMetadata {
  /** Content of the first `<meta>` seen for each lowercase `property` or `name`. */
  meta: ReadonlyMap<string, string>;
  /** Text of the first `<title>` outside an inline SVG; empty when there is none. */
  title: string;
}

/**
 * Reads the `<meta>` tags and the title out of `html` in one pass.
 *
 * The input is untrusted and may be cut mid-tag by the caller's byte limit. No
 * tree is built: memory stays proportional to the tags kept, however deeply
 * nested the page is, and the parser accepts malformed markup without throwing.
 */
export function readHtmlMetadata(html: string): HtmlMetadata {
  const meta = new Map<string, string>();
  let title = '';
  let titleSeen = false;
  let inTitle = false;
  let svgDepth = 0;

  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === 'svg') {
        svgDepth += 1;
      } else if (name === 'title' && svgDepth === 0 && !titleSeen) {
        titleSeen = true;
        inTitle = true;
      } else if (name === 'meta' && attributes.content !== undefined) {
        // A tag may carry both attributes, and pages use either one for the
        // other's keys, so each counts.
        for (const key of [attributes.property, attributes.name]) {
          const normalized = key?.trim().toLowerCase();
          if (normalized && !meta.has(normalized)) meta.set(normalized, attributes.content);
        }
      }
    },
    ontext(text) {
      if (inTitle) title += text;
    },
    onclosetag(name) {
      if (name === 'svg') svgDepth = Math.max(0, svgDepth - 1);
      else if (name === 'title') inTitle = false;
    },
  });
  parser.end(html);

  return { meta, title: title.trim() };
}
