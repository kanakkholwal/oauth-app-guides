import { describe, expect, it } from "vitest";
import { enforceCitations, uncertainShare } from "./citations";
import type { GuideDraft, Source } from "./guide";

const draft = (steps: GuideDraft["steps"]): GuideDraft => ({
	app: { name: "Acme", developerPortal: null },
	verdict: { difficulty: "easy", summary: "", setupTime: "", reviewWait: "", blockers: [] },
	review: { required: "no", trigger: "", requirements: [] },
	steps,
	ifBlocked: [],
	unknowns: [],
});

const step = (evidence: "tested" | "docs" | "uncertain", sourceIds: number[]) => ({
	title: "t",
	detail: "d",
	actor: "you" as const,
	evidence,
	sourceIds,
});

const sources: Source[] = [
	{ id: 1, url: "https://a.dev/1", title: "a", ok: true },
	{ id: 2, url: "https://a.dev/2", title: "b", ok: false },
];

describe("enforceCitations", () => {
	it("never lets the agent claim 'tested'", () => {
		const out = enforceCitations(draft([step("tested", [1])]), sources);
		expect(out.steps[0]).toMatchObject({ evidence: "docs", sourceIds: [1] });
	});

	it("drops invented and unreachable source ids and marks the claim uncertain", () => {
		const out = enforceCitations(draft([step("docs", [2, 99])]), sources);
		expect(out.steps[0]).toMatchObject({ evidence: "uncertain", sourceIds: [] });
	});

	it("upgrades an uncertain claim that does carry a valid source", () => {
		const out = enforceCitations(draft([step("uncertain", [1])]), sources);
		expect(out.steps[0].evidence).toBe("docs");
	});
});

describe("uncertainShare", () => {
	it("is the share of uncertain claims, and 1 when there are none", () => {
		expect(uncertainShare(draft([step("docs", [1]), step("uncertain", [])]))).toBe(0.5);
		expect(uncertainShare(draft([]))).toBe(1);
	});
});
