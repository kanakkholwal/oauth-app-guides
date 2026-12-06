import { COMPOSIO_AUTH_DOCS, composioConnectSteps } from "./composio-connect";
import type { Guide } from "./guide";
import { ACTOR, DIFFICULTY, EVIDENCE, REVIEW, toolkitList } from "./labels";

type Claim = { evidence: Guide["steps"][number]["evidence"]; sourceIds: number[] };

const cite = (c: Claim) => {
	const refs = c.sourceIds.map((id) => `[${id}]`).join("");
	return ` _(${EVIDENCE[c.evidence].label}${refs ? ` ${refs}` : ""})_`;
};

/** Plain Markdown so a developer can paste the guide into an issue or hand it to a coding agent. */
export function guideToMarkdown(g: Guide, url: string): string {
	const lines: string[] = [
		`# ${g.app.name}: OAuth app setup`,
		"",
		`> ${g.verdict.summary}`,
		"",
		`- Difficulty: ${DIFFICULTY[g.verdict.difficulty].label}`,
		`- Hands-on setup: ${g.verdict.setupTime}`,
		`- Review wait: ${g.verdict.reviewWait}`,
		`- Review required: ${REVIEW[g.review.required]} (${g.review.trigger})`,
		`- Composio managed app: ${g.composio.managed ? `yes (${toolkitList(g.composio.toolkits)})` : "no"}, per ${g.composio.source} on ${g.composio.capturedAt}`,
		"",
	];
	if (g.verdict.blockers.length) {
		lines.push("## Blockers", "", ...g.verdict.blockers.map((b) => `- ${b.text}${cite(b)}`), "");
	}
	lines.push(
		"## Steps",
		"",
		...g.steps.map((s, i) => `${i + 1}. **${s.title}** (${ACTOR[s.actor]}): ${s.detail}${cite(s)}`),
		"",
	);
	if (g.review.requirements.length) {
		lines.push("## Review requirements", "", ...g.review.requirements.map((r) => `- ${r.text}${cite(r)}`), "");
	}
	if (g.ifBlocked.length) {
		lines.push("## If blocked", "", ...g.ifBlocked.map((b) => `- **${b.when}:** ${b.action}${cite(b)}`), "");
	}
	if (g.unknowns.length) lines.push("## Not found in sources", "", ...g.unknowns.map((u) => `- ${u}`), "");
	lines.push(
		"## Connect it to Composio",
		"",
		...composioConnectSteps(g).map((s, i) => `${i + 1}. **${s.title}:** ${s.detail}`),
		"",
		`_(From docs: ${COMPOSIO_AUTH_DOCS})_`,
		"",
	);
	lines.push(
		"## Sources",
		"",
		...g.sources.map((s) => `${s.id}. ${s.title}: ${s.url}${s.ok === false ? " (unreachable at check)" : ""}`),
		"",
		`Generated ${g.meta.generatedAt.slice(0, 10)} by ${g.meta.model}${g.meta.verifiedAt ? `, hand-verified ${g.meta.verifiedAt.slice(0, 10)}` : ""}. Source: ${url}`,
	);
	return `${lines.join("\n")}\n`;
}
