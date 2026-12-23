# NightShift

AI agents test your software and sort incidents at night. In the morning, a person decides what to do. No agent pushes or deploys.

NightShift builds on SpecDrift, the requirement checker that this README describes further down.

## What the agents do

**Night loop** (`npm run night`) works through a queue of repositories:

1. The analyst writes a check for each written requirement.
2. Each check runs in a Docker sandbox with no network.
3. The skeptic examines each failure, because the check can be wrong. A disputed failure goes to a person.
4. The triage agent suggests what to look at first.
5. With `--rounds`, the explorer proposes new edge cases for the next round.

**Incident team** (`npm run shift`) handles mock alerts, user reports and a code push for a demo shop. Details are in [Night shift incident team](#night-shift-incident-team).

Agents run on the Omega runtime and call models through the Tirion CLI with tools disabled. Omega also orders the steps of each night job. Each finished step is saved in SQLite. SonarQube Cloud is the quality gate on this code. The agents do not call it.

## Run the night loop

You need Node 24, a running Docker engine, a signed-in GitHub CLI (`gh auth login`) and a signed-in Tirion CLI.

```sh
npm ci
docker pull node:24-alpine
echo '{"repo":"devzshrc/docks-nightshift","ref":"main","requirements":"night-requirements.md"}' > night-queue.jsonl
npm run night -- --rounds --pause 600 --hours 7
```

To use a Claude subscription, set `TIRION_BUILD_PROVIDER_PROFILE=claude_code` first.

The report is in `runs/morning-report.md`, and the log is in `runs/night.jsonl`.

| Option | Meaning |
|---|---|
| `--hours N` | Stop after N hours (default 8) |
| `--rounds` | Explore new edge cases in rounds |
| `--pause N` | Seconds of rest between rounds (default 600) |
| `--state DIR` | Folder for saved steps (default `.specdrift/night`) |
| `--model echo` | No model calls. Use it only to test the setup |

At a model usage limit, the loop waits and tries again.

## Pull the plug

Kill the process during a trial, then run the same command again:

```sh
pkill -9 -f "specdrift/night.js"
npm run night -- --rounds --pause 600 --hours 7
```

The log shows `job resumed`. Finished steps do not run again. A step that was in progress runs again.

# SpecDrift

Compare an approved Markdown requirement with two versions of a synthetic workspace app. Inspect the real Chromium export and verify a proposed policy change separately.

## Local web app

After installing the dependencies, Chromium and Docker image below, run `npm run web`. Open http://127.0.0.1:4173/#setup and keep the server running. Use the exact address for local origin checks.

Review the synthetic requirements and approve the checks. Tirion repair is optional and uses your account. A closed browser does not stop the worker. Use Stop and Resume in the monitor to exercise checkpoint recovery. Open the report for the evidence and candidate patch. The app keeps local project inputs in .specdrift/web. Select Workspace sample to run the original demo.

Run `node web/smoke.mjs` with the server idle to test a real stop and resume with no repair request. This creates a sample run.

## Assign work from a report

Open a completed run and choose **Open report**. Select **Assign** beside a suggested follow-up, or **Assign task** for a custom task. Edit the description, choose a category, and type a name or select a previous assignee. Create separate tasks for different owners on the same finding. Suggestions use local rules and can be changed.

Open **Tasks** to filter across runs by member, category or status. Use **Edit** to reassign a task or mark it in progress or done. The run link returns to the original requirement. Task status does not change verification results.

The server saves assignments in `.specdrift/web/tasks.json` on this machine. Names are local labels. No invitations, notifications or remote tickets are sent. Standalone HTML exports omit workspace tasks.

## GitHub verification

Sign in with `gh auth login`. Use `npm run web` and open http://127.0.0.1:4173/#setup. Paste a GitHub.com URL or owner/repo. Select a branch, tag or SHA and an optional baseline. Each ref resolves to a specific commit. Only test authorized repositories. Snapshots stay locally under .specdrift/web until removed.

Select a trusted local Linux Docker image with /bin/sh and all required tools. Pull it first, for example `docker pull python:3.12-alpine`. The worker copies each read-only source snapshot into a temporary workspace. The runner disables network access. Submodule contents, links, original executable bits and Git LFS downloads are unsupported. Limits include 32 MiB compressed, 100 MiB expanded, 16 MiB per file and 15,000 archive entries.

Import plain text or Markdown (32,000 characters, 500 nonempty lines). Put one obligation on each line. Headings and unchecked lines count as untested. Opting in sends the PRD and selected source excerpts to Tirion. Sensitive-file filtering is best effort. Use manual checks for confidential projects.

Review each shell check before approval. Each runs twice per build using /bin/sh -e with a 45 second timeout and 512 MiB memory. Print SD_PASS on the final line with exit 0 or SD_FAIL with exit 42. Other results are blocked. Checks can print diagnostics into reports. Do not include secrets. Only use trusted code and scripts. This adapter relies on check output and cannot independently validate a misleading script.

For example, test the requirement “Accept numeric strings” against jonschlinkert/is-number in node:24-alpine.

```sh
node -e "const ok=require('./')('42'); console.log(ok?'SD_PASS':'SD_FAIL'); process.exitCode=ok?0:42"
```

Run `node web/github-smoke.mjs` with the server idle for an online test with two revisions. The GitHub profile supports checks and reports only. Automated fixes remain limited to the sample.

## Run the pilot

Use Node 24, npm and a running Docker engine. Run these commands from the repository root.

```sh
npm ci
npx playwright install chromium
docker pull node:24-alpine
npm test
npm run specdrift -- plan
```

Review approved.md locally. Mark the first checkbox with [x]. The optional second checkbox permits one model call through your authenticated Tirion CLI with the synthetic policy and failure. Keep that checkbox empty for offline testing. Use a new --plan path for another approval.

```sh
npm run specdrift -- start
```

Replace RUN_ID below with the printed identifier. Stop the worker with Ctrl+C during a trial to test recovery.

```sh
npm run specdrift -- resume --run RUN_ID
npm run specdrift -- replay --run RUN_ID --scenario R-07-existing-member
npm run specdrift -- report --run RUN_ID
```

Open runs/RUN_ID/index.html. Expand the existing member evidence and compare the first screenshots. The current build deliberately preserves a stale Pro permission. A valid candidate must keep unrelated Pro export working. Hold remains the correct verdict for the original build.

Omega dispatches the plan, baseline, current, investigation, repair, verification and reporting steps. SQLite stores private checkpoints in .specdrift/. Keep that directory for replay. Inspect runs/RUN_ID/events.jsonl for timing. Only share reviewed synthetic evidence.

## Boundaries

The pilot uses fixed local fixture versions and approved adapters for R-03 and R-07. R-05 asks for clarification. It does not infer arbitrary app controls from prose. Only use synthetic data. The browser and local controller run on the host. Docker isolates the sample service. The repair adapter only accepts one policy expression. No remote change is applied.

Tirion implemented the core workflow, fixture, runner and repair checks. Codex helped with planning, setup, the offline viewer, debugging and integration tests. The main SonarQube gate covers the worker, not the candidate. The `specdrift` pilot described above is not a six-hour qualification run. The night loop logs are listed under Run logs.

## AI tools

Tirion is the main build tool. It wrote the night loop, the skeptic review, the incident team and the Sonar fixes. We also used Codex and Claude Code. Claude Code helped with planning, task descriptions, verification runs, git, a small part of this README and the copy of the run logs.

## Run logs

Two unattended night loops ran on 23 December 2026 (times in IST):

| Folder | Code | From | To |
|---|---|---|---|
| `runs/2026-12-23-run-1/` | night loop | about 02:24 | 09:19 |
| `runs/2026-12-23-run-2/` | night loop with skeptic | 02:46 | 10:00 |

Each `night.jsonl` has a timestamp on every line. The log of run 1 also has earlier short test runs. The log of run 2 starts with one incident team run.

A reported failure can be a wrong check and not a code bug. In run 2, the R-07 failure looks like a wrong check, although the skeptic confirmed it. A person must read each result before they act.

## Night shift incident team

`npm run shift` extends the night loop into an incident-handling team for the demo shop in `examples/shop/` (no dependencies, three seeded bugs: a wrong checkout total with a discount code, a slow product search, a checkout button hidden on narrow screens; `examples/shop/changes/` holds a pending change to `db/schema.sql`).

```sh
docker pull node:24-alpine
npm run shift                          # scripted demo model, Docker sandbox
npm run shift -- --model tirion        # real agents through the Tirion CLI
open runs/morning-dashboard.html
```

Flow, per event from `examples/shop-events.mock.jsonl` (all mock data: alerts, user reports, a code push):

1. Plain code orders events by impact tier (data loss and checkout failures first, layout last), then severity, then affected users.
2. The orchestrator agent labels each event `ui`, `sde`, `se` or `database` and rates difficulty. Event text is quoted as JSON data, never instructions. Doubt, an unreadable reply or a database label goes to a person; so does any push that touches a schema file, whatever the model says.
3. The testing agent writes a check that must fail twice on the current copy. No failing check goes to a person.
4. The UI, SDE or SE specialist proposes a patch: first try at medium effort, one retry at high effort, then a person. It cannot edit `checks/`, tests or schema files; such a patch is thrown away.
5. The comparator (plain code) runs the new check and the existing `checks/*` twice each in the Docker sandbox (`--network=none`, read-only) on the current and the patched copy. Verified means the failing check now passes and no other check got worse.
6. `runs/morning-dashboard.html` is static HTML, untrusted text escaped, with one decision card per event: what happened, affected users, which bot, both comparator results, the patch and the command to apply it (`git apply --directory=examples/shop runs/team/patches/<id>.patch`).

Patches are applied only to throw-away copies under `.specdrift/web/`. The team never changes the target, pushes or deploys; a person applies a verified patch. Every step is checkpointed in `.specdrift/team/` (rerun the same command after a kill to resume) and logged with a timestamp to `runs/night.jsonl`. Options: `--events`, `--target`, `--state`, `--out`, `--image`, `--model demo|tirion|echo`. The demo model is a script, not a model; `echo` sends every event to a person. Tests (`npm test`) use the same script with a local shell instead of Docker.

Limits: priority keywords in report text can only move an event within the fixed order; a `category` field on the event is used first. `sde` means application logic, `se` performance and system behaviour.

## Original Omega starter

# Docks Nightshift

This is an Omega starter for testing pull request combinations. Merge simulation is still under development.

Run `npm ci` with Node 24. Run `npm start` for the offline example.
Run `npm run live` for a live Omega request through an authenticated Tirion CLI with tools disabled. This uses your model account.
Run `npm run typecheck` to check TypeScript.

[SonarQube Cloud](https://sonarcloud.io/summary/overall?id=devzshrc_docks-nightshift&branch=main) automatically analyzes pushes. The manual GitHub Actions scanner is for CI migration only. Disable automatic analysis before running it. Keep tokens out of Git.

Codex configured the Omega starter, Tirion adapter and scanner. Tirion handled the live model test.

## Generated Omega guide

# Docks Nightshift

Generated by `omega init`.

Run it: `npm install && omega dev` (`omega dev` opens Studio in your browser, or prints a link to open).

## Install

```bash
npm install
```



## Run

```bash
npm install
npm start
npm run typecheck
omega validate --spec omega.agent.json --json
omega workflow validate omega.workflow.json --json
```

`omega run` executes the spec against the declarations in `omega.capabilities.json`; `npm start`
runs the same agent through the SDK with the real implementations in `tools.ts`. Replace a stub in
`tools.ts` and delete its entry from `omega.capabilities.json` to move a capability from declared
to implemented.

Model id: `echo`.

## What Was Created

- `omega.agent.json`: portable agent spec for `docks-nightshift`.
- `omega.capabilities.json`: declares the tools and skills the spec references, so `omega run` can execute this project. The tools are stubs; they return a receipt marked `stubbed` and never do real work.
- `omega.workflow.json`: executable workflow graph.
- `omega.blueprint.json`: visual Builder graph.
- `omega.eval.json`: first deterministic eval suite.
- `omega.simulation.json`: first operator rehearsal.
- `.omega/first-run.json`: generated first-run proof posture for the model credential and the sandbox.
- `.omega/first-run-evidence.json`: local evidence packet for credential availability and trace/eval/simulation/release receipt refs.
- `.omega/framework/docks-nightshift/omega.framework.json`: portable framework bundle with release command plan.
- `quickstart.ts`: runnable local app entrypoint.
- `tools.ts`: generated tool stubs with evidence and approval annotations.
- `skills.ts`: generated skill manifests for every skill the spec declares.
- `scripts/check-scaffold.ts`: release guard that fails while generated tool stubs remain.

The scaffold is generated from the brief, so tools, skills, memory policy, approval flow, sandbox posture, tool contracts, and first proof cases are already shaped around the intended job.

## Release

Needed only before you deploy, not to try the agent. Check what is still missing:

```bash
omega first-run status --json
omega framework check .omega/framework/docks-nightshift/omega.framework.json --json
omega framework commands .omega/framework/docks-nightshift/omega.framework.json --script
```

After a workflow run, an eval and a simulation, record their ids. Replace `trace_id`, `eval_id`, `simulation_id` and `release_id` with yours; never pass a credential as an id:

```bash
omega first-run evidence --workflow-run trace_id --eval-result eval_id --simulation-result simulation_id --release release_id --json
```

`omega first-run status` lists each deploy check and what is still missing.

## First Run Posture

Score: 82%

- Model Credential: ready. Set the model secret before switching from the echo model to a hosted one.
- Sandbox Posture: ready. Review network, command allowlist, and secret refs before enabling external tools. A local sandbox's shell commands can read files outside the workspace: only macOS shell confinement denies the home directory's credential stores (~/.ssh, ~/.aws, ~/.gnupg, ~/.config/gcloud, ~/.kube, ~/.docker/config.json, ~/.netrc, ~/.git-credentials, ~/.config/gh, ~/.npmrc, ~/.pypirc, ~/.cargo/credentials, ~/.cargo/credentials.toml, ~/.azure, ~/.terraform.d, ~/.config/op, ~/Library/Keychains, ~/.omega, ~/.config/omega, ~/.codex/auth.json, ~/.claude/.credentials.json, ~/.config/anthropic, ~/.config/openai, ~/.vault-token, ~/.pgpass, ~/.config/configstore).
- Trace Path: ready. Run the workflow with streaming enabled and keep the emitted run id for review.
- Proof Gates: needs_review. Run eval, simulation, and workflow checks before release promotion.
- Release Packet: needs_review. Create a development release only after first-run evidence is captured and .omega/framework/docks-nightshift/omega.framework.json passes.

## Lifecycle Workplan

- Create: ready. Spec and workflow validate without blocking first-run issues
- Connect: ready. Credentials, sandbox, and capability authority are reviewable
- Prove: needs_review. Proof receipts exist or carry reviewed disposition
- Operate: ready. Workflow/run trace receipt exists
- Learn: ready. Learning signals remain supervised or explicitly disabled
- Ship: needs_review. Development release record exists and production promotion remains gated
