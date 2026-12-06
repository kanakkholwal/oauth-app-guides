import type { Guide } from "./guide";

export const COMPOSIO_AUTH_DOCS = "https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app";

// Decision (product): the last mile into Composio is the same for every provider, so it is written
// in code from Composio's docs instead of asking the LLM to rediscover it per app.
export function composioConnectSteps(g: Guide): { title: string; detail: string }[] {
	const toolkit = (g.composio.toolkits[0] ?? g.app.name).toLowerCase().replace(/[^a-z0-9_]/g, "");
	return [
		{
			title: "Create an auth config in Composio",
			detail: `In the Composio dashboard click Create, select the ${g.app.name} toolkit and choose OAuth2.`,
		},
		{
			title: "Copy Composio's redirect URI into your provider app",
			detail: "The dashboard shows the redirect URI. Add it to your app's callback or redirect URL list.",
		},
		{
			title: "Paste your client ID and secret",
			detail: "Enter the Client ID and Client Secret, click Create Auth Config and copy the ID (ac_...).",
		},
		{
			title: "Use it in your session",
			detail: `Pass it keyed by toolkit, e.g. auth_configs={"${toolkit}": "ac_..."}. Toolkits you leave out keep using Composio managed auth.`,
		},
	];
}
