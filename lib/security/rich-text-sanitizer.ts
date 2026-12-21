import DOMPurify from "isomorphic-dompurify"

/**
 * Whitelist of safe HTML tags and attributes for rendering rich text descriptions.
 * Prevents Stored XSS while allowing valid formatting from the rich text editor (TipTap/Quill/custom).
 */
const ALLOWED_TAGS = [
  "p", "br", "b", "strong", "i", "em", "u", "s", "strike",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "ul", "ol", "li",
  "table", "thead", "tbody", "tr", "th", "td",
  "span", "div", "img", "a", "font", "blockquote", "code", "pre", "hr"
]

const ALLOWED_ATTR = [
  "style", "class", "className", "src", "alt", "width", "height",
  "href", "target", "rel", "color", "align", "title"
]

/**
 * Sanitizes an untrusted HTML string for safe use in `dangerouslySetInnerHTML`.
 * Strips `<script>`, `<iframe>`, `javascript:` URLs, event handlers (`onload`, `onerror`), etc.
 */
export function sanitizeRichText(dirtyHtml?: string | null): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") return ""

  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ["target"],
  })

  // Remove dangerous CSS properties (UI redressing / external URL fetches) and residual outline styles,
  // and enforce rel="noopener noreferrer" on target="_blank" links.
  return clean
    .replace(/outline(?:-offset)?\s*:\s*[^;"]+;?/gi, "")
    .replace(/(?:position|z-index|background(?:-image)?|content|behavior)\s*:\s*[^;"]+;?/gi, "")
    .replace(/url\s*\([^)]*\)/gi, "")
    .replace(/<a\b([^>]*\btarget=["']_blank["'][^>]*)>/gi, (match, attrs) => {
      if (/\brel=/i.test(attrs)) return match
      return `<a${attrs} rel="noopener noreferrer">`
    })
}
