import { z } from "zod";

export const Evidence = z.enum(["tested", "docs", "uncertain"]);
export type Evidence = z.infer<typeof Evidence>;

export const Difficulty = z.enum(["minutes", "easy", "moderate", "hard", "gated"]);
export type Difficulty = z.infer<typeof Difficulty>;

const sourceIds = z
	.array(z.int())
	.describe("Ids from the numbered source list that support this claim. Empty if none.");

const claim = { evidence: Evidence, sourceIds };

const Step = z.object({
	title: z.string(),
	detail: z.string().describe("What to do, exact field names and values where the docs give them"),
	actor: z
		.enum(["agent", "you"])
		.describe("agent: doable via API, CLI or manifest. you: needs a human login, 2FA, legal or identity step"),
	...claim,
});

/** Shape the LLM fills. Composio status and metadata are added by code, never by the model. */
export const GuideDraft = z.object({
	app: z.object({
		name: z.string(),
		developerPortal: z.string().nullable(),
	}),
	verdict: z.object({
		difficulty: Difficulty.describe(
			"minutes: self-serve, no review. easy: optional or light review. moderate: review of days. hard: weeks or security assessment. gated: partner program or approval before any access",
		),
		summary: z.string().describe("One sentence a developer reads first"),
		setupTime: z.string().describe("Hands-on time if stated, e.g. '15 minutes', else 'Not stated in docs'"),
		reviewWait: z.string().describe("Stated wait for provider review, 'None', or 'Not stated in docs'"),
		blockers: z.array(z.object({ text: z.string(), ...claim })),
	}),
	review: z.object({
		required: z.enum(["no", "yes", "depends", "unknown"]),
		trigger: z.string().describe("What triggers review, e.g. 'publishing to the directory', 'sensitive scopes'"),
		requirements: z.array(z.object({ text: z.string(), ...claim })),
	}),
	steps: z.array(Step),
	ifBlocked: z.array(z.object({ when: z.string(), action: z.string(), ...claim })),
	unknowns: z.array(z.string()).describe("Questions the sources did not answer"),
});
export type GuideDraft = z.infer<typeof GuideDraft>;

export const Source = z.object({
	id: z.int(),
	url: z.url(),
	title: z.string(),
	ok: z.boolean().optional(),
});
export type Source = z.infer<typeof Source>;

export const Guide = GuideDraft.extend({
	sources: z.array(Source),
	composio: z.object({
		managed: z.boolean(),
		toolkits: z.array(z.string()),
		source: z.url(),
		capturedAt: z.string(),
	}),
	meta: z.object({
		generatedAt: z.string(),
		model: z.string(),
		verifiedAt: z.string().nullable(),
	}),
});
export type Guide = z.infer<typeof Guide>;

export type GuideStatus = "queued" | "running" | "ready" | "failed";
