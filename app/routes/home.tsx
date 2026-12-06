import { env } from "cloudflare:workers";
import { Form, Link, redirect, useNavigation } from "react-router";
import { createGuide, getGuide, listGuides, requeueGuide } from "~/.server/db";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { parseAppInput } from "~/lib/app-input";
import type { Difficulty } from "~/lib/guide";
import { DIFFICULTY } from "~/lib/labels";
import type { GenerateParams } from "../../workers/generate-guide";
import type { Route } from "./+types/home";

export function meta() {
	return [
		{ title: "OAuth app setup guides" },
		{
			name: "description",
			content: "How long it takes to get a provider OAuth app approved, what blocks it, and what to do next.",
		},
	];
}

export async function loader() {
	return { guides: await listGuides(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
	const form = await request.formData();
	const app = parseAppInput(String(form.get("app") ?? ""));
	if (!app) return { error: "Enter an app name like “Slack” or a URL like slack.com." };

	const existing = await getGuide(env.DB, app.slug);
	if (existing && existing.row.status !== "failed") return redirect(`/guides/${app.slug}`);

	const ip = request.headers.get("cf-connecting-ip") ?? "local";
	const { success } = await env.GENERATE_LIMITER.limit({ key: ip });
	if (!success) return { error: "Too many new guides from your network. Try again in a minute." };

	if (existing) await requeueGuide(env.DB, app.slug);
	else if (!(await createGuide(env.DB, { ...app, input: app.name }))) return redirect(`/guides/${app.slug}`);

	const params: GenerateParams = { slug: app.slug, name: app.name, url: app.url };
	await env.GENERATE_GUIDE.create({ id: `${app.slug}-${Date.now()}`, params });
	return redirect(`/guides/${app.slug}`);
}

export default function Home({ loaderData, actionData }: Route.ComponentProps) {
	const submitting = useNavigation().state !== "idle";
	const library = loaderData.guides.filter((g) => g.origin === "library");
	const live = loaderData.guides.filter((g) => g.origin === "live" && g.status === "ready").slice(0, 12);

	return (
		<main className="mx-auto max-w-3xl px-5 py-16">
			<h1 className="text-balance font-semibold text-3xl tracking-tight">
				How hard is it to get your OAuth app approved?
			</h1>
			<p className="mt-3 text-pretty text-muted-foreground">
				Look up a provider to see setup time, review wait, blockers, and which steps an agent can do for you. Every
				claim links to its source or is marked uncertain.
			</p>

			<Form method="post" className="mt-8 flex gap-2">
				<Input
					name="app"
					required
					maxLength={200}
					placeholder="App name or URL, e.g. Zoom or developers.zoom.us"
					aria-label="App name or URL"
					aria-invalid={actionData?.error ? true : undefined}
					className="flex-1"
				/>
				<Button type="submit" loading={submitting} loadingLabel="Starting">
					Get guide
				</Button>
			</Form>
			{actionData?.error && <p className="mt-2 text-destructive-strong text-sm">{actionData.error}</p>}
			<p className="mt-2 text-muted-foreground text-xs">
				New apps take 1 to 3 minutes. The agent searches official developer docs and cites what it finds.
			</p>

			<GuideList title="Library" guides={library} />
			{live.length > 0 && <GuideList title="Recently generated" guides={live} />}

			<p className="mt-16 text-muted-foreground text-sm">
				<Link to="/ops" className="underline underline-offset-4">
					Library health
				</Link>
			</p>
		</main>
	);
}

type ListItem = Route.ComponentProps["loaderData"]["guides"][number];

function GuideList({ title, guides }: { title: string; guides: ListItem[] }) {
	return (
		<section className="mt-12">
			<h2 className="font-medium text-muted-foreground text-sm">{title}</h2>
			<ul className="mt-3 divide-y divide-border">
				{guides.map((g) => {
					const d = g.difficulty ? DIFFICULTY[g.difficulty as Difficulty] : null;
					return (
						<li key={g.slug}>
							<Link to={`/guides/${g.slug}`} className="flex items-center justify-between gap-4 py-3 hover:bg-accent">
								<span className="font-medium">{g.name}</span>
								<span className="flex items-center gap-2">
									{g.verified_at && <Badge variant="success">Hand-verified</Badge>}
									{d ? <Badge variant={d.tone}>{d.label}</Badge> : <Badge variant="secondary">{g.status}</Badge>}
								</span>
							</Link>
						</li>
					);
				})}
				{guides.length === 0 && <li className="py-3 text-muted-foreground text-sm">Nothing here yet.</li>}
			</ul>
		</section>
	);
}
