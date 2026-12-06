import type { Difficulty, Evidence } from "./guide";

export const DIFFICULTY: Record<Difficulty, { label: string; tone: "success" | "info" | "warning" | "destructive" }> = {
	minutes: { label: "Minutes, self-serve", tone: "success" },
	easy: { label: "Easy", tone: "success" },
	moderate: { label: "Moderate, review of days", tone: "info" },
	hard: { label: "Hard, weeks of review", tone: "warning" },
	gated: { label: "Gated, approval or partnership first", tone: "destructive" },
};

export const EVIDENCE: Record<Evidence, { label: string; tone: "success" | "info" | "warning" }> = {
	tested: { label: "Tested by us", tone: "success" },
	docs: { label: "From docs", tone: "info" },
	uncertain: { label: "Uncertain", tone: "warning" },
};

export const ACTOR = {
	agent: "Agent can do",
	you: "You must do",
} as const;

export function toolkitList(toolkits: string[], max = 4): string {
	const shown = toolkits.slice(0, max).join(", ");
	return toolkits.length > max ? `${shown} +${toolkits.length - max} more` : shown;
}

export const REVIEW = { no: "No", yes: "Yes", depends: "Depends", unknown: "Not stated in docs" } as const;
