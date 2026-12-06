import { describe, expect, it } from "vitest";
import { checkSources, discoverPages, rewriteUrls } from "./sources";

type Route = { status: number; html?: string; finalUrl?: string } | "throw";

function fakeFetch(routes: Record<string, Route>): typeof fetch {
	return (async (input: RequestInfo | URL) => {
		const url = String(input);
		const r = routes[url];
		if (!r || r === "throw") throw new Error("network");
		const res = new Response(r.html ?? "", {
			status: r.status,
			headers: { "content-type": r.html ? "text/html; charset=utf-8" : "text/plain" },
		});
		Object.defineProperty(res, "url", { value: r.finalUrl ?? url });
		return res;
	}) as typeof fetch;
}

describe("checkSources", () => {
	it("follows redirects, dedupes, strips utm params, reads titles, numbers from 1", async () => {
		const { sources, resolved } = await checkSources(
			[
				{ url: "https://slack.com/apps-old", title: "" },
				{ url: "https://api.slack.com/apps?utm_source=x", title: "" },
			],
			fakeFetch({
				"https://slack.com/apps-old": {
					status: 200,
					finalUrl: "https://api.slack.com/apps",
					html: "<title>Your Apps | Slack</title>",
				},
				"https://api.slack.com/apps?utm_source=x": { status: 200, html: "<title>Your Apps | Slack</title>" },
			}),
		);
		expect(sources).toEqual([{ id: 1, url: "https://api.slack.com/apps", title: "Your Apps | Slack", ok: true }]);
		expect(resolved["https://slack.com/apps-old"]).toBe("https://api.slack.com/apps");
	});

	it("keeps unreachable pages, flagged", async () => {
		const { sources } = await checkSources(
			[{ url: "https://docs.acme.dev/oauth", title: "OAuth" }],
			fakeFetch({ "https://docs.acme.dev/oauth": { status: 404 } }),
		);
		expect(sources).toEqual([{ id: 1, url: "https://docs.acme.dev/oauth", title: "OAuth", ok: false }]);
	});
});

describe("discoverPages", () => {
	it("adds linked review pages that load and skips dead candidates", async () => {
		const pages = await discoverPages(
			["https://developers.acme.com/oauth", "https://developers.acme.com/missing"],
			fakeFetch({
				"https://developers.acme.com/oauth": {
					status: 200,
					html: '<a href="/app-review">Review</a><a href="https://support.acme.com/verification">V</a><a href="/blog/x">b</a>',
				},
				"https://developers.acme.com/missing": { status: 404 },
				"https://developers.acme.com/app-review": { status: 200, html: "<title>Review</title>" },
				"https://support.acme.com/verification": "throw",
			}),
		);
		expect(pages).toEqual(["https://developers.acme.com/oauth", "https://developers.acme.com/app-review"]);
	});
});

describe("rewriteUrls", () => {
	it("replaces original URLs in notes with the resolved page", () => {
		expect(rewriteUrls("Create app [https://a.dev/old]", { "https://a.dev/old": "https://a.dev/new" })).toBe(
			"Create app [https://a.dev/new]",
		);
	});
});
