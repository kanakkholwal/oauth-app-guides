import snapshot from "~/data/composio-managed.json";

const HOST_PREFIXES = /^(www|developers?|dev|docs|api|app)\./;

export type AppInput = { slug: string; name: string; url: string | null };

/** Turns "Slack", "slack.com" or "https://api.slack.com/apps" into a stable slug. */
export function parseAppInput(raw: string): AppInput | null {
	const input = raw.trim().slice(0, 200);
	if (!input) return null;

	const url = toUrl(input);
	if (url) {
		const host = url.hostname.toLowerCase().replace(HOST_PREFIXES, "");
		const label = host.split(".")[0];
		return label ? { slug: slugify(label), name: label, url: url.origin } : null;
	}
	const slug = slugify(input);
	return slug ? { slug, name: input, url: null } : null;
}

function toUrl(input: string): URL | null {
	if (/\s/.test(input) || !input.includes(".")) return null;
	try {
		return new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
	} catch {
		return null;
	}
}

export function slugify(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60);
}

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Prefix match catches families (google -> GMAIL is missed, GOOGLEDRIVE is not); short slugs
// stay exact so "x" does not match every toolkit starting with X.
export function composioToolkits(slug: string): string[] {
	const key = compact(slug);
	if (!key) return [];
	return snapshot.managed.filter((t) => {
		const c = compact(t);
		return c === key || (key.length >= 4 && c.startsWith(key));
	});
}

export function composioStatus(slug: string) {
	const toolkits = composioToolkits(slug);
	return {
		managed: toolkits.length > 0,
		toolkits,
		source: snapshot.source,
		capturedAt: snapshot.capturedAt,
	};
}
