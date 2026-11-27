import { escapeTicketXml, renderBrandedXml, resolveBrandedValue, sanitizeTicketXml } from './TicketBranding';

describe('resolveBrandedValue', () => {
	it('returns empty for blank slots so today\'s output is kept', () => {
		expect(resolveBrandedValue(null, 'SALE')).toBe('');
		expect(resolveBrandedValue(undefined, 'SALE')).toBe('');
		expect(resolveBrandedValue('', 'SALE')).toBe('');
		expect(resolveBrandedValue('   ', 'SALE')).toBe('');
	});

	it('expands a lone {{original}} to the sale value', () => {
		expect(resolveBrandedValue('{{original}}', 'SALE')).toBe('SALE');
	});

	it('expands a lone {{original}} to empty when no sale value exists', () => {
		expect(resolveBrandedValue('{{original}}', '')).toBe('');
		expect(resolveBrandedValue('{{original}}', null)).toBe('');
	});

	it('replaces {{original}} combined with other text, ignoring case and whitespace', () => {
		expect(resolveBrandedValue('Hola {{ Original }}!', 'SALE')).toBe('Hola SALE!');
		expect(resolveBrandedValue('{{ORIGINAL}} - {{original}}', 'SALE')).toBe('SALE - SALE');
	});

	it('returns custom text untouched when there is no token', () => {
		expect(resolveBrandedValue('Gracias por su visita', 'SALE')).toBe('Gracias por su visita');
	});

	it('does not re-scan the inserted sale value for the token', () => {
		expect(resolveBrandedValue('{{original}}', '{{original}}')).toBe('{{original}}');
	});
});

describe('escapeTicketXml', () => {
	it('escapes the five xml-sensitive characters', () => {
		expect(escapeTicketXml('A&B <x> "q" \'a\'')).toBe('A&amp;B &lt;x&gt; &quot;q&quot; &apos;a&apos;');
	});

	it('returns empty for empty input', () => {
		expect(escapeTicketXml('')).toBe('');
	});
});

describe('sanitizeTicketXml', () => {
	it('quotes unquoted attribute values inside tags only', () => {
		expect(sanitizeTicketXml('<Text justification=center>A = b</Text>')).toBe('<Text justification="center">A = b</Text>');
	});

	it('leaves quoted attributes and text content alone', () => {
		expect(sanitizeTicketXml('<Text justification="center">x=1</Text>')).toBe('<Text justification="center">x=1</Text>');
	});
});

describe('renderBrandedXml', () => {
	it('prints plain text centered and escaped', () => {
		expect(renderBrandedXml('A&B')).toBe('<Text justification="center">A&amp;B</Text>\n');
	});

	it('passes raw xml with closing tags through sanitized', () => {
		expect(renderBrandedXml('<Text justification=center>Hola</Text>')).toBe('<Text justification="center">Hola</Text>\n');
	});

	it('skips malformed xml with a warning instead of breaking the print', () => {
		spyOn(console, 'warn');
		expect(renderBrandedXml('<Text>Hola')).toBe('');
		expect(console.warn).toHaveBeenCalled();
	});

	it('renders nothing for empty input', () => {
		expect(renderBrandedXml('')).toBe('');
	});
});
