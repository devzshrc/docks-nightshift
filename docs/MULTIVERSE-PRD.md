# Docks Multiverse
## Product requirements document · Draft 1 · 20 December 2026

**Product promise** — Before merging a group of pull requests, see the same customer journey on today's code, the proposed release and a repaired version. Open the first point where outcomes differ. Decide what to hold and which patch deserves review.

**Release decision** — Build one complete checkout experiment for the Night Shift hackathon. Use a real sample application, real Git revisions, browser automation and controlled failures. Make every conclusion reproducible. Start with three versions and one repair attempt.

**Status** — Proposed scope for a two-person team. This document replaces the original merge-queue concept for planning. Keep the original PRD for reference. The existing starter verifies a text-only Omega-to-Tirion call. The execution engine, sample app, repair loop and viewer still need implementation.

## 1. The product in one minute

A maintainer selects two green PRs before leaving work. One adds automatic checkout retries. The other changes how the app handles confirmation timeouts. Both pass their own checks.

Overnight, Docks runs identical checkout journeys against each version. In one scenario the server records an order, but the browser never receives confirmation. The combined version retries and creates another order. The customer sees one confirmation. The order ledger contains two records.

Docks reproduces the failure, requests a patch from Tirion and runs the same experiment again. The maintainer opens the report in the morning. It shows the two order IDs, the request timeline, the proposed change and the results after repair.

**The central product moment** — Scrub to the lost confirmation. Watch the same customer action produce one order, two orders and one order across three versions. Open the exact test that proves it.

This is a proposed fixture. No measured results appear in this document.

## 2. Users and decisions

| User | Question | Product response |
|---|---|---|
| Maintainer | Can these PRs go out together? | A recommendation tied to the exact revisions and scenarios tested |
| PR author | How did my change contribute? | Individual controls, first divergence and a reproduction command |
| QA engineer | Can I reproduce the customer experience? | Browser trace, scenario seed, fault timing and database assertions |
| Engineering lead | What remains uncertain? | Missing journeys, stale revisions, inconsistent outcomes and unverified fixes |

**Success for the first release** — A teammate who did not build the fixture can identify the broken version within 30 seconds. They can reproduce it from the report without calling an AI model.

## 3. What a universe contains

A universe is a runnable snapshot. It includes a Git tree, runtime image, dependencies, initial database fixture and test configuration. Each trial starts from clean state. No two universes share writable storage.

| Version | Construction | Question |
|---|---|---|
| A · Current | Pin the selected base SHA | Does this behavior already exist? |
| B · Proposed | Apply two pinned PR heads to A in recorded order | Does the proposed release change the outcome? |
| C · Repaired | Apply one reviewed-by-policy Tirion diff to B in isolation | Does the candidate correct the failure without breaking another tested journey? |

Run **A + PR 1** and **A + PR 2** as diagnostic controls. Show them in the evidence drawer. If either fails individually, do not attribute the problem exclusively to the combination.

C only exists after a confirmed regression and a valid patch. If B passes, display “No repair needed.” If generation fails, display “No candidate available.” Never fill a missing universe with simulated results.

“Parallel” describes independent versions. A laptop can execute them sequentially. The viewer synchronizes their recorded events for comparison.

## 4. Scope

| Priority | Deliverables |
|---|---|
| P0 · Demo must work | One authorized Node.js checkout repo, two PRs, A/B/C and individual controls, Chromium journeys, controlled failures, ledger verification, one Tirion repair, Omega recovery, local comparison viewer and report |
| P1 · After the first complete run | Docks inbox entry, additional PR pairs, candidate-specific SonarQube scan, downloadable trace bundle, richer video playback |
| Later | User-defined experiments, multiple services, competing patches, cost and latency experiments, long-term comparisons |

Exclude production traffic, real payments, automated GitHub writes, deployment, unconstrained fault generation and arbitrary third-party repositories. Do not spend the hackathon building login, billing or a general-purpose cloud runner.

## 5. Demo application and failure design

Build a small storefront with a cart, checkout button, confirmation page, order history and a local order ledger. Seed a synthetic customer and a fixed cart. Use integer cents. Keep the mock payment service inside the test network.

**Required behavior** — Each purchase intent creates exactly one order. A deliberate second purchase creates a second order. A pending result must be distinguishable from a confirmed purchase.

### Controlled two-PR interaction

- **Base** submits once. After an uncertain response, it looks up the existing order by purchase intent. The server accepts an intent identifier and returns the original order on repeat submission.
- **PR 1** adds one automatic retry for a transient response. It preserves the purchase intent identifier across attempts.
- **PR 2** moves identifier generation into the submission helper. It creates a fresh identifier per call. The base normally calls that helper only once. Keep the original lookup reference available.
- **Combined** invokes the helper twice after a lost response. The server receives different identifiers for the same customer action. Git should merge these changes cleanly.
- **Candidate** should preserve the identifier across retries while creating a fresh identifier for a deliberate new purchase. Let Tirion derive the actual change from evidence.

Implement PR 1 in the retry controller and PR 2 in the request builder. Keep the test oracle outside both PRs. Verify each control before recording a demo. If a control fails, fix the fixture or report the true classification.

### Synthetic customers and fault matrix

Use Playwright with explicit steps and assertions. A persona is a repeatable behavior script. A model can propose additional scenarios later.

| ID | Customer behavior | Controlled condition | Required evidence |
|---|---|---|---|
| J1 | Normal checkout | No fault | One confirmation, one order, correct total |
| J2 | Impatient customer | Double-click before confirmation | One purchase intent, one order |
| J3 | Customer on an unreliable connection | Lose the first response after the database commit | Exactly one order and a recoverable confirmation |
| J4 | Returning customer | Refresh after submission | Existing order visible, no new order |
| J5 | Customer buys twice | Repeat checkout deliberately | Two distinct orders with the correct totals |
| J6 | Customer retries after outage | Return one 503 before the write | No phantom order. A successful retry creates exactly one order |

J1, J3 and J5 form the first working slice. Add J2, J4 and J6 before qualification. For J3, wait for a server-side commit marker before suppressing the response. Surface whether the fault actually fired. A missed injection invalidates the trial.

The test harness assigns an independent purchase-intent label to its actions. Check ledger deltas by synthetic customer and trial. Do not count only records that match the application's first identifier. That would miss the duplicate.

## 6. User experience

### Screen 1 · Plan tonight's experiment

Show repository, base SHA, selected PRs, merge order, scenario list, runner availability, expected duration range and usage limits. List unsupported inputs with reasons. Show the number of planned trials separately from conditional repair trials.

Primary action **Start Nightshift**. Enable it only after repository access, pinned revisions, runtime isolation, browser availability, fixture reset, disk capacity and model access pass preflight. Provide a CLI equivalent so the worker can start without a hosted dashboard.

### Screen 2 · Follow the run

Display the universe tree, current scenario, elapsed time, completed trials, failures, remaining budget and last saved checkpoint. Each event opens evidence. The interface may disconnect without affecting execution. Show “Last updated” when a viewer loses contact.

### Screen 3 · Morning comparison

Lead with the decision. Follow with a table of observed outcomes. Use explicit labels and symbols alongside color. Keep evidence one click away.

**Illustrative report**

> **Hold the two PRs together. Review the candidate patch.**  
> The proposed release created two orders after one checkout. The candidate passed the repeated failure case. Its separate code-quality scan is pending.

| Scenario | A · Current | B · Proposed | C · Repaired |
|---|---|---|---|
| Normal checkout | 1 order · Pass | 1 order · Pass | 1 order · Pass |
| Lost confirmation | 1 order · Pass | 2 orders · Fail | 1 order · Pass |
| Intentional second purchase | 2 orders · Pass | 2 orders · Pass | 2 orders · Pass |

Show completed versus planned scenarios, missing controls and stale inputs above the recommendation. Provide **Compare failure**, **View patch**, **Copy reproduction command** and **Download report**. Exclude merge and deployment buttons.

### Screen 4 · Compare failure

Show three synchronized lanes. Align them by logical milestones rather than absolute timestamps. Preserve elapsed time for each lane.

| Milestone | A | B | C |
|---|---|---|---|
| Submit | Intent X | Intent X | Intent X |
| Server commits | Order 1 | Order 1 | Order 1 |
| Response lost | Look up order | Retry with Y | Retry with X |
| First divergence in ledger | 1 record | **2 records** | 1 record |

Allow keyboard stepping and a jump to the first divergent assertion. On narrow screens, stack lanes by milestone. A timestamped screenshot sequence plus ledger events satisfies P0. Full video is optional. Never use screenshots alone to prove database behavior.

### Screen 5 · Review the repair

Show the original failure, model hypothesis, exact diff, touched files, test results before and after, remaining gaps and candidate scan status. Keep the failing B result visible. A passing C never changes B's status.

## 7. Execution architecture

| Step | Owner | Input → output |
|---|---|---|
| 1. Scope | Omega Scout | GitHub metadata → immutable snapshot and exclusion list |
| 2. Build | Environment runner | SHAs and image digest → isolated A, B and control trees |
| 3. Exercise | Omega Scenario agent | Approved matrix → browser actions, injected faults and ledger snapshots |
| 4. Diagnose | Omega Detective | Matched trials → classification, first divergence and reproduction bundle |
| 5. Repair | Tirion worker | Minimal redacted context → bounded source diff |
| 6. Verify | Omega Verifier | Fresh C → original failure replay, full suite and independent verdict |
| 7. Present | Report generator | Saved facts → local HTML, JSON and sanitized logs |

Omega coordinates handoffs and retries. Deterministic tools decide whether assertions pass. A model may explain evidence but cannot override a failed assertion. The workflow should continue with other scenarios when repair or model access fails.

### Matching and classification rules

Compare trials only when scenario version, seed, browser, fixture, environment and fault schedule match. Preserve the ordered revision list and tree hash for each universe. Reset database, browser storage and mock service counters between trials.

| Observation | Verdict | Product action |
|---|---|---|
| Git cannot build B | Merge conflict | Show conflicting files. Skip affected runtime claims |
| A fails | Baseline issue | Report pre-existing behavior. Withhold regression claim |
| A passes and one control fails | Individual regression | Identify the failing control |
| A and controls pass, B fails twice with the same assertion | Confirmed interaction | Hold the combination and request a patch |
| Replays disagree | Inconsistent | Show both attempts and withhold a confirmed diagnosis |
| Missing evidence, timeout or missed fault | Inconclusive | Identify the gap. Do not count a pass |
| C fixes J3 but fails J5 | Candidate rejected | Explain that valid repeat purchases broke |
| C passes every required matched scenario | Candidate ready for review | Show remaining checks. Require human approval |

If B passes all required scenarios, say “No regression observed in the tested scenarios.” Never infer general production readiness. If a selected revision changes, mark dependent results stale. Check freshness again before finalizing the report.

## 8. Safety, recovery and evidence

- Use read-only GitHub access. Execute only team-owned or explicitly authorized sample code. Never include employer code or data.
- Run each app in a disposable container or VM. Give it a private test network, without external access, host secrets, Docker socket or writable host checkout.
- Allow only predefined faults against the local test service. Set CPU, memory, process, output and wall-time caps. Stop before execution if isolation fails.
- Use a trusted runner to collect the ledger and assertions. PR code must not control verdicts or rewrite the harness.
- Use the existing text-only Tirion adapter to request a unified diff. Validate paths and patch size. Reject edits to tests, fixtures, dependencies, security settings, CI or the evaluator. Apply only in C.
- Limit repair to one attempt per confirmed failure and one candidate in the demo. Set an explicit model usage ceiling before the run. Stop model calls when spend cannot be determined.
- Checkpoint after every completed trial and model response. Use transactional storage and a single active worker lease. Resume only interrupted or pending trials. Reuse a saved patch after restart.
- Do not silently repeat an uncertain external request. Record the interruption and account for it against the attempt limit.
- Keep raw traces and state private. Publish only reviewed, sanitized evidence. Escape PR metadata, logs and model text when rendering HTML.

### Proposed artifacts and command contract

| Location | Purpose |
|---|---|
| `runs/<id>/events.jsonl` | UTC events with sequence, agent, trial, attempt, duration and result |
| `runs/<id>/report.json` | Versioned snapshot, decisions, scenario matrix, evidence references and limitations |
| `runs/<id>/index.html` | Offline report with embedded sanitized comparison data |
| `.nightshift/<id>/state.sqlite` | Private queue, leases, checkpoints and completed trial keys |
| `.nightshift/<id>/artifacts/` | Private traces, screenshots, fixture snapshots and patches |

A trial key includes the Git tree, ordered heads, scenario version, seed, fault schedule, fixture digest, environment digest and patch digest. Record separate attempt IDs for intentional reproduction. A completed recovery checkpoint must not suppress a required independent repeat.

Proposed CLI, pending implementation:

```sh
npm run multiverse -- plan --config experiment.json
npm run multiverse -- start --config experiment.json
npm run multiverse -- resume --run RUN_ID
npm run multiverse -- reproduce --run RUN_ID --trial TRIAL_ID
npm run multiverse -- report --run RUN_ID
```

Reproduction uses pinned inputs without new model calls. If an input is unavailable, name it and stop. Report generation must work offline from saved results.

## 9. Acceptance tests and measurement

| ID | Release test | Pass condition |
|---|---|---|
| MV-01 | Prepare all versions | Independent writable state and identical initial ledger |
| MV-02 | Run J3 on A and both controls | Exactly one order per trial |
| MV-03 | Run J3 twice on fresh B | Two orders each time, with evidence of the lost response |
| MV-04 | Suppress fault injection | Trial marked inconclusive |
| MV-05 | Apply a correct candidate | J3 passes twice and every required scenario passes on C |
| MV-06 | Force one constant ID for all purchases | J5 rejects the candidate |
| MV-07 | B passes every scenario | No repair request or fabricated C |
| MV-08 | Kill the worker during a browser trial | Resume that trial without rerunning completed trials |
| MV-09 | Kill the worker after saving a patch | Recover the patch without another model call |
| MV-10 | Change one PR head during execution | Dependent recommendation becomes stale |
| MV-11 | Remove isolation or exhaust budget | Stop affected work and explain why |
| MV-12 | Return a patch that edits tests | Reject before applying |
| MV-13 | Insert fake secrets and HTML in logs | Published report redacts secrets and displays escaped text |
| MV-14 | Rebuild report with browser closed and network off | All saved outcomes and evidence links remain usable |
| MV-15 | Present report to the second teammate | They locate the first failure in 30 seconds and reproduce it |
| MV-16 | Interrupt the model provider | Preserve A and B, label C unavailable and finish independent checks |

Report the number of distinct scenarios, executions, intentional repeats, missing runs and verified repairs separately. Count a repeated failure once per distinct scenario and defect. Avoid a composite health score. Do not compare performance on shared resources without controlled measurement.

## 10. Six-hour qualification strategy

**Critical risk** — Three versions and six short journeys will probably finish well before six hours. Treat the demonstration and the overnight workload as separate configurations of the same engine.

1. Pilot the small matrix. Measure setup time, median trial duration, retries, storage growth and model usage.
2. Prepare meaningful boundary cases. Vary confirmation delay around the retry threshold, refresh timing, device viewport, cart composition and browser engine where supported.
3. Define the expected outcome for each case. Keep only combinations that test distinct behavior. Use seeded action sequences for reproducibility.
4. Estimate elapsed time from the measured workload and concurrency. Exclude speculative repairs, skipped cases and cache hits from the minimum estimate.
5. If the matrix remains too short, add supported PR combinations or additional real checkout flows. Do not insert sleeps or duplicate identical runs to fill time.
6. Start a fresh run with enough work, power, disk space and budget. Leave it untouched for six consecutive hours. Do not answer approval prompts.
7. Verify UTC timestamps, substantive activity, handoffs and final coverage. Preserve the sanitized run log. Demonstrate crash recovery separately.

Example capacity calculation only — 360 distinct trials at 65 seconds each on one worker take 6 hours 30 minutes. At 15 seconds each they take 90 minutes. Use pilot data before committing to a run. If it finishes early, retain the truthful result and start a new qualifying run.

## 11. Delivery plan

Proposed dates in IST. The first complete experiment takes priority over the number of universes.

| Window | Developer A · runtime | Developer B · experiment and viewer | Exit criterion |
|---|---|---|---|
| Dec 20 evening | Define Omega handoffs and trial schema | Build checkout fixture and two independent branches | Agree on example trace and ledger assertion |
| Dec 21 morning | Build pinned trees, isolated runner and state store | Implement J1, J3, J5 and comparison lanes | Reproduce a B-only duplicate with passing controls |
| Dec 21 afternoon | Add Tirion patch validation, recovery and usage limits | Add remaining journeys, report and pilot matrix | Verify C, measure throughput and test recovery |
| Dec 21 night | Start unattended run if ready | Capture pre-run evidence | Leave worker untouched |
| Dec 22 | Resolve runner issues and verify scan scope | Polish comparison, accessibility and reproduction | Record working demo and reserve a second overnight window |
| Dec 23 | Verify main gate, logs and setup | Finish recording, README and feedback | Submit by 8 PM IST with time to spare |

If behind, drop hosted integration, full video playback and extra browsers. Preserve actual execution, matched controls, a reproducible repair, restart evidence and the six-hour requirement.

## 12. Submission and demo

Follow the [Night Shift rules](https://www.wemakedevs.org/hackathons/nightshift). The submission deadline is **23 December 2026, 11:59 PM IST**. Register each participant. Use Tirion as the primary coding tool and disclose other tools in the README. Capture actual development footage.

The [Nightshift quality gate](https://sonarcloud.io/summary/overall?id=devzshrc_docks-nightshift&branch=main) measures the worker repository. It does not certify C. Keep candidate analysis separate and show “Unavailable” until a scan matches its revision. Never publish target code solely to obtain a scan.

| Demo time | Evidence |
|---|---|
| 0:00–0:20 | One confirmation, two orders. Show both passing PR checks |
| 0:20–0:40 | Tirion implementing a real feature and Omega dispatching work |
| 0:40–1:15 | Step through lost confirmation and the first divergence in A and B |
| 1:15–1:45 | Kill the worker, restart and show completed trial IDs were preserved |
| 1:45–2:20 | Open the Tirion diff. Replay C and verify intentional second purchases |
| 2:20–2:50 | Show the actual overnight log, gaps and morning decision |
| 2:50–3:00 | Show the submitted repository and passing main quality gate |

Submit the public repository with setup instructions, SonarQube Cloud project link, six-hour evidence, demo of at most three minutes and sponsor feedback form. Keep the original Docks contribution separate from new hackathon work.

**Kickoff decisions** — Confirm the sample repository, isolated runner, model budget and two owners. The first engineering milestone is a reproducible J3 failure on B with A and both individual controls passing. Build the repair and viewer around that evidence.
