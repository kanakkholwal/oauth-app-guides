import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { listGuides } from "~/.server/db";
import { Badge } from "~/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import type { Route } from "./+types/ops";

export function meta() {
	return [{ title: "Library health" }];
}

// Decision (product): the role is measured on supply and its health, so this page shows
// coverage and trust (verified, uncertain share, failures), not usage.
export async function loader() {
	const guides = await listGuides(env.DB);
	const ready = guides.filter((g) => g.status === "ready");
	const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
	return {
		guides,
		stats: {
			ready: ready.length,
			verified: ready.filter((g) => g.verified_at).length,
			failed: guides.filter((g) => g.status === "failed").length,
			uncertain: avg(ready.map((g) => g.uncertain_share ?? 1)),
		},
	};
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function Ops({ loaderData: { guides, stats } }: Route.ComponentProps) {
	return (
		<main className="mx-auto max-w-5xl px-5 py-12">
			<Link to="/" className="text-muted-foreground text-sm hover:text-foreground">
				← All guides
			</Link>
			<h1 className="mt-6 font-semibold text-2xl">Library health</h1>

			<dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
				<Stat label="Guides ready" value={String(stats.ready)} />
				<Stat label="Hand-verified" value={`${stats.verified} / ${stats.ready}`} />
				<Stat label="Avg uncertain claims" value={pct(stats.uncertain)} />
				<Stat label="Failed runs" value={String(stats.failed)} />
			</dl>

			<Table className="mt-8">
				<TableHeader>
					<TableRow>
						<TableHead>App</TableHead>
						<TableHead>Origin</TableHead>
						<TableHead>Status</TableHead>
						<TableHead>Difficulty</TableHead>
						<TableHead className="text-right">Uncertain</TableHead>
						<TableHead>Verified</TableHead>
						<TableHead>Updated</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{guides.map((g) => (
						<TableRow key={g.slug}>
							<TableCell>
								<Link to={`/guides/${g.slug}`} className="font-medium hover:underline">
									{g.name}
								</Link>
							</TableCell>
							<TableCell>{g.origin}</TableCell>
							<TableCell>
								<Badge variant={g.status === "failed" ? "destructive" : g.status === "ready" ? "success" : "secondary"}>
									{g.status}
								</Badge>
							</TableCell>
							<TableCell>{g.difficulty ?? "-"}</TableCell>
							<TableCell className="text-right tabular-nums">
								{g.uncertain_share == null ? "-" : pct(g.uncertain_share)}
							</TableCell>
							<TableCell>{g.verified_at?.slice(0, 10) ?? "-"}</TableCell>
							<TableCell className="tabular-nums">{g.updated_at.slice(0, 10)}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</main>
	);
}

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-xl bg-card p-4">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-1 font-semibold text-xl tabular-nums">{value}</dd>
		</div>
	);
}
