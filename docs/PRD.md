# Docks Nightshift
## Product requirements document

Draft 1 · 20 December 2026 · Two-person hackathon release

**Product decision** — Build a local worker that tests open GitHub pull requests together. Give maintainers a morning report with a tested merge sequence, evidence for each hold, and proposed fixes for review.

**Primary question** — Which changes can I merge together this morning, and what evidence supports that decision?

**Release boundary** — One authorized repository per run, one base branch, one supported test environment, and read-only GitHub access. The worker can run without the Docks website. A report that opens locally is the first interface. The existing Docks inbox can link to that report later.

This document describes proposed behavior. The [starter](https://github.com/devzshrc/docks-nightshift) currently includes an Omega example, a text-only Tirion integration, and SonarQube configuration. The live example disables tools. It cannot edit a checkout. The team still needs to implement and verify the workflow below.

## 1. User problem and product value

A maintainer has several green pull requests at the end of the day. Each developer tested against the same base. Two changes can merge cleanly in Git and still break a shared behavior. The maintainer must reproduce the failure, identify which changes interact, and explain the delay to both authors.

Nightshift performs that investigation before the maintainer starts work. Its most valuable output is a reproducible counterexample. The morning report must also show where the evidence ends.

| User | Decision | Evidence required |
|---|---|---|
| Maintainer | Which PR should I merge first? | A passing test run for each cumulative step |
| PR author | Why did you hold my change? | Exact revisions, failing assertion, reproduction steps and patch if available |
| Team lead | Can I trust the overnight run? | Completed checks, gaps, retries, costs, failures and recovery history |

### Worked example

A sample checkout service charges a delivery fee. The base returns 500 cents. PR #12 grants free delivery to members. PR #18 adds an invoice formatter that treats zero as a missing fee. Each PR passes against the base. The combined checkout charges members 500 cents on the invoice.

The fixture must include a test in #12 that checks the member invoice total through the public checkout API. The formatter in #18 must affect that path. Keep changes in separate files so Git can combine them cleanly.

| Trial | Expected observation | Meaning |
|---|---|---|
| Base | Existing checkout tests pass | Baseline is usable |
| Base + #12 | Member invoice shows zero | Membership change works alone |
| Base + #18 | Normal invoice shows 500 | Formatter works alone |
| Base + #12 + #18 | Member invoice shows 500 on two fresh attempts | Reproducible interaction |
| Combined changes + candidate fix | Member invoice shows zero and full suite passes | Candidate passes local checks |

Example recommendation — “Merge #12 first. Hold #18 with #12. The invoice changes a zero delivery fee to 500 cents. Review the attached patch.” This assumes #12 has higher queue priority. The evidence identifies an interaction, not an author at fault.

## 2. Scope and priorities

| Priority | Deliverable | Completion rule |
|---|---|---|
| P0 | Snapshot and isolated execution | Run a real authorized sample repo at fixed revisions without changing the user's checkout |
| P0 | Baseline, individual and combined tests | Detect the example above and distinguish a Git conflict from a failing test |
| P0 | Omega coordination and recovery | Restart mid-job without repeating completed trials or losing evidence |
| P0 | Diagnosis and Tirion repair | Produce a reviewable candidate for the controlled example and retest it independently |
| P0 | Merge plan | Show only a sequence whose cumulative steps passed |
| P0 | Morning report and logs | Open locally, inspect failures and reproduce them without model access |
| P0 | Submission evidence | Complete an uninterrupted six-hour run, separate recovery demo and passing main quality gate |
| P1 | Docks inbox integration | Show last run, affected PRs and report link in the existing product |
| P1 | Candidate-specific SonarQube analysis | Bind the result to the exact candidate revision in an authorized analysis project |
| P2 | Historical regression analysis | Replay a past bug test against new changes after the core release |

**Excluded from this release** — Automatic merges, GitHub comments, public patch uploads, production credentials, cross-repository dependencies, unrestricted fork execution, billing, review-memory training and exhaustive permutations. Do not claim to identify every possible interaction.

**Cut order** — Drop the hosted UI, historical analysis and optional visualizations first. Preserve reproducible evidence, isolation, recovery and the unattended run.

## 3. Experience from evening to morning

### 3.1 Start a run

1. Select an authorized repository, base branch and approved test profile.
2. Preview eligible PRs, excluded PRs and reasons.
3. Choose the maximum number of PRs, time limit, repair budget and execution limit.
4. Review the estimated workload and environment checks.
5. Start the run. Show the run ID, snapshot time, log location and report path.

The CLI is the required entry point. A future Docks button can call the same operation. The following commands are proposed interfaces.

```sh
npm run nightshift -- plan --config nightshift.json
npm run nightshift -- start --config nightshift.json
npm run nightshift -- status --run RUN_ID
npm run nightshift -- resume --run RUN_ID
npm run nightshift -- report --run RUN_ID
```

Planning must have no GitHub write effects. If preflight fails, print the exact missing dependency and corrective action. Do not start the qualification clock.

### 3.2 Observe progress

Show elapsed time, current agent, active trial, completed and pending counts, last durable checkpoint and remaining budget. Separate test failures from runner failures. Display a read-only timeline from the event log. The worker must continue if the viewer closes.

### 3.3 Read the morning report

Put the decision first. Show these sections in order.

1. **Run health** — Complete, partial, blocked or stale. Show repository, branch, revisions, elapsed time and last refresh.
2. **Merge sequence** — List PRs in tested order. Link every prefix to the matching test result.
3. **Hold for review** — Explain conflicts, confirmed interactions, individual failures and uncertain results.
4. **Candidate fixes** — Show diff, before and after tests, verification status and remaining human action.
5. **Coverage of the queue** — Show selected, tested, skipped, stale and untested combinations with denominators.
6. **Audit trail** — Include the environment, command, exit status, timings, recovery events and sanitized log references.

Example report copy, using fictional data:

> **Merge #12, then #21. Hold #18.**  
> Both recommended steps passed the checkout suite. Adding #18 to #12 reproduced a 500-cent overcharge twice.  
> **Coverage** — 3 of 3 individual checks. 2 of 3 pairs tested. #18 with #21 remains untested.  
> **Fix** — A local patch passed the checkout suite. Candidate SonarQube status is unknown. Review required.

Use text labels alongside colors. Support keyboard navigation and narrow screens. Escape repository text, logs and diff content. Avoid remote scripts and raw HTML from PRs. A reader must be able to identify the first action within 30 seconds.

## 4. Functional requirements

### FR-01 · Snapshot and eligibility

- Read open PRs from GitHub with pagination. Record repository ID, base branch and SHA, PR numbers, head SHAs, titles, draft status and changed files.
- Default to open, non-draft PRs from the same authorized repository that target the selected branch. Record every exclusion.
- Pin each revision before testing. Verify fetched objects against the snapshot. Never substitute a newer branch tip silently.
- Recheck base and heads before publishing. Mark changed, closed or unavailable PRs stale. Invalidate any dependent recommendation. If the base moves, invalidate the entire sequence.
- Show the last successful freshness check. A failed refresh leaves freshness unknown. Require a fresh check before acting on an old report.

### FR-02 · Test environment

Use a team-owned Node.js sample application with a locked dependency set and deterministic integration suite. Start with Node 24 and one trusted test profile. The shell profile must come from the operator, never from PR instructions.

- Create disposable workspaces from the pinned base. Apply changes using a documented merge strategy. Retain merge order and resulting tree IDs.
- Run code in a disposable container or equivalent isolated VM. Provide no host credentials, Docker socket, home directory or writable host checkout.
- Prepare dependencies through a trusted build step. Disable network access during tests. Treat changed install scripts and lockfiles as unsupported until reviewed.
- Apply CPU, memory, process, output and time limits. Clean up after success, timeout or restart. Fail closed if isolation is unavailable.
- Preserve the developer's branch, uncommitted files and remotes. Never push or merge changes on GitHub.

### FR-03 · Trial scheduling

1. Run the base suite. If it fails, stop comparison and report the baseline blocker.
2. Run each eligible PR independently against that base. Hold any that fail, conflict or lack conclusive evidence.
3. Generate unordered pairs from individually passing PRs. Prioritize shared modules, shared tests and overlapping paths. Use PR number as the final tie-breaker.
4. Run each selected pair in a deterministic order. Record the actual order. Test the reverse order only when useful and within budget.
5. Reproduce unexpected failures in a clean environment. Hand confirmed failures to diagnosis.
6. Reserve capacity for cumulative sequence tests and final reporting. List missing trials explicitly.

For N individually passing PRs, the maximum number of unordered pairs is N × (N − 1) / 2. Twenty PRs give 190 pairs. This count does not guarantee six hours of work. Concurrency, caching, early conflicts and test duration affect elapsed time.

### FR-04 · Classify results

| Result | Required evidence | User action |
|---|---|---|
| Passed in tested order | Clean merge and successful approved test suite | Inspect the tested sequence |
| Base failure | Base fails before any PR is applied | Repair the baseline |
| Individual failure | Base passes and one PR fails independently | Review that PR |
| Git conflict | Git cannot combine the selected revisions | Resolve the listed files |
| Confirmed interaction | Base and singles pass, combined suite fails twice with the same assertion | Hold the combination |
| Inconsistent | Clean attempts disagree or fail for different reasons | Investigate test stability |
| Infrastructure error | Missing runner, timeout, dependency failure or invalid test output | Restore the environment |
| Untested or stale | Missing evidence or changed revision | Run again |

A skipped suite, zero discovered tests or missing test results cannot count as a pass. Every failure explanation must cite a test, conflict or log entry. Label model explanations as hypotheses until a verification run supports them.

### FR-05 · Diagnose and repair

- Provide Tirion with the smallest relevant diff, failing assertion and sanitized reproduction context. Keep secrets and unrelated source out of the prompt.
- Request a bounded patch. Apply it only to a disposable copy. Reject changes to tests, CI, quality rules, dependencies or unrelated files in the first release.
- Rerun the original failure and the complete approved suite. Verify that tests still execute and the failing assertion remains present.
- Allow one repair attempt per confirmed failure by default. If generation fails or checks fail, preserve the original evidence and proceed.
- Keep original and patched results separate. Never include a patched result in the sequence for unchanged PR heads.
- Report candidate analysis as passed, failed or unavailable. Only show a SonarQube pass when the scan identifies that candidate. The Nightshift project's main gate covers the worker itself.

### FR-06 · Construct a tested merge sequence

Use an explainable greedy policy. Start with the oldest eligible PR unless the maintainer supplied a priority. Break ties by PR number. Add the next candidate to the last passing combined tree and run the complete suite. Accept the candidate only if that step passes. Otherwise hold it and continue from the last passing tree.

Reuse a prior trial only when the exact ordered revisions, environment and test profile match. Stop at the budget limit. Label remaining candidates untested. A passing pair matrix cannot establish that three PRs work together. Do not promise an optimal sequence.

### FR-07 · Recovery and bounded operation

- Persist the plan before execution. Give each trial a stable key derived from repository, base, ordered heads, candidate patch digest, environment and test profile.
- Persist completed results and artifact references atomically. Use a local SQLite database or equivalent transactional store. Keep state outside the disposable workspace.
- Permit one active worker per run. On restart, verify the configuration and recover abandoned work. Resume pending work and retry interrupted trials only.
- Store repair output before verification. Reuse saved patches after a crash. A crash during an external call can require another call. Record that uncertainty and enforce the attempt limit.
- Stop scheduling when the time or cost limit is reached. Write a partial report. Continue with independent work after a recoverable failure.
- Never wait for human input during an unattended run. Record a blocked task and continue when possible.

## 5. Architecture and agent responsibilities

```text
GitHub read access → Scout → pinned snapshot and prioritized queue
                                  ↓
                  Omega coordinator + durable state
                                  ↓
                Simulator → isolated Git and test runner
                    │                     │
                  passes                failures
                    │                     ↓
                    │              Detective → Tirion patch
                    │                     ↓
                    └──────────────→ Verifier
                                          ↓
                              Planner and local report
```

| Role | Decision or operation | Output contract |
|---|---|---|
| Scout | Select eligible PRs and rank related changes | Snapshot, exclusion reasons, trial queue |
| Simulator | Apply revisions and execute the approved suite | Tree IDs, test counts, conflict paths and log references |
| Detective | Compare failures with controls and identify likely cause | Classification, cited evidence, bounded repair request |
| Fixer | Invoke Tirion for a proposed source patch | Patch, changed paths and attempt metadata |
| Verifier | Retest the patch and check available analysis results | Independent verdict and remaining limitations |
| Planner | Test cumulative prefixes and generate the report | Ordered recommendations, holds and evidence links |

Implement the roles as Omega workflow steps. Use agents for selection, diagnosis and repair decisions. Use deterministic tools for Git operations, test verdicts, budget checks and report counts. A model cannot override a failed test. Use the same stored results for the CLI and any Docks UI.

### Proposed local contract

| Artifact | Purpose |
|---|---|
| `runs/<id>/events.jsonl` | Timestamped, sanitized sequence of agent actions |
| `runs/<id>/report.json` | Versioned machine-readable report |
| `runs/<id>/index.html` | Standalone morning report |
| `.nightshift/<id>/state.sqlite` | Private checkpoints, leases and trial results |
| `.nightshift/<id>/artifacts/` | Private test output, patches and diagnostic context |

Ignore private state in Git before running. Publish only reviewed, redacted evidence from the authorized sample repository. Use UTC timestamps and stable IDs. Never commit raw model prompts, full environment dumps or credentials.

Example event:

```json
{"schemaVersion":1,"runId":"demo-01","seq":42,"at":"2026-12-21T20:15:00Z","agent":"simulator","trialId":"pair-12-18","attempt":2,"event":"trial.finished","result":"failed","test":"member invoice","durationMs":8120}
```

Report fields must include schema version, snapshot, run status, elapsed time, queue counts, trial references, merge sequence, holds, patches, freshness and limitations. Each trial stores ordered SHAs, base SHA, environment digest, command ID, attempt, exit code, test count, duration and artifact references. The viewer must handle a missing artifact without hiding the verdict.

### Initial operating defaults

These are proposed limits. Calibrate them on the actual machine before the qualification run.

| Setting | Default | Reason |
|---|---|---|
| Selected PRs | Up to 20 | Limits the first queue to 190 pairs |
| Concurrent trials | 1 | Makes timings and resource use predictable |
| Trial timeout | 10 minutes | Bounds hung processes |
| Reproduction attempts | 1 additional clean run | Distinguishes repeatable failures from inconsistent results |
| Repair attempts | 1 per failure, 5 per run | Caps unattended model usage |
| Run limit | 8 hours | Leaves time for a six-hour run plus verification |
| Output limit | 1 MiB per trial log | Bounds storage and prompt exposure |

Require an explicit model usage ceiling before unattended execution. Stop further model calls if metering becomes unavailable. Continue deterministic checks where possible. Record the effective limits in the report.

## 6. Acceptance tests

Use a controlled repository with known expected outcomes. Preserve fixture revisions so the team can repeat each test.

| ID | Scenario | Required result |
|---|---|---|
| AT-01 | Base fails | No PR receives a passing recommendation |
| AT-02 | One PR fails alone | Report an individual failure and exclude it from pair attribution |
| AT-03 | Both singles pass and invoice pair fails twice | Hold the pair and link both passing controls and both failures |
| AT-04 | Both PRs edit the same line incompatibly | Show Git conflict paths without claiming a runtime regression |
| AT-05 | Reproduction passes | Mark inconsistent and withhold a confident diagnosis |
| AT-06 | All pairs pass but a triple fails | Stop that sequence before the failing prefix |
| AT-07 | Candidate changes tests or disables checks | Reject it before execution |
| AT-08 | Candidate fixes the invoice failure | Store the diff and separate retest results. Keep original hold active |
| AT-09 | Kill worker after two trials and during a third | Resume the third. Completed trial IDs and attempt counts stay unchanged |
| AT-10 | Push a new head during the run | Mark dependent results stale and suppress affected recommendations |
| AT-11 | Test process hangs or reports zero tests | Enforce timeout or invalid result. Never report success |
| AT-12 | Model unavailable or repair budget exhausted | Preserve findings and finish remaining deterministic trials |
| AT-13 | Runner isolation unavailable | Reject execution before any PR code runs |
| AT-14 | Log contains a synthetic secret or HTML payload | Redact the marker and display escaped text without script execution |
| AT-15 | Two workers resume the same run | Only one acquires execution rights |
| AT-16 | No PRs qualify | Produce an empty report with reasons. End the run promptly |
| AT-17 | Disconnect the viewer | Worker continues and produces the same report from stored evidence |
| AT-18 | Main gate passes but candidate was never scanned | Display candidate analysis as unavailable |

**Release metrics** — Pass all applicable P0 cases. Require zero repeated completed trials in the recovery demonstration, zero remote writes, and evidence for every recommended prefix. Verify that a teammate can reproduce the sample failure from the report. Record actual outcomes separately from these targets.

## 7. Six-hour qualification plan

1. Prepare a real, authorized sample repository with meaningful PRs and integration tests. Include the deterministic invoice example.
2. Measure a pilot with singles, representative pairs, reproduction and one repair. Record median duration, slowest trial, disk use and model consumption.
3. Estimate wall time from observed trial durations and concurrency. Deduct cached work, conflicts and skipped tests. Reserve time for diagnosis and cumulative checks.
4. Select enough useful work for more than six hours. If the queue is too small, add relevant integration scenarios or a second supported environment before starting.
5. Check power, sleep settings, disk space, authentication, model limits and runner isolation. Start with a fresh run ID.
6. Leave the worker untouched for at least six consecutive hours. Do not answer prompts, restart the process or count an idle delay as evidence.
7. Verify timestamps, completed work, retries and gaps. Export the sanitized log into the public repository. Record the exact start and end times.
8. Perform the crash demo in a separate run. Use a small fixture and show trial IDs before and after restart.

If the run ends early, report its real duration. Start a new qualifying run with additional useful work. Never join separate runs into one log.

## 8. Delivery plan and responsibilities

Proposed schedule in IST. The deadline is **23 December 2026 at 11:59 PM IST**.

| Window | Developer A — execution | Developer B — evidence and experience | Shared exit condition |
|---|---|---|---|
| Dec 20 evening | Define Omega steps and state keys | Prepare GitHub snapshot and invoice fixture | Agree on one sample event and report |
| Dec 21 morning | Build isolated base, single and pair runner | Build queue selection and report reader | Reproduce the invoice interaction end to end |
| Dec 21 afternoon | Implement recovery, bounded Tirion patches and verification | Implement cumulative planner, evidence links and freshness checks | Pass pilot and recovery test |
| Dec 21 night | Start unattended run after preflight | Record start evidence before handoff | Leave the run untouched |
| Dec 22 | Inspect results, resolve defects and repeat pilot | Improve report, document setup and record demo clips | Reserve Dec 22 night for a second full run |
| Dec 23 | Verify logs, tests and main gate | Finish video, README and feedback | Submit by 8 PM IST to leave a buffer |

Both developers should use Tirion as the primary coding tool. Capture real development footage before implementation ends. Document Codex assistance and existing Docks assets. Coordinate changes to shared schemas before either developer changes the producer or viewer.

### First milestone

Build a single vertical slice before adding interface features. Read two real PRs, test the base and both singles, reproduce the combined failure, and open the generated report. Then kill and resume the worker. If this slice fails, prioritize the runner and evidence chain over new features.

## 9. Hackathon submission and demo

The [official challenge and FAQ](https://www.wemakedevs.org/hackathons/nightshift) define eligibility. The architecture, limits and schedule above are product decisions.

- [ ] Register every teammate. Teams may have up to four people.
- [ ] Use a public project started during the hackathon. Use personal equipment and authorized code. Exclude employer code, data and secrets.
- [ ] Explain agent roles, installation, configuration, reproduction and recovery in the README. List other AI tools used.
- [ ] Show Tirion as the primary coding tool and Omega as the runtime. Keep evidence of agent handoffs.
- [ ] Verify the [Nightshift main quality gate](https://sonarcloud.io/summary/overall?id=devzshrc_docks-nightshift&branch=main) on the submitted commit. Do not enable simultaneous automatic and CI scans.
- [ ] Include a timestamped six-hour log under `runs/`. Check published evidence for secrets.
- [ ] Submit a video of three minutes or less. Show Tirion building the project, the agents working, and recovery after termination.
- [ ] Complete the Tirion and Omega feedback form. Submit the repository, Cloud project, log evidence, video and feedback through WeMakeDevs.
- [ ] Consider the separate morning report prize. Social posts are optional for the main submission.

### Three-minute demonstration

| Time | Show | Point to prove |
|---|---|---|
| 0:00–0:20 | Two individually green PRs and the incorrect combined invoice | The failure is concrete |
| 0:20–0:40 | Tirion implementing a real worker feature | Primary coding tool |
| 0:40–1:10 | Omega handoff, clean controls, repeated combined failure | Agents follow evidence |
| 1:10–1:45 | Stop the worker mid-trial and restart it | Completed checks survive |
| 1:45–2:15 | Tirion patch, diff, retest and verified scope of SonarQube results | Repair evidence and limitations |
| 2:15–2:50 | Actual overnight timestamps and morning report | Sustained autonomous work and actionable decision |
| 2:50–3:00 | Repository and main quality gate | Reproducibility |

## 10. Risks and unresolved decisions

| Risk | Default response |
|---|---|
| Existing Docks code obscures what the team built | Keep the engine and local viewer standalone. Disclose any reused assets |
| No suitable target repository yet | Create a team-owned sample checkout service and real PRs before the pilot |
| Host cannot run isolated tests | Use a compatible isolated runner. Block execution until verified |
| Tirion integration currently accepts text only | Request a structured diff with tools disabled. Validate it before applying it inside the sandbox |
| SonarQube automatic analysis covers main only | Keep candidate status separate. Never upload private target code without authorization |
| Limited time for sponsor integration | Let Omega act on verified Sonar findings for the correct revision. Keep candidate gating explicit |
| PR combinations exceed available time | Prioritize related code, reserve sequence checks and report gaps |
| Repair suggestions look more certain than the evidence | Require human approval and link every claim to its test or mark it as a hypothesis |

**Decisions to confirm at kickoff** — Select the target repository and trusted test command. Assign the two owners. Confirm the runner and model spending limit. Use the standalone report unless the existing Docks integration is ready after the first successful overnight run.
