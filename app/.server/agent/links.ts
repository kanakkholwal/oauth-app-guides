const KEYWORDS =
	/(verif|review|publish|distribut|marketplace|app-?store|directory|listing|scope|consent|partner|requirement|production|oauth|security-assessment)/i;
const SKIP = /\.(png|jpe?g|gif|svg|webp|pdf|zip|css|js)$|\/(login|signin|signup|pricing|blog|careers)\b/i;
const MAX_HTML = 600_000;

/** Last two host labels, so developers.google.com and support.google.com count as one site. */
export function siteOf(host: string): string {
	return host.toLowerCase().split(".").slice(-2).join(".");
}

/** Same-site links whose path looks like review, verification, scope or listing docs. */
export function pickLinks(html: string, base: string, limit = 5): string[] {
	const baseUrl = new URL(base);
	const found = new Set<string>();
	for (const m of html.slice(0, MAX_HTML).matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
		let u: URL;
		try {
			u = new URL(m[1], baseUrl);
		} catch {
			continue;
		}
		if (u.protocol !== "https:" || siteOf(u.hostname) !== siteOf(baseUrl.hostname)) continue;
		if (SKIP.test(u.pathname) || !KEYWORDS.test(u.pathname)) continue;
		u.search = "";
		const href = u.toString();
		if (href !== baseUrl.toString()) found.add(href);
		if (found.size >= limit) break;
	}
	return [...found];
}

export function pageTitle(html: string): string | null {
	const t = html
		.slice(0, MAX_HTML)
		.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]
		?.trim();
	return t
		? t
				.replace(/&amp;/g, "&")
				.replace(/&#39;|&apos;/g, "'")
				.replace(/&quot;/g, '"')
		: null;
}
