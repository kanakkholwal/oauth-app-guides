import { index, type RouteConfig, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("guides/:slug", "routes/guide.tsx"),
	route("guides/:slug/guide.md", "routes/guide-markdown.ts"),
	route("ops", "routes/ops.tsx"),
] satisfies RouteConfig;
