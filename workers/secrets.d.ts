// Secrets live in .dev.vars / `wrangler secret put`, so `wrangler types` cannot see them in CI.
declare namespace Cloudflare {
	interface Env {
		GEMINI_API_KEY: string;
	}
}
interface Env {
	GEMINI_API_KEY: string;
}
