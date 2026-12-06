import { ApiError } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { generate, isFallbackError, type Llm } from "./gemini";

const llmWith = (impl: (model: string) => unknown): Llm =>
	({
		models: ["primary", "backup"],
		ai: { models: { generateContent: vi.fn(async ({ model }: { model: string }) => impl(model)) } },
	}) as unknown as Llm;

const apiError = (status: number) => new ApiError({ message: "x", status });

describe("isFallbackError", () => {
	it("falls back on overload, quota and server errors", () => {
		for (const s of [429, 500, 503, 504]) expect(isFallbackError(apiError(s))).toBe(true);
	});

	it("falls back on timeouts and aborts in any shape", () => {
		expect(isFallbackError(new DOMException("signal timed out", "TimeoutError"))).toBe(true);
		expect(isFallbackError(Object.assign(new Error("This operation was aborted"), { name: "AbortError" }))).toBe(true);
	});

	it("surfaces client errors and unrelated failures", () => {
		expect(isFallbackError(apiError(400))).toBe(false);
		expect(isFallbackError(new Error("schema mismatch"))).toBe(false);
	});
});

describe("generate", () => {
	it("uses the next model when the first hangs", async () => {
		const llm = llmWith((model) => {
			if (model === "primary") throw new DOMException("signal timed out", "TimeoutError");
			return { text: "ok" };
		});
		const out = await generate(llm, { contents: "hi" }, 1000);
		expect(out.model).toBe("backup");
	});

	it("throws the last error when every model fails over", async () => {
		const llm = llmWith(() => {
			throw apiError(503);
		});
		await expect(generate(llm, { contents: "hi" }, 1000)).rejects.toBeInstanceOf(ApiError);
	});

	it("does not fall back on a bad request", async () => {
		const llm = llmWith(() => {
			throw apiError(400);
		});
		await expect(generate(llm, { contents: "hi" }, 1000)).rejects.toBeInstanceOf(ApiError);
		expect(llm.ai.models.generateContent).toHaveBeenCalledTimes(1);
	});
});
