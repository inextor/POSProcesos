/**
 * Header/footer branding helpers for USB tickets, ported from the legacy
 * POS TicketBranding module. Only the pure rendering functions are kept:
 * this app has no per-ticket-type config, so the TicketBrandingKind
 * machinery does not apply here.
 *
 * Each branded slot holds raw text that is printed as-is:
 * - blank (empty/null) -> nothing is printed for that slot.
 * - `{{original}}` (anywhere, whitespace/case-insensitive) -> replaced
 *   with the sale value passed in; the caller decides what the sale
 *   value is (for comandas the ticket's own header/footer is the slot
 *   itself, so callers pass '' and the token simply vanishes).
 * - any other text/XML -> printed literally. No other `{{VARIABLE}}`
 *   is resolved here.
 */
export const ORIGINAL_TOKEN = '{{original}}';

const original_pattern = /\{\{\s*original\s*\}\}/gi;

/**
 * Resolve one branded slot to the text to print ('' = print nothing).
 * `raw_value` is the slot's own value, `sale_value` is what
 * `{{original}}` expands to. The inserted sale value is never
 * re-scanned, so it cannot recurse.
 */
export function resolveBrandedValue(
	raw_value: string | null | undefined,
	sale_value: string | null | undefined
): string {
	const text = (raw_value || '').trim();
	if (!text) {
		return '';
	}
	if (text.toLowerCase() === ORIGINAL_TOKEN) {
		return sale_value || '';
	}
	return (raw_value as string).replace(original_pattern, () => sale_value || '');
}

/**
 * Escape special XML characters in a string.
 */
export function escapeTicketXml(str: string): string {
	if (!str) {
		return '';
	}
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

/**
 * Sanitize XML by adding quotes to unquoted attribute values. Only
 * touches attributes inside <...> tags, never element text content.
 */
export function sanitizeTicketXml(xml: string): string {
	return xml.replace(/<[^<>]*>/g, (tag) =>
		tag.replace(/(\w+)=([^\s"'<>]+)(?=[\s>/])/g, '$1="$2"')
	);
}

/**
 * Render resolved branding text as ESC/POS XML: raw XML with closing
 * tags passes through sanitized, plain text prints centered and
 * escaped, malformed XML (an opening tag with no closing tag) is
 * skipped with a warning instead of breaking the print.
 */
export function renderBrandedXml(raw: string): string {
	if (!raw) {
		return '';
	}
	if (raw.includes('<') && raw.includes('</')) {
		return sanitizeTicketXml(raw) + '\n';
	}
	if (raw.includes('<')) {
		console.warn('Skipping malformed ticket branding XML:', raw);
		return '';
	}
	return `<Text justification="center">${escapeTicketXml(raw)}</Text>\n`;
}
