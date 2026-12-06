import {
	ApiError,
	type GenerateContentParameters,
	type GenerateContentResponse,
	GoogleGenAI,
	UrlRetrievalStatus,
} from "@google/genai";
import { z } from "zod";
import { GuideDraft } from "~/lib/guide";
import {
	DISCOVER_SYSTEM,
	discoverPrompt,
	EXTRACT_SYSTEM,
	extractPrompt,
	RESEARCH_SYSTEM,
	researchPrompt,
} from "./prompts";

export type Cited = { url: string; title: string };
export type Llm = { ai: GoogleGenAI; models: string[] };
type App = { name: string; url: string | null };

const MAX_RESEARCH_URLS = 10;

export function createLlm(apiKey: string, models: string): Llm {
	return {
		// SDK retries are off: Workflow steps own retries, so failures are counted once.
		ai: new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } }),
		models: models
			.split(",")
			.map((m) => m.trim())
			.filter(Boolean),
	};
}

const RETRYABLE_STATUS = [408, 429, 500, 503, 504];

// The SDK's timeout error shape was not observed, so match abort and timeout by name or message.
export function isFallbackError(err: unknown): boolean {
	if (err instanceof ApiError) return RETRYABLE_STATUS.includes(err.status);
	const text = `${(err as Error)?.name ?? ""} ${(err as Error)?.message ?? ""}`;
	return /timeout|timed out|abort/i.test(text);
}

// Decision (architecture): free-tier keys hit 503 (overload), per-model 429s and hung requests, so
// fall through the model list instead of failing. Other errors (bad request, schema) surface at once.
export async function generate(
	llm: Llm,
	req: Omit<GenerateContentParameters, "model">,
	timeoutMs: number,
): Promise<{ res: GenerateContentResponse; model: string }> {
	let last: unknown;
	for (const model of llm.models) {
		try {
			const config = { ...req.config, httpOptions: { timeout: timeoutMs } };
			return { res: await llm.ai.models.generateContent({ ...req, model, config }), model };
		} catch (err) {
			if (!isFallbackError(err)) throw err;
			last = err;
		}
	}
	throw last ?? new Error("No Gemini models configured");
}

// Discover returns a short JSON list, so a slow call is a hung one. Research reads pages and takes longer.
const TIMEOUT = { discover: 40_000, research: 100_000, extract: 90_000 } as const;

const DiscoverOut = z.object({ urls: z.array(z.string()) });

export async function discover(llm: Llm, app: App): Promise<string[]> {
	const { res } = await generate(
		llm,
		{
			contents: discoverPrompt(app),
			config: {
				systemInstruction: DISCOVER_SYSTEM,
				responseMimeType: "application/json",
				responseJsonSchema: z.toJSONSchema(DiscoverOut),
				temperature: 0,
			},
		},
		TIMEOUT.discover,
	);
	const urls = DiscoverOut.parse(JSON.parse(res.text ?? "{}")).urls.filter((u) => /^https:\/\//.test(u));
	return [...new Set(app.url ? [app.url, ...urls] : urls)];
}

export async function research(llm: Llm, app: App, urls: string[]): Promise<{ notes: string; cited: Cited[] }> {
	const { res } = await generate(
		llm,
		{
			contents: researchPrompt(app, urls.slice(0, MAX_RESEARCH_URLS)),
			config: { systemInstruction: RESEARCH_SYSTEM, tools: [{ urlContext: {} }], temperature: 0.2 },
		},
		TIMEOUT.research,
	);
	const notes = res.text?.trim();
	if (!notes) throw new Error("Research returned no text");
	return { notes, cited: retrievedUrls(res) };
}

function retrievedUrls(res: GenerateContentResponse): Cited[] {
	return (res.candidates?.[0]?.urlContextMetadata?.urlMetadata ?? [])
		.filter((m) => m.urlRetrievalStatus === UrlRetrievalStatus.URL_RETRIEVAL_STATUS_SUCCESS)
		.map((m) => ({ url: m.retrievedUrl ?? "", title: "" }))
		.filter((c) => c.url.startsWith("http"));
}

const draftJsonSchema = z.toJSONSchema(GuideDraft, { target: "draft-2020-12" });

export async function extract(
	llm: Llm,
	notes: string,
	sources: { id: number; url: string; title: string }[],
): Promise<{ draft: GuideDraft; model: string }> {
	const { res, model } = await generate(
		llm,
		{
			contents: extractPrompt(notes, sources),
			config: {
				systemInstruction: EXTRACT_SYSTEM,
				responseMimeType: "application/json",
				responseJsonSchema: draftJsonSchema,
				temperature: 0,
			},
		},
		TIMEOUT.extract,
	);
	const parsed = GuideDraft.safeParse(JSON.parse(res.text ?? "null"));
	if (!parsed.success) throw new Error(`Guide failed schema: ${z.prettifyError(parsed.error)}`);
	return { draft: parsed.data, model };
}
