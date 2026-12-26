# Agent kit

Steering and skills that let an AI agent describe a system in Topologue and draw it, without inventing anything. The full guide is on the docs site: `docs/guides/ai-agents.md`.

| File | What it is |
| --- | --- |
| `steering.md` | Standing rules: always on, short. |
| `skills/scan-repository/SKILL.md` | The steps to read a codebase and draft a workspace from the evidence, marking what was inferred. |
| `skills/draw-architecture/SKILL.md` | The steps to describe a system and export pictures. |
| `skills/check-architecture/SKILL.md` | The steps to check a workspace and committed diagrams. |
| `skills/write-architecture-docs/SKILL.md` | The steps to write plain, human architecture docs from the workspace and the code, with every claim traced to evidence. |
| `skills/import-bills/SKILL.md` | The steps to read a software, hardware or cryptographic bill of materials with `topo import`, join it to a workspace and write the rules that check it. |
| `skills/review-compliance/SKILL.md` | The steps to read the Compliance picture, explain each red and amber with its evidence, and propose the smallest fix. |

The easy way is `topo agent install`, which writes these files where GitHub Copilot, Claude Code, Cursor, Kiro, Windsurf, Cline, Gemini and any tool that reads `AGENTS.md` expect them. To do it by hand, copy `steering.md` into the instruction file your agent reads, and copy the `skills` folder to where your agent looks for skills. Each skill is one Markdown file with a name and a description at the top, so most agents can read it as it is.
