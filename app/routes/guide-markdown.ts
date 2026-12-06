import { env } from "cloudflare:workers";
import { getGuide } from "~/.server/db";
import { guideToMarkdown } from "~/lib/markdown";
import type { Route } from "./+types/guide-markdown";

export async function loader({ params, request }: Route.LoaderArgs) {
	const found = await getGuide(env.DB, params.slug);
	if (!found?.guide) throw new Response("Guide not ready", { status: 404 });
	const pageUrl = new URL(`/guides/${params.slug}`, request.url).toString();
	return new Response(guideToMarkdown(found.guide, pageUrl), {
		headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300" },
	});
}
