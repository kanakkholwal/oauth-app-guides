# OAuth app readiness guides

Look up a provider and get a shareable guide to creating its OAuth app and getting it approved: setup time, review wait, blockers, and which steps an agent can do and which need you. Apps not in the library are investigated live.

**Live:** https://oauth-app-guides.kanakkholwal-e69.workers.dev

## How it works

```
submit "Slack" or a docs URL -> D1 row + Cloudflare Workflow (share link works immediately)
  composio  : is there a Composio managed app? (dated snapshot of the managed OAuth list)
  discover  : Gemini proposes official docs URLs
  check     : server fetches each, follows same-site links to review/scope pages, keeps pages that load
  research  : Gemini reads only those pages (url_context); notes cite URLs or say NOT FOUND
  extract   : Gemini fills the guide schema citing numbered sources; zod validates
  enforce   : code strips citations to unread or dead pages and downgrades those claims to Uncertain
```

- `app/lib/guide.ts`: guide schema shared by the LLM, D1 and UI
- `app/lib/citations.ts`: evidence rules (the agent can never claim "tested")
- `app/.server/agent/`: Gemini calls, prompts, source checking
- `workers/generate-guide.ts`: the Workflow
- `data/library/*.json`: library guides (edited by hand after verification)
- `/ops`: library health (ready, hand-verified, uncertain share, failures)

## Setup

Needs Node 22.22+, pnpm, a Cloudflare account and a [Gemini API key](https://aistudio.google.com/apikey) (free tier works).

```sh
pnpm install
cp .dev.vars.example .dev.vars   # add GEMINI_API_KEY
pnpm db:migrate:local
pnpm library:seed:local
pnpm dev
```

Deploy: create a D1 database, put its id in `wrangler.jsonc`, then:

```sh
npx wrangler secret put GEMINI_API_KEY
pnpm db:migrate:remote && pnpm library:seed:remote
pnpm deploy
```

Checks: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.

## Key decisions

- **Start with "do you need your own app?"** Composio manages OAuth apps for 139 toolkits. Each guide says whether the provider is one, and when your own app is still worth it (branding, scopes, rate limits, volume).
- **Setup time and review wait are separate.** A single difficulty score hides "15 minutes, then 6 weeks". When docs state neither, the guide says "Not stated in docs".
- **Evidence is enforced in code.** Claims are "From docs [n]" or "Uncertain"; only a human can mark "Tested". Gaps are listed, not guessed.
- **Library chosen for spread:** GitHub (minutes), Slack (optional directory review), Google (restricted scope verification), LinkedIn (partner gate), Shopify (no managed app, app review).
- **One pipeline for library and live guides.** Library guides are generated, then corrected by hand in `data/library/*.json`. See [VERIFICATION.md](VERIFICATION.md).
- **Gemini free tier, no search grounding.** Grounding returned quota errors on every model for my key, so the model proposes docs URLs and the server checks them before the model reads them.

## Verified vs uncertain

- **Checked:** typecheck, 30 unit tests, build; live generation of an app outside the library (Asana) on the deployed site.
- **Not yet hand-verified:** none of the guide content has been checked against a real OAuth app attempt. Library guides are agent-generated from docs and labeled that way in the UI.
- **Known gaps in generated guides:** setup times are never stated by docs; Google's guide does not mention the security assessment for restricted scopes; Slack's guide leaves directory review as "Not stated in docs".

## Limits

- Discovery relies on the model knowing a provider's docs URLs. For obscure apps the guide may be mostly "Not found"; submit the docs URL instead of the name.
- Free-tier Gemini returns 503/429 under load; the Workflow retries and falls back across two models, so a live guide can take 1 to 10 minutes.
- Review times are what docs state, not measured waits.
- The Composio managed list is a snapshot dated in `app/data/composio-managed.json`.
- Guides do not refresh automatically when docs change. 5 new guides per minute per IP, no auth.
