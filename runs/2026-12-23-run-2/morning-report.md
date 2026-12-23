# Morning report

## Decide this morning

1. **devzshrc/docks-nightshift@main (3a1ccd2) · round 2** L1: R-07 In scripts/viewer.mjs, render(report) called with {runId:"a<b>cdefgh1", requirements:[], builds:{}} returns HTML that contains "<title>SpecDrift · a&lt;b&… — confirmed failure
   - Evidence: title: <title>SpecDrift · a&lt;b&gt;cdefgh1</title> summary: <summary>Run a&lt;b&gt;cdef ⌄</summary> escaped title missing; escaped run summary missing SD_FAIL
   - Action: Fix the code, or change the requirement if it no longer holds.
2. **devzshrc/docks-nightshift@main (3a1ccd2) · round 3** L3: R-12 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Untested", quote:"R-01. Q", question… — disputed finding
   - Evidence: Skeptic (check_wrong): The escape helper in scripts/viewer.mjs correctly turns '<' into '&lt;', so the real output is '<p>Out &lt;of&gt; scope</p>'; the check'…
   - Action: Read both outputs, then decide whether the code or the check is wrong.
3. **devzshrc/docks-nightshift@main (3a1ccd2) · round 9** L1: R-24 In scripts/viewer.mjs, render(report) called with {builds:{}, requirements:[]} (no runId property) throws a TypeError because report.runId.slice is called… — disputed finding
   - Evidence: Skeptic (check_wrong): The code renders `Run ${runId.slice(0,8)} ⌄`, so an empty runId gives "Run ⌄" with two spaces. The requirement's "Run ⌄" is a whitespace…
   - Action: Read both outputs, then decide whether the code or the check is wrong.

_1 more in the sections below._

Run started 2026-12-22T21:33:57.189Z; updated 2026-12-23T04:30:31.568Z.
28 jobs: 28 finished, 0 errored, 0 unfinished, 0 queue lines rejected.
Passed 43 · Failed 1 · Needs a person 4.

## Failed (1)

- **devzshrc/docks-nightshift@main (3a1ccd2) · round 2** L1: R-07 In scripts/viewer.mjs, render(report) called with {runId:"a<b>cdefgh1", requirements:[], builds:{}} returns HTML that contains "<title>SpecDrift · a&lt;b&gt;cdefgh1</title>" and "Run a&lt;b&gt;cdef ⌄" and does not contain the raw text "a<b>", because the run id is HTML-escaped before it is inserted.
  ```
  title: <title>SpecDrift · a&lt;b&gt;cdefgh1</title>
  summary: <summary>Run a&lt;b&gt;cdef ⌄</summary>
  escaped title missing; escaped run summary missing
  SD_FAIL
  ```
  - Skeptic confirmed: The requirement itself expects the text "a&amp;lt;b&gt;cdefgh1", and the code produces exactly that, but the check looks for the double-escaped "a&amp;amp;lt;b&gt;", which never appears in the output.
  - Suggested next step for devzshrc/docks-nightshift@main (3a1ccd2) · round 2: **L1 (R-07):** This looks like a bad check rather than a viewer bug. The evidence shows `render` already emitting `<title>SpecDrift · a&lt;b&gt;cdefgh1</title>` and the matching `Run a&lt;b&gt;cdef ⌄` summary, but the check searches for a double-escaped `a&amp;lt;b&gt;` string that never appears. Look first at the expected strings in the R-07 acceptance check, since they were probably escaped once too often when copied from the requirement text, and compare them with what `render` in `scripts/viewer.mjs` actually returns for that run id.

## Needs a person (4)

- **devzshrc/docks-nightshift@main (3a1ccd2) · round 3** L3: R-12 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Untested", quote:"R-01. Q", question:"", exclusion:"Out <of> scope", checks:[]}]} returns HTML that contains "<p>Out &amp;lt;of&gt; scope</p>" and "<h1>Review required</h1>" and "1 requirements · 0 checks" and does not contain "Hold this release" or 'class="cols"', because an empty question falls back to the exclusion text and an unknown status never forces a hold. — Disputed finding; the skeptic doubts the failure, nothing was passed automatically.
  ```
  Skeptic (check_wrong): The escape helper in scripts/viewer.mjs correctly turns '<' into '&lt;', so the real output is '<p>Out &lt;of&gt; scope</p>'; the check's expected string is double-escaped and can never match correct HTML.
  Original output: actual paragraph: <p>Out &lt;of&gt; scope</p>
  missing: ["<p>Out &amp;amp;lt;of&gt; scope</p>"]
  unexpected: []
  SD_FAIL
  Corrected check run 1 (Pass): actual paragraph: <p>Out &lt;of&gt; scope</p>
  missing: []
  unexpected: []
  SD_PASS
  Corrected check run 2 (Pass): actual paragraph: <p>Out &lt;of&gt; scope</p>
  missing: []
  unexpected: []
  SD_PASS
  ```
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 9** L1: R-24 In scripts/viewer.mjs, render(report) called with {builds:{}, requirements:[]} (no runId property) throws a TypeError because report.runId.slice is called on undefined, while the same call with runId:"" returns a string that contains "<title>SpecDrift · —</title>" is false and instead contains "<title>SpecDrift · </title>" and "Run ⌄". — Disputed finding; the skeptic doubts the failure, nothing was passed automatically.
  ```
  Skeptic (check_wrong): The code renders `Run ${runId.slice(0,8)} ⌄`, so an empty runId gives "Run  ⌄" with two spaces. The requirement's "Run ⌄" is a whitespace-collapsed description of that markup, so the check's literal single-space match is too strict, while the TypeError and title behaviour already match.
  Original output: no runId: threw TypeError: Cannot read properties of undefined (reading 'slice')
  runId empty: typeof result = string
  title element: "<title>SpecDrift · </title>"
  run summary: "<summary>Run  ⌄</summary>"
  mismatches: missing "Run ⌄"
  SD_FAIL
  Corrected check run 1 (Pass): no runId: threw TypeError: Cannot read properties of undefined (reading 'slice')
  runId empty: typeof result = string
  title element: "<title>SpecDrift · </title>"
  run summary: "<summary>Run  ⌄</summary>"
  SD_PASS
  Corrected check run 2 (Pass): no runId: threw TypeError: Cannot read properties of undefined (reading 'slice')
  runId empty: typeof result = string
  title element: "<title>SpecDrift · </title>"
  run summary: "<summary>Run  ⌄</summary>"
  SD_PASS
  ```
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 20** L1: In scripts/viewer.mjs, render(report) called with {runId:"a&b", builds:{}, requirements:[]} returns HTML that contains "<title>SpecDrift · a&amp;amp;b</title>" and "Run a&amp;amp;b ⌄" and does not contain "<title>SpecDrift · a&b</title>", because the ampersand in the run id is replaced with the literal text "&amp;amp;" and the 3-character id is shown unpadded. — Disputed finding; the skeptic doubts the failure, nothing was passed automatically.
  ```
  Skeptic (check_wrong): esc() correctly turns '&' into a single '&amp;' (the output shows 'a&amp;b'), but the requirement and check expect the double-escaped '&amp;amp;', so the expected string is wrong rather than the code.
  Original output: actual title: <title>SpecDrift · a&amp;b</title>
  actual run label: Run a&amp;b ⌄</summary><pre>{
    &quot;id
  {"hasEscapedTitle":false,"hasEscapedRunLabel":false,"lacksRawTitle":true}
  SD_FAIL
  Corrected check run 1 (Pass): {"hasEscapedTitle":true,"hasEscapedRunLabel":true,"lacksRawTitle":true}
  SD_PASS
  Corrected check run 2 (Pass): {"hasEscapedTitle":true,"hasEscapedRunLabel":true,"lacksRawTitle":true}
  SD_PASS
  ```
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 28** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. ", checks:[]}, {id:"R-02", status:"Passed", quote:" R-02. B", checks:[]}, {id:"R-03", status:"Passed", quote:"R-03. C", checks:[]}]} returns HTML that contains "<h2></h2>" (the prefix and its single space are stripped, leaving an empty string that is not replaced by the placeholder), "<h2> R-02. B</h2>" (a leading space prevents the prefix match) and "<h2> C</h2>" (only one space after the dot is stripped), and does not contain "<h2>—</h2>". — Blocked; checks were not stable or could not run.
  ```
  h2 elements: ["<h2></h2>","<h2> R-02. B</h2>","<h2>C</h2>"]
  contains <h2></h2> = true (expected true)
  contains <h2> R-02. B</h2> = true (expected true)
  contains <h2> C</h2> = false (expected true)
  contains <h2>—</h2> = false (expected false)
  SD_FAIL mismatch for: <h2> C</h2>
  ```

## Edge-case rounds (39)

- Round 1 · devzshrc/docks-nightshift@main: 3 proposed, 3 passed, 0 failed, 0 need a person
- Round 2 · devzshrc/docks-nightshift@main: 3 proposed, 2 passed, 1 failed, 0 need a person
- Round 3 · devzshrc/docks-nightshift@main: 3 proposed, 2 passed, 0 failed, 1 need a person
- Round 4 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 5 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 6 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 7 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 8 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 9 · devzshrc/docks-nightshift@main: 1 proposed, 0 passed, 0 failed, 1 need a person
- Round 10 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 11 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 12 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 13 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 14 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 15 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 16 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 17 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 18 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 19 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 20 · devzshrc/docks-nightshift@main: 1 proposed, 0 passed, 0 failed, 1 need a person
- Round 21 · devzshrc/docks-nightshift@main: 2 proposed, 2 passed, 0 failed, 0 need a person
- Round 22 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 23 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 24 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 25 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 26 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 27 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 28 · devzshrc/docks-nightshift@main: 3 proposed, 2 passed, 0 failed, 1 need a person
- Round 29 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 30 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 31 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 32 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 33 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 34 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 35 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 36 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 37 · devzshrc/docks-nightshift@main: no new requirements proposed
- Round 38 · devzshrc/docks-nightshift@main: 1 proposed, 1 passed, 0 failed, 0 need a person
- Round 39 · devzshrc/docks-nightshift@main: no new requirements proposed

## Passed (43)

- **devzshrc/docks-nightshift@main (3a1ccd2)** L1: R-01 In specdrift/repair.js, apply(source, raw) returns an object when source is "export function allow(workspace, session) {\n  return true;\n}\n" and raw is …
- **devzshrc/docks-nightshift@main (3a1ccd2)** L2: R-02 In specdrift/repair.js, apply(source, raw) with the same source returns null when the two header lines of that raw patch name other.js instead of current.…
- **devzshrc/docks-nightshift@main (3a1ccd2)** L3: R-03 In specdrift/repair.js, apply(source, raw) with the same source returns null when the added line of that raw patch is "+  return fetch('x');".
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 1** L1: R-04 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", requirements:[], builds:{}} returns HTML that contains "<h1>Review required</h1>"…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 1** L2: R-05 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", stale:true, builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. Ok…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 1** L3: R-06 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", recommendation:"Proceed", builds:{}, requirements:[{id:"R-01", status:"Failed", q…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 2** L2: R-08 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", recommendation:"Hold", builds:{}, requirements:[{id:"R-01", status:"Passed", quot…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 2** L3: R-09 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. Ok", checks:[]…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 3** L1: R-10 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Failed", quote:"R-01. Ok", checks:[{…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 3** L2: R-11 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01.Ok", lines:[], …
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 4** L1: R-14 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Failed ", quote:"R-01. Q", checks:[]…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 4** L2: R-15 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[]}…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 5** L1: R-16 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", requirements:[], builds:{}} returns HTML that contains "<pre>{\n &quot;id&quot;: …
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 5** L2: R-18 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"pass", quote:"R-01. A", checks:[]}, …
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 8** L1: R-20 In scripts/viewer.mjs, render(report) called with {runId:"abc", recommendation:"", builds:{}, requirements:[{id:"R-01", status:"Failed", quote:"R-01. Bad"…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 8** L2: R-21 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A"}]} (no chec…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 11** L1: R-25 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{n…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 11** L2: R-26 In scripts/viewer.mjs, render(report) called from a working directory that has no .specdrift folder with {runId:"abcdef123456", builds:{}, requirements:[{…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 12** L1: In scripts/viewer.mjs, render(report) called from a working directory that contains the file .specdrift/abc/artifacts/def/page.png holding the 3 bytes "png", w…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 12** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-123. Long id", checks:[…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 13** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{name:"…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 13** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{},{}]}…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 14** L1: R-28 In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Failed", quote:"R-01. A", checks:[]}…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 14** L2: R-29 In scripts/viewer.mjs, render(report) throws a TypeError, instead of returning HTML, in both of these calls: render({runId:"abcdef123456", builds:{}}) wit…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 15** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{name:{…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 15** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Untested", quote:"R-01. Q", question:"Why…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 16** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", quote:"R-01. A", checks:[]}]} (no status property…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 16** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", recommendation:"hold", builds:{}, requirements:[{id:"R-01", status:"Failed", quote:"R-…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 17** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Failed", quote:"R-01. A", checks:[]}, {id…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 18** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", lines:"3", chec…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 19** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", sourceRevision:"r1", builds:{current:"c"}, image:"node:24-alpine", stale:true, require…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 21** L1: In scripts/viewer.mjs, render(report) called with report = {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 21** L2: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{status:"Passed", quote:"R-01. a>b \"c\"", checks:[]}]} (no i…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 22** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{name:"…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 24** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[]} from any working directory returns a string that starts wi…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 28** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", lines:[3,[5,6]]…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 28** L3: In scripts/viewer.mjs, render(report) called with {runId:12345678901, builds:{}, requirements:[]} (runId is a number, not a string) throws a TypeError because …
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 29** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", recommendation:"Hold", builds:{}, requirements:[]} returns HTML that contains "<h1>Hol…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 30** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", checks:[{name:"…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 34** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. it's a>b", checks:[…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 35** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"fail", quote:"R-01. A", checks:[]}]} retu…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 36** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:"Passed", quote:"R-01. A", question:"", ex…
- **devzshrc/docks-nightshift@main (3a1ccd2) · round 38** L1: In scripts/viewer.mjs, render(report) called with {runId:"abcdef123456", builds:{}, requirements:[{id:"R-01", status:["Failed"], quote:"R-01. A", checks:[]}]} …
