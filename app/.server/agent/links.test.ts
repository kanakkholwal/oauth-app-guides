import { describe, expect, it } from "vitest";
import { pageTitle, pickLinks } from "./links";

const BASE = "https://developers.google.com/identity/protocols/oauth2";

describe("pickLinks", () => {
	it("keeps same-site review and scope pages, drops other sites, assets and noise", () => {
		const html = `
			<a href="/identity/protocols/oauth2/production-readiness/restricted-scope-verification">a</a>
			<a href="https://support.google.com/cloud/answer/verification-requirements?hl=en">b</a>
			<a href="https://evil.example.com/oauth-review">c</a>
			<a href="/images/scope.png">d</a>
			<a href="/blog/oauth-news">e</a>
			<a href="#scopes">f</a>`;
		expect(pickLinks(html, BASE)).toEqual([
			"https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification",
			"https://support.google.com/cloud/answer/verification-requirements",
		]);
	});

	it("caps the number of links", () => {
		const html = Array.from({ length: 20 }, (_, i) => `<a href="/review-${i}">x</a>`).join("");
		expect(pickLinks(html, BASE, 3)).toHaveLength(3);
	});
});

describe("pageTitle", () => {
	it("reads and unescapes the title", () => {
		expect(pageTitle("<title> Scopes &amp; consent </title>")).toBe("Scopes & consent");
		expect(pageTitle("<p>none</p>")).toBeNull();
	});
});
