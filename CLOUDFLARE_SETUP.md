# Cloudflare Agent Setup

Performed December 7, 2026 following [Cloudflare's official Codex instructions](https://developers.cloudflare.com/agent-setup/prompt.md).

- Installed all 24 Cloudflare skills with `npx -y skills add cloudflare/skills --skill '*' --yes --global` into the user's `.agents/skills/` directory. These are user-level tools, not website dependencies.
- Backed up the user-level Codex configuration before registering the `cloudflare` MCP server at `https://mcp.cloudflare.com/mcp`.
- Completed `codex mcp add cloudflare --url https://mcp.cloudflare.com/mcp` and `codex mcp login cloudflare`; the CLI reported successful OAuth login.
- Refreshed Wrangler authorization with the Worker/custom-domain scopes required for this repository. No provider API keys were uploaded by the agent.
- Retained project-local Wrangler. The optional beta `cf` CLI was not installed because this project uses Wrangler configuration.

Restart Codex if the MCP server is not visible in the current chat. Installed skills can be discovered on subsequent turns.

The installer reported third-party automated risk warnings for several skills, including a critical heuristic warning on `turnstile-spin`. Installation is not a security certification. No Turnstile wizard or unrelated skill scripts were executed for this deployment. Review skills before executing their scripts with credential access.

This report contains no OAuth tokens or API keys. Agent setup is separate from deployment; see RELEASE_VERIFICATION.md for website evidence.
