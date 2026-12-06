// Usage: node scripts/library.mjs export | seed --local | seed --remote
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "data/library";
const [cmd, target = "--local"] = process.argv.slice(2);

function d1(args) {
	return execFileSync("npx", ["wrangler", "d1", "execute", "DB", ...args], { encoding: "utf8", shell: true });
}

if (cmd === "export") {
	const out = JSON.parse(
		d1([
			"--local",
			"--json",
			"--command",
			`"SELECT slug, name, input, url, guide_json FROM guides WHERE status = 'ready'"`,
		]),
	);
	mkdirSync(DIR, { recursive: true });
	for (const row of out[0].results) {
		const guide = JSON.parse(row.guide_json);
		const file = { slug: row.slug, name: row.name, input: row.input, url: row.url, guide };
		writeFileSync(join(DIR, `${row.slug}.json`), `${JSON.stringify(file, null, "\t")}\n`);
		console.log(`exported ${row.slug}`);
	}
} else if (cmd === "seed") {
	const q = (v) => (v == null ? "NULL" : `'${String(v).replaceAll("'", "''")}'`);
	const rows = readdirSync(DIR)
		.filter((f) => f.endsWith(".json"))
		.map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")));
	// Hand verification is recorded in guide.meta.verifiedAt; the column mirrors it for /ops.
	const sql = rows.map((r) => {
		const claims = [
			...r.guide.verdict.blockers,
			...r.guide.review.requirements,
			...r.guide.steps,
			...r.guide.ifBlocked,
		];
		const uncertain = claims.length ? claims.filter((c) => c.evidence === "uncertain").length / claims.length : 1;
		return `INSERT OR REPLACE INTO guides (slug, name, input, url, status, origin, guide_json, difficulty, uncertain_share, verified_at) VALUES (${[
			q(r.slug),
			q(r.guide.app.name),
			q(r.input),
			q(r.url),
			"'ready'",
			"'library'",
			q(JSON.stringify(r.guide)),
			q(r.guide.verdict.difficulty),
			uncertain,
			q(r.guide.meta.verifiedAt),
		].join(", ")});`;
	});
	mkdirSync(".local", { recursive: true });
	writeFileSync(".local/seed.sql", `${sql.join("\n")}\n`);
	console.log(d1([target, "--file", ".local/seed.sql"]).split("\n").slice(-6).join("\n"));
} else {
	console.error("Usage: node scripts/library.mjs export | seed --local | seed --remote");
	process.exit(1);
}
