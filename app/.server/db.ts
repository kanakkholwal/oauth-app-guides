import { uncertainShare } from "~/lib/citations";
import { Guide, type GuideStatus } from "~/lib/guide";

export type GuideRow = {
	slug: string;
	name: string;
	input: string;
	url: string | null;
	status: GuideStatus;
	origin: "library" | "live";
	difficulty: string | null;
	uncertain_share: number | null;
	error: string | null;
	verified_at: string | null;
	created_at: string;
	updated_at: string;
};

export type GuideEvent = { id: number; step: string; detail: string | null; at: string };

const ROW_COLUMNS =
	"slug, name, input, url, status, origin, difficulty, uncertain_share, error, verified_at, created_at, updated_at";

export async function listGuides(db: D1Database): Promise<GuideRow[]> {
	const { results } = await db
		.prepare(`SELECT ${ROW_COLUMNS} FROM guides ORDER BY origin = 'library' DESC, updated_at DESC LIMIT 200`)
		.all<GuideRow>();
	return results;
}

export async function getGuide(db: D1Database, slug: string) {
	const row = await db
		.prepare(`SELECT ${ROW_COLUMNS}, guide_json FROM guides WHERE slug = ?`)
		.bind(slug)
		.first<GuideRow & { guide_json: string | null }>();
	if (!row) return null;
	const { guide_json, ...rest } = row;
	// Parsed on read so a schema change surfaces as a visible error, not a broken page.
	const guide = guide_json ? Guide.safeParse(JSON.parse(guide_json)) : null;
	return { row: withStaleCheck(rest), guide: guide?.success ? guide.data : null };
}

const STALE_MS = 10 * 60 * 1000;

// A run that crashed before failGuide would otherwise show "Investigating" forever and block retries.
export function withStaleCheck<T extends Pick<GuideRow, "status" | "updated_at" | "error">>(
	row: T,
	now = Date.now(),
): T {
	const pending = row.status === "queued" || row.status === "running";
	if (!pending || now - Date.parse(row.updated_at) < STALE_MS) return row;
	return { ...row, status: "failed", error: "Generation stalled. Try again." };
}

export async function getEvents(db: D1Database, slug: string): Promise<GuideEvent[]> {
	const { results } = await db
		.prepare("SELECT id, step, detail, at FROM guide_events WHERE slug = ? ORDER BY id")
		.bind(slug)
		.all<GuideEvent>();
	return results;
}

/** Returns false when the slug already exists (another request won the race). */
export async function createGuide(
	db: D1Database,
	g: { slug: string; name: string; input: string; url: string | null },
): Promise<boolean> {
	const res = await db
		.prepare(
			"INSERT INTO guides (slug, name, input, url, status, origin) VALUES (?, ?, ?, ?, 'queued', 'live') ON CONFLICT (slug) DO NOTHING",
		)
		.bind(g.slug, g.name, g.input, g.url)
		.run();
	return res.meta.changes > 0;
}

export async function requeueGuide(db: D1Database, slug: string): Promise<void> {
	await db.batch([
		db
			.prepare(
				"UPDATE guides SET status = 'queued', error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ?",
			)
			.bind(slug),
		db.prepare("DELETE FROM guide_events WHERE slug = ?").bind(slug),
	]);
}

export async function logEvent(db: D1Database, slug: string, step: string, detail?: string) {
	await db.batch([
		db.prepare("INSERT INTO guide_events (slug, step, detail) VALUES (?, ?, ?)").bind(slug, step, detail ?? null),
		db
			.prepare(
				"UPDATE guides SET status = 'running', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ? AND status IN ('queued', 'running')",
			)
			.bind(slug),
	]);
}

export async function saveGuide(db: D1Database, slug: string, guide: Guide) {
	await db
		.prepare(
			"UPDATE guides SET status = 'ready', guide_json = ?, difficulty = ?, uncertain_share = ?, name = ?, error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ?",
		)
		.bind(JSON.stringify(guide), guide.verdict.difficulty, uncertainShare(guide), guide.app.name, slug)
		.run();
}

export async function failGuide(db: D1Database, slug: string, error: string) {
	await db
		.prepare(
			"UPDATE guides SET status = 'failed', error = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ?",
		)
		.bind(error.slice(0, 1000), slug)
		.run();
}
