/**
 * Structured data for search engines (recommendation 13). A data block, not a
 * script: browsers never execute it, so the nonce-based CSP does not apply.
 * `<` is escaped so content can never close the tag early.
 */
export const JsonLd = ({ data }: { data: Record<string, unknown> }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\u003c') }}
  />
);
