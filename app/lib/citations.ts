import type { Evidence, GuideDraft, Source } from "./guide";

type Claim = { evidence: Evidence; sourceIds: number[] };

// Decision (product): "tested" means a human followed the steps. The agent can only cite docs,
// so model-claimed "tested" is downgraded and uncited claims become "uncertain".
function enforce<T extends Claim>(claim: T, valid: Set<number>): T {
	const sourceIds = claim.sourceIds.filter((id) => valid.has(id));
	const evidence: Evidence = sourceIds.length > 0 ? "docs" : "uncertain";
	return { ...claim, sourceIds, evidence };
}

export function enforceCitations(draft: GuideDraft, sources: Source[]): GuideDraft {
	const valid = new Set(sources.filter((s) => s.ok !== false).map((s) => s.id));
	return {
		...draft,
		verdict: {
			...draft.verdict,
			blockers: draft.verdict.blockers.map((c) => enforce(c, valid)),
		},
		review: {
			...draft.review,
			requirements: draft.review.requirements.map((c) => enforce(c, valid)),
		},
		steps: draft.steps.map((c) => enforce(c, valid)),
		ifBlocked: draft.ifBlocked.map((c) => enforce(c, valid)),
	};
}

export function uncertainShare(draft: GuideDraft): number {
	const claims: Claim[] = [...draft.verdict.blockers, ...draft.review.requirements, ...draft.steps, ...draft.ifBlocked];
	if (claims.length === 0) return 1;
	return claims.filter((c) => c.evidence === "uncertain").length / claims.length;
}
