import { describe, expect, it } from "vitest";
import { composioToolkits, parseAppInput } from "./app-input";

describe("parseAppInput", () => {
	it.each([
		["Slack", "slack", null],
		["  Google Workspace ", "google-workspace", null],
		["slack.com", "slack", "https://slack.com"],
		["https://api.slack.com/apps", "slack", "https://api.slack.com"],
		["https://developers.notion.com/docs", "notion", "https://developers.notion.com"],
		["www.shopify.com", "shopify", "https://www.shopify.com"],
	])("%s -> %s", (raw, slug, url) => {
		expect(parseAppInput(raw)).toMatchObject({ slug, url });
	});

	it("rejects empty and symbol-only input", () => {
		expect(parseAppInput("   ")).toBeNull();
		expect(parseAppInput("!!!")).toBeNull();
	});

	it("caps length so slugs stay usable in URLs", () => {
		expect(parseAppInput("a".repeat(500))?.slug.length).toBeLessThanOrEqual(60);
	});
});

describe("composioToolkits", () => {
	it("matches exact toolkits", () => {
		expect(composioToolkits("github")).toEqual(["GITHUB"]);
		expect(composioToolkits("shopify")).toEqual([]);
	});

	it("matches families by prefix for longer slugs", () => {
		expect(composioToolkits("google")).toContain("GOOGLEDRIVE");
		expect(composioToolkits("slack")).toEqual(["SLACK", "SLACKBOT"]);
	});

	it("keeps short slugs exact", () => {
		expect(composioToolkits("box")).toEqual(["BOX"]);
		expect(composioToolkits("x")).toEqual([]);
	});
});
