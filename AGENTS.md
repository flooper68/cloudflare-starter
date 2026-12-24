# Cloudflare Starter: agent entry point

Before you change anything, read [how a change is made here](docs/processes/development.md) and [what is special about this repository](docs/processes/project.md).

[Documentation index](docs/README.md) — routes to project context, architecture, development and review processes, setup guides, and agent skills.

[Working with agents](docs/README.md#working-with-agents) — routes to the agentic workflow (orchestrator, implementer and reviewer roles, briefs, what needs the owner's yes) and the catalogue of skills and subagents in `.claude/`.

Adding a product feature or replacing Notes: follow the [add-feature skill](.claude/skills/add-feature/SKILL.md).

Recording a release or product walkthrough: follow the [walkthrough-video skill](.claude/skills/walkthrough-video/SKILL.md).

Starting a new app from this template (the start prompt in the README): follow the `start-project` skill, [.claude/skills/start-project/SKILL.md](.claude/skills/start-project/SKILL.md).

Never credit an AI agent as author or co-author: no `Co-Authored-By` trailers and no "Generated with …" lines in commits, pull requests or code. The person who asked for the work is the author ([policy](docs/processes/git.md#authorship)).

Maintaining this template for its owner: plans and current state are in the owner's private wiki, [Brain](https://brain.flooper.me), project `cloudflare-starter`. Publish changes to its pages directly, and leave a draft only when the owner asks for one. Read the current revision first and save with its revision ID. Publishing there makes nothing public. An app made from this template does not use Brain; remove this paragraph there.
