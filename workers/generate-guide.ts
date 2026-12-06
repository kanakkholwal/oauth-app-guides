import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { createLlm, discover, extract, research } from "~/.server/agent/gemini";
import { checkSources, discoverPages, rewriteUrls } from "~/.server/agent/sources";
import { failGuide, logEvent, saveGuide } from "~/.server/db";
import { composioStatus } from "~/lib/app-input";
import { enforceCitations } from "~/lib/citations";
import type { Guide } from "~/lib/guide";
import { toolkitList } from "~/lib/labels";

export type GenerateParams = { slug: string; name: string; url: string | null };

// Free-tier models return 503 under load for minutes at a time; backoff rides it out.
const LLM_RETRY = { retries: { limit: 3, delay: "20 seconds", backoff: "exponential" }, timeout: "5 minutes" } as const;

export class GenerateGuide extends WorkflowEntrypoint<Env, GenerateParams> {
	async run(event: WorkflowEvent<GenerateParams>, step: WorkflowStep) {
		const { slug, name, url } = event.payload;
		const app = { name, url };
		const db = this.env.DB;

		try {
			if (!this.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set on the server");
			const llm = createLlm(this.env.GEMINI_API_KEY, this.env.GEMINI_MODELS);
			const composio = composioStatus(slug);
			await step.do("log:start", () =>
				logEvent(db, slug, "composio", composio.managed ? `Managed: ${toolkitList(composio.toolkits)}` : "Not managed"),
			);

			const candidates = await step.do("discover", LLM_RETRY, async () => {
				await logEvent(db, slug, "discover", "Finding official developer docs");
				return discover(llm, app);
			});

			const reachable = await step.do("check-candidates", async () => {
				const pages = await discoverPages(candidates);
				await logEvent(
					db,
					slug,
					"candidates",
					`${pages.length} docs pages load (from ${candidates.length} suggested plus linked pages)`,
				);
				return pages;
			});
			if (reachable.length === 0) {
				throw new Error("No official docs pages could be found. Try submitting the provider's developer docs URL.");
			}

			const found = await step.do("research", LLM_RETRY, async () => {
				await logEvent(db, slug, "research", `Reading ${reachable.length} docs pages`);
				return research(llm, app, reachable);
			});

			const checked = await step.do("check-sources", async () => {
				await logEvent(db, slug, "sources", `${found.cited.length} pages were read`);
				return checkSources(found.cited);
			});

			const { draft, model } = await step.do("extract", LLM_RETRY, async () => {
				await logEvent(db, slug, "extract", `Writing guide from ${checked.sources.length} sources`);
				return extract(llm, rewriteUrls(found.notes, checked.resolved), checked.sources);
			});

			await step.do("save", async () => {
				const guide: Guide = {
					...enforceCitations(draft, checked.sources),
					sources: checked.sources,
					composio,
					meta: { generatedAt: new Date().toISOString(), model, verifiedAt: null },
				};
				await saveGuide(db, slug, guide);
				await logEvent(db, slug, "done");
			});
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			await step.do("fail", () => failGuide(db, slug, message));
			throw err;
		}
	}
}
