# Agent Skills for VoltYatra (VS Code / GitHub Copilot)

Install into the VoltYatra project root, not globally. The open-agent-skills CLI currently requires Node.js 22.20 or later. Prefer a supported Node 24 LTS installer, then close and reopen CMD and check `node -v`.

## Taste Skill

The Taste repository includes different skills for different page types. VoltYatra is an existing multi-page product dashboard, not a single landing page. Prefer the repo's `redesign-existing-projects` skill for the existing application; use `design-taste-frontend` narrowly for the Garage / Discover showroom page only.

```cmd
npx skills@latest add https://github.com/Leonxlnx/taste-skill --skill redesign-existing-projects --agent github-copilot
```

Optional showroom-only skill:

```cmd
npx skills@latest add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend --agent github-copilot
```

The repository labels `design-taste-frontend` v2 as experimental and describes it as a landing-page / portfolio redesign skill, not a dashboard or multi-step product UI skill. Do not apply its landing-page rules indiscriminately to the planner, data tables or Command Centre.

## Emil Kowalski design / animation skills

```cmd
npx skills@latest add emilkowalski/skills --agent github-copilot
```

For VoltYatra, the most relevant skills are:
- `emil-design-eng` — design and motion guidance
- `animate` — implement a specific purposeful animation
- `review-animations` — critique existing motion
- `animation-performance` — identify expensive or janky animations
- `fix-layout-shift` — check layout stability
- `break-ui` — test empty, long, narrow and unusual data cases

Install only the skills you will use. Do not let a design skill introduce a second app shell, replace FastAPI endpoints, invent station data, or rewrite the vehicle catalogue.

## Security rule

A previous installation attempt in this project displayed a **critical** security warning for the Taste Skill and was correctly cancelled. The current public skill listing shows security-audit badges, but that does not prove that a fresh local install is safe or that the previously flagged files have changed. Run the current installer / scanner and inspect its report. If it again reports critical findings (malicious files, blacklisted URLs, shell execution or prompt-injection exposure), cancel the installation; do not use force, ignore, or bypass flags. Keep `AGENTS.md` as the project's own design and engineering instructions.

## Use in the agent

After a skill has passed review and been installed, ask Copilot to:
1. Read `AGENTS.md`, `CODEBASE_AUDIT.md`, `README.md`, the affected React component and its FastAPI route before editing.
2. State a short audit plan and the existing behaviour it will preserve.
3. Make one focused change at a time.
4. Run backend tests and frontend production build.
5. Report exact changed files, test results and known limitations.
