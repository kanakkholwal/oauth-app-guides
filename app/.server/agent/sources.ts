import type { Source } from "~/lib/guide";
import type { Cited } from "./gemini";
import { pageTitle, pickLinks } from "./links";

const TIMEOUT_MS = 8000;
const MAX_SOURCES = 25;
const MAX_EXPANDED = 10;

type Checked = { from: string; url: string; title: string; ok: boolean; links: string[] };

/**
 * Fetches each URL, dedupes and numbers the survivors, and reads page titles.
 * `resolved` maps original to final URL so research notes can be rewritten to match.
 */
export async function checkSources(
	cited: Cited[],
	fetchFn: typeof fetch = fetch,
): Promise<{ sources: Source[]; resolved: Record<string, string>; links: string[] }> {
	const unique = [...new Map(cited.map((c) => [c.url, c])).values()].slice(0, MAX_SOURCES * 2);
	const checked = await Promise.all(unique.map((c) => check(c, fetchFn)));
	const sources: Source[] = [];
	const resolved: Record<string, string> = {};
	const links = new Set<string>();
	for (const c of checked) {
		resolved[c.from] = c.url;
		for (const l of c.links) links.add(l);
		if (sources.some((s) => s.url === c.url) || sources.length === MAX_SOURCES) continue;
		sources.push({ id: sources.length + 1, url: c.url, title: c.title, ok: c.ok });
	}
	return { sources, resolved, links: [...links] };
}

// Decision (architecture): the model's URL guesses miss review and verification pages, which are
// usually linked from the pages it does find. One link hop recovers them without extra LLM calls.
export async function discoverPages(candidates: string[], fetchFn: typeof fetch = fetch): Promise<string[]> {
	const first = await checkSources(
		candidates.map((url) => ({ url, title: "" })),
		fetchFn,
	);
	const ok = first.sources.filter((s) => s.ok).map((s) => s.url);
	const extra = first.links.filter((l) => !ok.includes(l)).slice(0, MAX_EXPANDED * 2);
	const second = await checkSources(
		extra.map((url) => ({ url, title: "" })),
		fetchFn,
	);
	const more = second.sources.filter((s) => s.ok && !ok.includes(s.url)).map((s) => s.url);
	return [...ok, ...more.slice(0, MAX_EXPANDED)];
}

export function rewriteUrls(notes: string, resolved: Record<string, string>): string {
	let out = notes;
	for (const [from, to] of Object.entries(resolved)) if (from !== to) out = out.replaceAll(from, to);
	return out;
}

async function check(c: Cited, fetchFn: typeof fetch): Promise<Checked> {
	try {
		// GET, not HEAD: several doc sites answer HEAD with 403/405. The body gives title and links.
		const res = await fetchFn(c.url, {
			redirect: "follow",
			signal: AbortSignal.timeout(TIMEOUT_MS),
			headers: { "user-agent": "oauth-app-guides/1.0 (source check)", accept: "text/html" },
		});
		const url = stripTracking(res.url || c.url);
		const html = res.ok && (res.headers.get("content-type") ?? "").includes("html") ? await res.text() : "";
		if (!html) await res.body?.cancel();
		const title = c.title || pageTitle(html) || new URL(url).hostname;
		return { from: c.url, url, title, ok: res.ok, links: html ? pickLinks(html, url) : [] };
	} catch {
		return { from: c.url, url: c.url, title: c.title || c.url, ok: false, links: [] };
	}
}

function stripTracking(raw: string): string {
	const u = new URL(raw);
	for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
	return u.toString();
}
