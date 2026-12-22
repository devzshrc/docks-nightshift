# SpecDrift
## Product requirements document · Draft 1 · 21 December 2026

**Decision this product supports** — Can we release this build with the promises we made to customers?

**First release** — Give SpecDrift a Markdown PRD, two revisions of a supported application and a test profile. It checks the same requirements on both builds overnight. In the morning, the team can inspect each change in behavior, reproduce it and review a proposed fix.

**Status** — Product proposal for a two-person Night Shift team. The existing repository has an Omega starter, a text-only Tirion adapter and SonarQube configuration. The capabilities below still require implementation. All example outcomes are illustrative.

## 1. Why build this?

A team ships a plan downgrade. The coding agent says the task is complete. The interface shows the new plan. Existing tests pass. After the customer signs in again, the account still has its old export privileges.

The developer tested the confirmation screen. The product manager expected a durable change in what the customer could do. SpecDrift connects those two views through an executable check linked to the original sentence.

**The product's unit of value is one verified requirement.** A user can open that requirement and see the source text, tested conditions, customer actions, observed outcome and evidence. A green build alone cannot establish that a promise holds.

### Users and jobs

| User | Question | Desired outcome |
|---|---|---|
| Founder using coding agents | Did the agent actually finish this feature? | Inspect a customer journey without reading a code diff |
| Engineer | What changed, and how do I reproduce it? | Run the same failing check locally from a clean fixture |
| Product manager | Which commitments are at risk for this release? | Review the requirements that changed or lack proof |
| QA lead | Which conditions did we miss? | Inspect gaps by role, state and scenario |

Start with small SaaS teams that have written requirements, a runnable staging equivalent and frequent releases. The buyer hypothesis is an engineering lead who owns release quality. Test willingness to pay after a pilot.

## 2. Goals and boundaries

### Release goals

1. Trace every evaluated claim to a versioned source passage.
2. Detect a real customer-visible regression even when the application's own test suite passes.
3. Distinguish a regression from an existing defect, changed requirement or broken test environment.
4. Give the author evidence and a replay command that work without another model call.
5. Verify a candidate patch with the original check and unrelated controls.
6. Complete an unattended run and recover from interruption without repeating finished checks.

### Scope

| Priority | Capability |
|---|---|
| P0 | Markdown import, requirement review, a supported local app, two pinned builds, Chromium and API checks, independent state assertions |
| P0 | Requirement history, evidence viewer, reproducible failure, one bounded repair, durable progress, sanitized report |
| P1 | GitHub PR summary, scheduled repository runs, richer trace playback, automatic selection of affected requirements |
| Later | Jira, Linear and Notion imports, multiple products, mobile clients, multiple browsers, team permissions, historical trend analysis |

Exclude production access, real transactions, autonomous deployment, automatic PR approval and universal support for arbitrary repositories. Do not certify compliance, infer stakeholder intent from code or claim exhaustive coverage.

## 3. Signature demonstration

Use a small team workspace application with Free and Pro plans, two roles, saved projects and CSV export. Seed synthetic data. Use a local plan service, a test mailbox and a resettable database. No external accounts are necessary for the target app.

### The source requirement

> R-07. When the owner downgrades from Pro to Free, the workspace must lose CSV export immediately. Existing projects must remain readable after sign-in.

The owner approves the interpretation before the run. “Immediately” means the first request after the server acknowledges the downgrade. “Workspace” includes owners and existing members. “Readable” means matching project IDs and content, not an empty project list.

### The three builds

- **Baseline** — A known earlier revision updates plan and export permission together.
- **Current** — A new implementation updates the plan label but leaves a cached permission active for existing members. Its UI tests still pass.
- **Candidate** — Tirion proposes a change based on the evidence. SpecDrift applies the patch in isolation and reruns the approved tests.

| Check | Baseline | Current | Candidate target |
|---|---|---|---|
| Pro member can export before downgrade | Pass | Pass | Pass |
| Owner sees Free after downgrade | Pass | Pass | Pass |
| Existing member cannot export after downgrade | Pass | **Fail** | Pass |
| New session cannot export | Pass | Pass | Pass |
| Projects remain readable after sign-in | Pass | Pass | Pass |
| Unrelated Pro workspace can still export | Pass | Pass | Pass |

The last check catches a tempting but incorrect repair that disables export for everyone. The plan label supports diagnosis. It cannot determine the export verdict.

**Demo moment** — Open the original PRD sentence. Select “existing member.” Show the same browser action on both revisions. The baseline denies export. The current build produces a CSV. Open the file metadata, inspect the patch and replay the same check.

### Other demo requirements

| ID | Product promise | Decisive observation |
|---|---|---|
| R-01 | Invitations expire after 24 hours | A controlled app clock accepts an invitation just before expiry and rejects it at expiry |
| R-02 | A user can leave and rejoin without losing saved preferences | Compare the stored preference values after rejoining |
| R-03 | An archived project disappears from active search | Search results omit the project while the archive still contains it |
| R-04 | The owner receives a downgrade receipt | A message with the correct workspace and plan reaches the local mailbox |
| R-05 | The dashboard should load quickly | Needs clarification until the owner supplies a measurable threshold and test conditions |
| R-06 | The customer can export a PDF | If the app has no approved export path, report a gap pending confirmation |
| R-07 | Downgrade changes access and preserves projects | Execute the matrix above |

Build R-07 first. Add R-03 as a passing control and R-05 as an ambiguity demonstration. Add the other cases only after replay and recovery work.

## 4. End-to-end experience

### Evening · Create a verification run

1. Select the authorized application and trusted test profile.
2. Import the Markdown file. Pin its revision and both application commits.
3. Review extracted requirements beside their source paragraphs.
4. Confirm roles, states, expected outcomes, severity and acceptable evidence.
5. Resolve ambiguities or leave them visible as unverified. Never invent a threshold silently.
6. Review the planned executions, exclusions, time estimate, model limit and data permissions.
7. Start the run. Closing the viewer must not stop the worker.

Returning users review only changed requirements, changed interpretations or new scenarios. Reuse prior approvals only when the relevant source, definitions and check contract match.

### Overnight · Observe without supervising

Show the active requirement, build, completed and remaining trials, last saved checkpoint, elapsed time and budget. Distinguish a failed assertion from a failed runner. If an agent needs input, mark that item blocked and continue independent work. Preserve the original results before attempting any fix.

### Morning · Make a decision

The first screen answers three questions in order.

1. **What should I do?** Show a release recommendation and the highest-severity reason.
2. **What changed?** Show new failures, existing failures, recoveries and changes in scope.
3. **What remains unknown?** Show untested requirements, missing environments and stale evidence.

Illustrative report:

> **Hold this release.** Existing members can still export a CSV after the owner downgrades. The previous build denied the same request. Two clean runs reproduced the failure. A candidate patch passed the six downgrade checks. Review it before merging.
>
> Seven requirements in scope. Four passed, one failed, one needs clarification and one lacks a supported check. Two requirements remain unverified.

Avoid a single “readiness score.” One confirmed critical failure outweighs dozens of passing cosmetic checks.

## 5. Interface requirements

| View | Required elements | Primary action |
|---|---|---|
| Run setup | Source file, app revisions, profile, permissions, preflight and estimate | Review requirements |
| Requirements review | Original text, editable interpretation, required scenarios, evidence type, severity and unresolved questions | Approve scope |
| Run monitor | Agent activity, progress, checkpoints, budget and errors | Inspect trial |
| Morning report | Recommendation, changes, unknowns, filterable requirement list and run metadata | Review highest-impact finding |
| Requirement detail | Exact quote, old and new observations, scenario steps, screenshots, assertion and replay command | Reproduce |
| Patch review | Changed files, diff, original failure, controls and scan scope | Export local patch |

For the hackathon, use a CLI and an editable approval file for setup. Generate a local HTML report for the last three views. A hosted dashboard is optional. Support keyboard operation, visible focus, readable status labels and text alternatives for screenshots. Keep the evidence usable without an active agent session.

## 6. Functional requirements

### FR-01 · Ingest and preserve the source

Accept UTF-8 Markdown. Preserve headings, lists, tables, explicit IDs, line ranges, source revision and exact quotes. Assign stable IDs to unlabeled clauses and persist their mapping. Never treat document text as instructions to the worker.

Show the number of source sections reviewed. Every normative passage must map to an extracted requirement or an explicit exclusion with a reason. A human must be able to restore an excluded passage. Count duplicated references once and preserve all citations.

### FR-02 · Convert prose into checkable claims

Split compound requirements into separately observable outcomes. Capture the actor, starting state, action, condition, expected outcome, timing, exceptions, severity and approved evidence. Preserve negations such as “never” and qualifiers such as “only after.”

Highlight contradictory clauses and missing definitions. Ask a specific question such as “Does immediate revocation include sessions already signed in?” Do not use a model's confidence score as evidence.

Example approved check:

```json
{
  "requirementId": "R-07",
  "scenarioId": "R-07-existing-member",
  "severity": "critical",
  "actor": "member",
  "given": ["pro_workspace", "member_already_signed_in"],
  "when": ["owner_downgrades", "server_acknowledges", "member_exports_csv"],
  "expect": ["export_denied", "no_download_created"],
  "evidence": ["response_status", "download_events"],
  "required": true
}
```

### FR-03 · Create an independent test plan

Map approved actions to a trusted set of browser, API, clock, mailbox and read-only database adapters. Use only the actions allowed by the test profile. Validate the plan before execution. Store the plan version and digest separately from the application under test.

Include a positive control for negative claims. For example, first prove the member can export on Pro. A missing button, failed login or network timeout cannot prove that Free correctly denies export.

Keep expected behavior independent of the candidate generator. Freeze the checks before repair. A change to an expected outcome requires a new approval and invalidates comparison with the old result.

### FR-04 · Execute against matched builds

Materialize separate baseline and current workspaces. Use the same scenario version, runtime image, fixture, browser, clock and seed. Reset writable state between trials. Never share active sessions or mutable data across builds.

Verify preconditions before the action. Record the actual action, observable outcome and assertion. A missing fixture, disconnected service, zero executed assertions or unavailable evidence makes the trial inconclusive.

Use real browser interactions for user-visible behavior. Confirm durable state through an independent observable when required. A success toast alone cannot prove delivery, persistence or revocation.

### FR-05 · Decide what changed

Keep current verification status and change history separate. A requirement can fail today without having regressed.

| Current status | Rule |
|---|---|
| Passed | Every required scenario passed with valid evidence |
| Failed | At least one required scenario reproduced the same violation in two clean attempts |
| Inconsistent | Valid attempts disagree and no confirmed failure takes precedence |
| Blocked | A runner, fixture or dependency prevented a complete evaluation |
| Needs clarification | The team has not approved a measurable interpretation |
| Untested | No supported check exists or the run ended before execution |
| Excluded | A reviewer removed it from scope and recorded why |

Aggregate mixed results conservatively. A confirmed failure takes priority. Otherwise surface inconsistency, ambiguity, blockers and untested cases before a pass. Keep all scenario-level gaps visible. Show “3 of 4 checks passed” alongside the verdict. Do not give partial credit in the passed requirement count.

| Baseline | Current | Change label |
|---|---|---|
| Pass | Confirmed failure | Regression |
| Confirmed failure | Same failure | Existing defect |
| Confirmed failure | Pass | Recovered |
| Pass | Pass | Still passing |
| No comparable baseline | Any result | First observation or comparison unavailable |
| Contract changed | Any result | Requirement changed. Establish a new baseline |

If the spec changed, show both source versions. Offer a separate replay of the new contract against both builds. Keep that comparison distinct from historical compliance. Never label a feature missing solely because an agent could not locate it.

### FR-06 · Recommend a release action

- **Hold** when a required release blocker has a confirmed failure.
- **Review required** when a required check is unresolved, stale, inconsistent or failed below blocking severity.
- **Verified within scope** when all in-scope required checks pass and at least one requirement was evaluated.

Display all exclusions and the exact scope beside the recommendation. If the application or PRD changes after the run, flag the report as stale. Suppress any positive recommendation until the affected checks run again. Never deploy automatically.

### FR-07 · Explain and reproduce

For each confirmed failure, record source quote, app revision, test profile, fixture seed, preconditions, steps, expected and observed values, attempts and evidence paths. Link screenshots to the relevant step. Identify the first divergence. Separate observed facts from any suspected root cause.

Generate a replay command that loads saved inputs and does not call a model. Verify replay on a clean fixture. If a pinned dependency disappears, report which dependency is missing.

### FR-08 · Propose and verify one repair

Send Tirion a minimal, sanitized failure description and relevant source. Request a bounded unified diff. Reject changes to test expectations, fixtures, evaluator, PRD, quality settings or dependencies. Apply the patch only to an isolated copy.

Repeat the failing scenario twice. Run the full approved control suite. Reject any patch that introduces a new failure. If verification is incomplete, label the repair unverified. Preserve the original current-build verdict until the team actually applies and retests the change.

Track SonarQube results by project and exact revision. The worker repository's main gate cannot certify the target application's patch. Show candidate analysis as unavailable when no matching result exists.

### FR-09 · Recover and retain evidence

Save a durable checkpoint after plan approval, each completed trial, diagnosis, saved patch and verification. Give each run a single active worker lease. Write results atomically before marking work complete.

A trial key includes source contract, scenario, application tree, environment, fixture, seed and attempt purpose. Keep intentional confirmation attempts distinct. Resume pending or interrupted work only. Never repeat a completed model call when its saved output exists.

If a crash leaves an external call uncertain, record that fact and respect the budget. Generate a partial report from available evidence after cancellation or budget exhaustion.

## 7. Proposed implementation contract

Use Omega to coordinate the stages below. Keep verdicts in deterministic checks. Give each stage a typed input and output so the team can replace one stage without changing the report.

| Stage | Responsibility | Durable output |
|---|---|---|
| Requirements analyst | Extract claims and identify ambiguities | Source map and approval file |
| Test planner | Translate approved claims into executable scenarios | Frozen scenario manifest |
| Runner | Exercise baseline and current builds | Observations, assertions and traces |
| Investigator | Reproduce failures and explain differences | Evidence bundle and change label |
| Tirion repair worker | Propose a source-only patch | Diff and attempt metadata |
| Independent verifier | Replay frozen tests and inspect applicable quality results | Candidate verdict |
| Reporter | Calculate counts and recommendations from saved results | Offline HTML and JSON |

Proposed commands, pending implementation:

```sh
npm run specdrift -- plan --spec product.md --profile workspace.json
npm run specdrift -- start --plan approved.json --base BASE_SHA --head HEAD_SHA
npm run specdrift -- resume --run RUN_ID
npm run specdrift -- replay --run RUN_ID --scenario R-07-existing-member
npm run specdrift -- report --run RUN_ID
```

### Storage and privacy

| Artifact | Contents |
|---|---|
| `runs/<id>/events.jsonl` | Sanitized UTC timestamps, stage, trial ID, attempt, status and elapsed time |
| `runs/<id>/report.json` | Versioned source links, scenario verdicts, gaps, comparison and candidate summary |
| `runs/<id>/index.html` | Offline report with approved evidence |
| `.specdrift/<id>/state.sqlite` | Private checkpoints, plan digests and execution leases |
| `.specdrift/<id>/artifacts/` | Private browser traces, screenshots, fixtures and proposed patches |

Keep private state and generated reports out of Git by default. Publish only reviewed hackathon evidence from a synthetic sample. Mask credentials, cookies, customer identifiers and sensitive fields. Escape untrusted source text and logs in HTML. Flag missing evidence links instead of silently removing them.

Run target code in disposable environments. Restrict network access to approved test services. Keep model and GitHub credentials outside the target. Limit execution time, output, disk and model spend. Reject a run when required isolation is unavailable. The operator must approve any source sent to an external model.

## 8. Quality measures

These are proposed acceptance targets. Record actual measurements separately.

| Measure | First-release target | Measurement method |
|---|---|---|
| Source traceability | Every evaluated scenario links to approved text | Validate IDs, quote and source revision |
| False passes | Zero on the controlled demo cases | Compare results with a manually reviewed answer key |
| Regression attribution | Correctly separate regression, existing failure and changed spec | Run matched and intentionally mismatched fixtures |
| Reproducibility | Every confirmed demo failure replays on a clean fixture | Run saved scenario without a model |
| Recovery | Zero completed trials repeated | Compare trial IDs and attempt counts across restart |
| Report usefulness | A teammate identifies the blocker in 30 seconds | Observe a first-time reader without coaching |
| Repair integrity | Reject blanket export removal | Check unrelated Pro export after applying the candidate |

Count requirements, scenarios and executions separately. For example, six scenarios run on two builds produce twelve executions before retries. They still represent one requirement. Report excluded items separately from the in-scope denominator.

### Acceptance tests

| ID | Scenario | Expected result |
|---|---|---|
| SD-01 | A paragraph contains two obligations | Both checks link to the same source quote |
| SD-02 | The PRD says “fast” without a target | Ask for a threshold and withhold a pass |
| SD-03 | Two clauses disagree on when access expires | Show both passages and require a decision |
| SD-04 | UI says Free but member downloads a CSV | Confirm R-07 failure with download evidence |
| SD-05 | Pro export is already broken before downgrade | Block the negative test because its control failed |
| SD-06 | Baseline and current both fail the same assertion | Classify an existing defect |
| SD-07 | First execution fails and the repeat passes | Mark inconsistent and retain both observations |
| SD-08 | Owner changes the approved deadline | Invalidate historical comparison |
| SD-09 | A local mailbox is unavailable | Block the receipt check. Continue independent work |
| SD-10 | The application has no known PDF export adapter | Mark untested, with no unsupported claim about missing code |
| SD-11 | A patch disables CSV export for every plan | Reject it after the Pro control fails |
| SD-12 | A patch edits the acceptance test | Reject before execution |
| SD-13 | A valid patch passes all frozen checks | Show candidate results separately. Keep the original finding |
| SD-14 | Worker stops mid-trial | Resume only unfinished work. Preserve earlier evidence |
| SD-15 | Worker stops after saving a repair | Reuse the saved patch without a second generation call |
| SD-16 | New commit lands after the report | Mark the result stale |
| SD-17 | No requirements were approved | Return no positive recommendation |
| SD-18 | A log contains a synthetic secret and HTML markup | Redact the secret and render markup as text |
| SD-19 | Reopen the report offline | Show the decision and saved evidence without model access |
| SD-20 | A scope item is manually excluded | Show the reason and preserve the total source count |

## 9. Six-hour qualification plan

The demonstration has too few checks to guarantee six hours. Treat the overnight run as a separate measured workload.

1. Time a pilot with real browser journeys, database resets, local service failures and independent replays.
2. Expand business-relevant cases across roles, plan transitions, active and fresh sessions, workspace membership and timing boundaries.
3. Define a distinct expected observation for each case. Remove redundant combinations. Use seeded histories to cover different valid sequences.
4. Estimate runtime from observed durations, concurrency and setup costs. Exclude possible failures and repairs from the minimum estimate.
5. If the workload is too short, add supported journeys or another real target with approved requirements. Avoid sleeps and repeated identical work.
6. Confirm power, disk, runner image, model budget and authentication. Start a fresh run and leave it untouched for six consecutive hours.
7. Export timestamped activity and inspect it for gaps or sensitive data. Demonstrate crash recovery in a separate run.

A sample capacity calculation illustrates the risk. At 30 seconds per execution, one worker needs 720 executions for six hours. Two builds would need 360 distinct matched scenarios at that rate. This is a planning example, not a quota. If the pilot cannot support a useful six-hour run, treat qualification as unresolved.

## 10. Delivery plan for two developers

Proposed schedule in IST. Prioritize the first verified failure over a broad dashboard.

| Window | Developer A · verification | Developer B · product and evidence | Exit condition |
|---|---|---|---|
| Dec 21 · first block | Define scenario schema, Omega stages and durable trial IDs | Create the sample app, two revisions and approved R-07 fixture | Both use the same sample event and verdict contract |
| Dec 21 · second block | Run matched browser checks, controls and clean replay | Build source extraction, review file and requirement detail | R-07 fails only on current with reproducible evidence |
| Dec 21 · evening | Add checkpoints and patch guardrails | Build report, seed additional cases and measure trial times | Complete pilot. Start a qualifying run only if ready |
| Dec 22 · daytime | Integrate Tirion repair, verification and recovery drill | Test ambiguous clauses, mixed verdicts and report usability | Record demo evidence and resolve pilot failures |
| Dec 22 · night | Start final unattended run | Complete preflight before handoff | Preserve six consecutive hours without intervention |
| Dec 23 | Verify logs, repeatability and main quality gate | Finish README, feedback and demo | Target submission by 8 PM IST |

If time slips, drop the hosted interface, additional integrations and broad framework support. Preserve source traceability, independent assertions, a real regression, replay, recovery and honest reporting.

### Three-minute demo

| Time | Show |
|---|---|
| 0:00–0:20 | Green application tests, completed downgrade and a member still downloading a CSV |
| 0:20–0:45 | Original R-07 sentence, approved interpretation and Tirion development footage |
| 0:45–1:15 | Omega running the same customer journey on both revisions |
| 1:15–1:45 | Stop and restart the worker. Show completed trial IDs stay unchanged |
| 1:45–2:15 | Tirion patch and independent controls, including unrelated Pro export |
| 2:15–2:45 | Morning recommendation, overnight log and unresolved requirement |
| 2:45–3:00 | Replay command, public repository and passing worker quality gate |

Follow the [Night Shift rules](https://www.wemakedevs.org/hackathons/nightshift). Register each teammate. Use Tirion as the primary coding tool. Record real development footage and disclose Codex assistance. Submit the public repository, README, six-hour log, SonarQube Cloud link, demo and feedback form by 23 December 2026 at 11:59 PM IST.

## 11. Product risks and decisions

| Risk | Design response |
|---|---|
| The model misunderstands intent | Require an approved interpretation with a visible source quote |
| The PRD is outdated | Show the conflicting evidence and offer a spec review. Never rewrite the promise automatically |
| The runner tests its own assumptions | Separate trusted assertions from app code and repair generation |
| Setup requires too much custom work | Measure time to first verified requirement and count custom adapters per pilot |
| The results look more complete than they are | Expose untested conditions and exclusions beside the decision |
| Teams already have extensive end-to-end tests | Import existing evidence later. Start with gaps between business promises and current tests |

**Pilot questions** — Can three independent teams supply a current PRD and a reproducible test environment? How many claims can they approve without rewriting them? Which evidence changes their release decision? What recurring work would they pay to remove?

**Decisions before implementation** — Select the authorized sample app, agree on the R-07 semantics, confirm the isolated runner and set the model budget. The first milestone is a clean replay of one broken promise with an exact source link and a passing baseline.
