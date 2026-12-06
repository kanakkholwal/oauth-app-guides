import { describe, expect, it } from "vitest";
import { withStaleCheck } from "./db";

const at = (iso: string) => ({ status: "running" as const, updated_at: iso, error: null });
const now = Date.parse("2026-12-04T12:00:00Z");

describe("withStaleCheck", () => {
	it("leaves recent runs alone", () => {
		expect(withStaleCheck(at("2026-12-04T11:55:00Z"), now).status).toBe("running");
	});

	it("marks runs idle for over 10 minutes as failed so they can be retried", () => {
		expect(withStaleCheck(at("2026-12-04T11:40:00Z"), now)).toMatchObject({ status: "failed" });
	});
});
