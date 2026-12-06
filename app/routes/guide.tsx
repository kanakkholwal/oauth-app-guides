import { env } from "cloudflare:workers";
import { useEffect } from "react";
import { Form, Link, useRevalidator } from "react-router";
import { getEvents, getGuide } from "~/.server/db";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { CopyButton } from "~/components/ui/copy-button";
import { Spinner } from "~/components/ui/spinner";
import { COMPOSIO_AUTH_DOCS, composioConnectSteps } from "~/lib/composio-connect";
import type { Guide } from "~/lib/guide";
import { ACTOR, DIFFICULTY, EVIDENCE, REVIEW, toolkitList } from "~/lib/labels";
import type { Route } from "./+types/guide";

export async function loader({ params, request }: Route.LoaderArgs) {
	const found = await getGuide(env.DB, params.slug);
	if (!found) throw new Response("Not found", { status: 404 });
	const events = found.row.status === "ready" ? [] : await getEvents(env.DB, params.slug);
	return { ...found, events, pageUrl: new URL(`/guides/${params.slug}`, request.url).toString() };
}

export function meta({ loaderData: data }: Route.MetaArgs) {
	if (!data) return [{ title: "Guide not found" }];
	const title = `${data.row.name}: OAuth app setup guide`;
	const description = data.guide?.verdict.summary ?? "Guide is being generated.";
	return [
		{ title },
		{ name: "description", content: description },
		{ property: "og:title", content: title },
		{ property: "og:description", content: description },
	];
}

export default function GuidePage({ loaderData }: Route.ComponentProps) {
	const { row, guide, events, pageUrl } = loaderData;
	const pending = row.status === "queued" || row.status === "running";
	const { revalidate, state } = useRevalidator();

	useEffect(() => {
		if (!pending) return;
		const t = setInterval(() => state === "idle" && revalidate(), 2000);
		return () => clearInterval(t);
	}, [pending, revalidate, state]);

	return (
		<main className="mx-auto max-w-3xl px-5 py-12">
			<Link to="/" className="text-muted-foreground text-sm hover:text-foreground">
				← All guides
			</Link>
			{guide ? (
				<GuideView guide={guide} pageUrl={pageUrl} slug={row.slug} origin={row.origin} />
			) : pending ? (
				<Progress name={row.name} events={events} />
			) : (
				<Failed name={row.name} input={row.input} error={row.error} />
			)}
		</main>
	);
}

function Progress({ name, events }: { name: string; events: { id: number; step: string; detail: string | null }[] }) {
	return (
		<section className="mt-8" aria-live="polite">
			<h1 className="font-semibold text-2xl">Investigating {name}</h1>
			<p className="mt-2 text-muted-foreground">
				Takes 1 to 3 minutes. You can share this link now, it will show the guide when ready.
			</p>
			<ol className="mt-6 space-y-2">
				{events.map((e) => (
					<li key={e.id} className="text-sm">
						<span className="font-medium">{e.step}</span>
						{e.detail && <span className="text-muted-foreground">: {e.detail}</span>}
					</li>
				))}
				<li className="flex items-center gap-2 text-muted-foreground text-sm">
					<Spinner className="size-4" /> Working
				</li>
			</ol>
		</section>
	);
}

function Failed({ name, input, error }: { name: string; input: string; error: string | null }) {
	return (
		<section className="mt-8">
			<h1 className="font-semibold text-2xl">Could not build a guide for {name}</h1>
			<p className="mt-2 text-muted-foreground text-sm">{error ?? "Unknown error"}</p>
			<Form method="post" action="/" className="mt-6">
				<input type="hidden" name="app" value={input} />
				<Button type="submit">Try again</Button>
			</Form>
		</section>
	);
}

type Claim = { evidence: Guide["steps"][number]["evidence"]; sourceIds: number[] };

function Cite({ claim }: { claim: Claim }) {
	const e = EVIDENCE[claim.evidence];
	return (
		<span className="ml-1 inline-flex items-center gap-1 align-middle">
			<Badge variant={e.tone} size="sm">
				{e.label}
			</Badge>
			{claim.sourceIds.map((id) => (
				<a key={id} href={`#source-${id}`} className="text-primary text-xs hover:underline">
					[{id}]
				</a>
			))}
		</span>
	);
}

function GuideView({
	guide: g,
	pageUrl,
	slug,
	origin,
}: {
	guide: Guide;
	pageUrl: string;
	slug: string;
	origin: "library" | "live";
}) {
	const d = DIFFICULTY[g.verdict.difficulty];
	const agentSteps = g.steps.filter((s) => s.actor === "agent");
	const humanSteps = g.steps.filter((s) => s.actor === "you");

	return (
		<article className="mt-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="font-semibold text-3xl tracking-tight">{g.app.name}</h1>
					<p className="mt-2 max-w-xl text-pretty text-lg">{g.verdict.summary}</p>
				</div>
				<div className="flex gap-2">
					<CopyButton text={pageUrl} label="Copy link" />
					<Button href={`/guides/${slug}/guide.md`} variant="outline" target="_blank">
						Markdown
					</Button>
				</div>
			</header>

			<dl className="mt-8 grid grid-cols-2 gap-4 rounded-xl bg-card p-5 sm:grid-cols-4">
				<Fact label="Difficulty">
					<Badge variant={d.tone}>{d.label}</Badge>
				</Fact>
				<Fact label="Hands-on setup">{g.verdict.setupTime}</Fact>
				<Fact label="Review wait">{g.verdict.reviewWait}</Fact>
				<Fact label="Review required">
					{REVIEW[g.review.required]}
					<span className="block text-muted-foreground text-xs">{g.review.trigger}</span>
				</Fact>
			</dl>

			<ComposioNote guide={g} />

			{g.verdict.blockers.length > 0 && (
				<Section title="What could block you">
					<ul className="list-disc space-y-2 pl-5">
						{g.verdict.blockers.map((b) => (
							<li key={b.text}>
								{b.text}
								<Cite claim={b} />
							</li>
						))}
					</ul>
				</Section>
			)}

			<Section title="Steps">
				<ol className="space-y-5">
					{g.steps.map((s, i) => (
						<li key={s.title} className="grid grid-cols-[2rem_1fr] gap-2">
							<span className="font-medium text-muted-foreground tabular-nums">{i + 1}.</span>
							<div>
								<p className="font-medium">
									{s.title}
									<Badge variant={s.actor === "agent" ? "info" : "secondary"} size="sm" className="ml-2 align-middle">
										{ACTOR[s.actor]}
									</Badge>
								</p>
								<p className="mt-1 text-pretty text-muted-foreground">
									{s.detail}
									<Cite claim={s} />
								</p>
							</div>
						</li>
					))}
				</ol>
			</Section>

			<Section title="Agent vs you">
				<div className="grid gap-4 sm:grid-cols-2">
					<Split
						title={ACTOR.agent}
						items={agentSteps.map((s) => s.title)}
						empty="Nothing found that runs without a human."
					/>
					<Split title={ACTOR.you} items={humanSteps.map((s) => s.title)} empty="No human-only steps found." />
				</div>
			</Section>

			{g.review.requirements.length > 0 && (
				<Section title="Review requirements">
					<ul className="list-disc space-y-2 pl-5">
						{g.review.requirements.map((r) => (
							<li key={r.text}>
								{r.text}
								<Cite claim={r} />
							</li>
						))}
					</ul>
				</Section>
			)}

			{g.ifBlocked.length > 0 && (
				<Section title="If you get blocked">
					<ul className="space-y-3">
						{g.ifBlocked.map((b) => (
							<li key={b.when}>
								<span className="font-medium">{b.when}:</span> {b.action}
								<Cite claim={b} />
							</li>
						))}
					</ul>
				</Section>
			)}

			{g.unknowns.length > 0 && (
				<Section title="Not found in the sources">
					<ul className="list-disc space-y-1 pl-5 text-muted-foreground">
						{g.unknowns.map((u) => (
							<li key={u}>{u}</li>
						))}
					</ul>
				</Section>
			)}

			<Section title="Connect it to Composio">
				<ol className="list-decimal space-y-2 pl-5">
					{composioConnectSteps(g).map((s) => (
						<li key={s.title}>
							<span className="font-medium">{s.title}:</span> <span className="text-muted-foreground">{s.detail}</span>
						</li>
					))}
				</ol>
				<p className="mt-3 text-sm">
					<Badge variant="info" size="sm">
						From docs
					</Badge>{" "}
					<a
						href={COMPOSIO_AUTH_DOCS}
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary hover:underline"
					>
						Composio: managed vs custom auth
					</a>
				</p>
			</Section>

			<Section title="Sources">
				<ol className="space-y-1 text-sm">
					{g.sources.map((s) => (
						<li key={s.id} id={`source-${s.id}`} className="break-all">
							[{s.id}]{" "}
							<a href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
								{s.title}
							</a>
							{s.ok === false && <span className="text-warning-strong"> (unreachable when checked)</span>}
						</li>
					))}
					{g.sources.length === 0 && <li className="text-muted-foreground">No sources could be verified.</li>}
				</ol>
			</Section>

			<footer className="mt-12 text-muted-foreground text-xs">
				{origin === "library" ? "Library guide" : "Generated live"} on {g.meta.generatedAt.slice(0, 10)} by{" "}
				{g.meta.model}.{" "}
				{g.meta.verifiedAt
					? `Hand-verified on ${g.meta.verifiedAt.slice(0, 10)}.`
					: "Not hand-verified: check the cited sources before relying on it."}
			</footer>
		</article>
	);
}

function ComposioNote({ guide: g }: { guide: Guide }) {
	return g.composio.managed ? (
		<Alert variant="success" className="mt-6">
			<AlertTitle>You may not need your own OAuth app</AlertTitle>
			<AlertDescription>
				Composio runs a managed OAuth app for {toolkitList(g.composio.toolkits)}. Use this guide when you need your own
				app: your brand on the consent screen, scopes outside Composio's defaults, dedicated rate limits, or high
				volume.{" "}
				<a href={g.composio.source} target="_blank" rel="noopener noreferrer" className="underline">
					Managed apps list
				</a>{" "}
				(checked {g.composio.capturedAt}).
			</AlertDescription>
		</Alert>
	) : (
		<Alert variant="info" className="mt-6">
			<AlertTitle>You need your own OAuth app</AlertTitle>
			<AlertDescription>
				{g.app.name} was not in Composio's managed OAuth list when{" "}
				<a href={g.composio.source} target="_blank" rel="noopener noreferrer" className="underline">
					last checked
				</a>{" "}
				({g.composio.capturedAt}).
			</AlertDescription>
		</Alert>
	);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="mt-10">
			<h2 className="mb-4 font-semibold text-lg">{title}</h2>
			{children}
		</section>
	);
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div>
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-1 font-medium text-sm">{children}</dd>
		</div>
	);
}

function Split({ title, items, empty }: { title: string; items: string[]; empty: string }) {
	return (
		<div className="rounded-xl bg-card p-4">
			<h3 className="font-medium text-sm">{title}</h3>
			<ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
				{items.map((t) => (
					<li key={t}>{t}</li>
				))}
				{items.length === 0 && <li className="list-none text-muted-foreground">{empty}</li>}
			</ul>
		</div>
	);
}
