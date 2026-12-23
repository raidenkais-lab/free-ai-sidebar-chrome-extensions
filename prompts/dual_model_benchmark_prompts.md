# Dual-Model Side-by-Side Benchmark Prompts (Fast vs Reasoning)

License: `CC-BY-4.0` (Raiden-Kai Michael Smith / BlueBlox)
Canonical Benchmark: https://blueblox.global/benchmarks/chrome-ai-sidebars-2026

This prompt set contains 12 practical, role-neutral prompts for evaluating a fast response model alongside a deeper reasoning model on identical browser contexts (webpages, YouTube videos, PDFs, visual charts, and multilingual pages).

When testing in BlueBlox (`Alt+S` on Windows/Linux, `Option+S` on Mac), you can run Google Gemini 4 Helium and DeepSeek V4.1 Flash side by side in guest mode with zero login required (or sign in optionally with Google to sync history and memory across devices). The same prompts also work with any other dual-model browser sidebar or local evaluation harness.

---

## How to Run a Fair Side-by-Side Comparison

1. Open the same target tab, transcript, PDF, or chart before sending each prompt.
2. Submit the exact prompt text without extra hints to both the fast model and the reasoning model.
3. Grade both outputs on the 5-criterion (10-point) rubric at the bottom of this document before deciding which answer to keep.
4. Keep tables compact (at most 3 columns) so outputs stay readable inside a 320px to 400px browser side panel.

---

## Prompt 1: Long-Form Article Distillation

**Category:** Reading comprehension and grounded synthesis
**Target Input:** Any 1,500+ word news analysis, essay, or policy article

```text
Summarize the active webpage in three strict sections:
1. Core thesis in 2 sentences maximum.
2. Exactly 3 verifiable claims from the article, each paired with a verbatim quote of 15 words or fewer.
3. One concrete question the article raises but does not answer.
Do not introduce outside statistics or background facts not present on this page.
```

**Fast vs Reasoning Check:**
- Does the fast model stay concise without fabricating quotes?
- Does the reasoning model avoid over-explaining while identifying a genuinely unanswered gap?

---

## Prompt 2: YouTube Chapter & Key Takeaway Extraction

**Category:** Long-form video structuring
**Target Input:** Any 15+ minute YouTube lecture, podcast, interview, or product walkthrough

```text
Using the transcript for this YouTube video, produce:
1. A clean chapter outline with exact timestamps (MM:SS or HH:MM:SS) and a 1-sentence takeaway per chapter.
2. The single strongest supporting example or counterexample mentioned by the speaker.
3. Three concrete next steps a viewer could act on immediately after watching.
Skip sponsor reads, intros, and filler banter.
```

**Fast vs Reasoning Check:**
- Accuracy of timestamps against actual topic transitions in the transcript.
- Whether filler/sponsor segments are cleanly excluded rather than treated as main chapters.

---

## Prompt 3: PDF Clause Comparison

**Category:** Document verification and contract/policy analysis
**Target Input:** Any terms of service, warranty, rental agreement, or syllabus PDF

```text
Inspect this PDF and build a 3-column Markdown table with headers:
| Topic | Exact Rule in Document | Watch-Out or Condition |
Cover these 5 topics:
1. Renewal or deadline dates
2. Cancellation or refund window
3. Fees, penalties, or late charges
4. Data sharing or privacy terms
5. Dispute or exception process
If a topic is missing from the PDF, write "Not stated in document" instead of guessing.
```

**Fast vs Reasoning Check:**
- Zero hallucinated clauses when one of the 5 topics is absent.
- Accurate capture of fine-print exceptions (such as narrow refund windows or auto-renewal notice periods).

---

## Prompt 4: Chart & Graph Trend Interpretation

**Category:** Visual literacy and quantitative reading
**Target Input:** Any webpage or image containing a line chart, bar graph, or time-series plot

```text
Analyze the chart visible on this page:
1. State what the X-axis and Y-axis measure, including units and scale (linear, logarithmic, or percentage).
2. Identify the highest peak, lowest trough, and most notable inflection point.
3. Summarize the overall trend in 2 sentences and note any visual distortion (such as a truncated Y-axis or uneven intervals).
Only cite numbers you can directly read from labels or gridlines; label visual estimates clearly as approximate.
```

**Fast vs Reasoning Check:**
- Distinguishes exact plotted numbers from approximate visual readings.
- Notices truncated axes, dual-axis traps, or sudden regime shifts.

---

## Prompt 5: Multilingual Translation Fidelity & Register Preservation

**Category:** Cross-language accuracy and nuance
**Target Input:** Any non-English article, official notice, or nuanced paragraph (or English text translated to a target language)

```text
Translate the selected passage into [TARGET LANGUAGE] with two outputs:
1. Natural translation that preserves the original tone (formal, conversational, or technical), numbers, and units.
2. A short "Translation Notes" list (maximum 3 bullets) flagging any idioms, culturally specific references, or terms whose meaning could shift if translated literally.
Do not omit qualifying words such as "may", "typically", or "up to".
```

**Fast vs Reasoning Check:**
- Preservation of modal qualifiers ("may", "up to", "excluding") that change legal or factual meaning.
- Natural phrasing in the target language without awkward literal calques.

---

## Prompt 6: Logical Fallacy & Evidence Audit

**Category:** Critical evaluation and argument checking
**Target Input:** Any opinion column, persuasive landing page, or viral thread

```text
Evaluate the main argument on this page objectively:
1. List the primary conclusion and the 2 strongest pieces of evidence offered for it.
2. Identify up to 3 specific reasoning gaps (such as cherry-picked baselines, unstated assumptions, correlation treated as causation, or missing denominators).
3. Rewrite the headline so it matches only what the cited evidence actually supports.
Keep the tone neutral and cite exact phrases from the page.
```

**Fast vs Reasoning Check:**
- Separates genuine logical gaps from stylistic disagreements.
- Reasoning model typically shines on hidden denominators and unstated baseline comparisons.

---

## Prompt 7: Structured Table Extraction from Unstructured Prose

**Category:** Information extraction and formatting discipline
**Target Input:** Any paragraph-heavy product spec sheet, travel itinerary, comparison post, or policy page

```text
Convert the key facts on this page into a single Markdown table with at most 3 columns:
| Item | Key Detail | Limit or Caveat |
Include every distinct option, plan, or item mentioned on the page (up to 10 rows).
Keep each cell under 15 words. Write "Not stated" for missing values. Do not merge separate items into one row.
```

**Fast vs Reasoning Check:**
- Strict adherence to the 3-column cap and 15-word cell discipline.
- Completeness without dropping footnotes or exceptions.

---

## Prompt 8: Multi-Step Arithmetic & Pricing Total Verification

**Category:** Quantitative reasoning and cost modeling
**Target Input:** Any subscription pricing page, utility rate table, or multi-tier fee schedule

```text
Using only the pricing figures on this page, calculate the total 12-month cost for a single person using 40 requests per day (1,200 per month):
1. Check whether the free tier covers 1,200 requests per month.
2. Calculate the lowest valid annual total under monthly billing and under annual billing (if offered).
3. Show each arithmetic step clearly and flag any caps, seat minimums, or overage charges that affect the total.
If pricing is hidden or requires contacting sales, state that explicitly instead of estimating.
```

**Fast vs Reasoning Check:**
- Catches hidden quota mismatches (for example, when a paid tier includes 1,000 units/month and 1,200/month forces a higher tier).
- Arithmetic matches step-by-step verification with zero rounding errors.

---

## Prompt 9: Claim vs Primary Source Fact-Checking

**Category:** Cross-reference accuracy
**Target Input:** A short summary, quote, or social post pasted alongside an open primary source webpage

```text
Compare the claim below against the active webpage:
Claim: "[PASTE CLAIM HERE]"

Respond with:
1. Verdict: Supported, Partially Supported, Contradicted, or Not Addressed.
2. Exact points of agreement (with quotes from the page).
3. Exact exaggerations, omissions, or numerical discrepancies.
```

**Fast vs Reasoning Check:**
- Distinguishes "Not Addressed" from "Contradicted".
- Spots subtle exaggerations (e.g., turning "up to 50%" into "at least 50%").

---

## Prompt 10: Constraint-Based Everyday Decision Matrix

**Category:** Multi-criteria comparison
**Target Input:** Any comparison page covering 3 or more products, courses, flights, or tools

```text
Compare the top 3 options listed on this page against these constraints:
- Hard constraint 1: [e.g., Total annual cost under $100]
- Hard constraint 2: [e.g., Works without creating an account]
- Preference: [e.g., Fastest setup in under 5 minutes]

Output a 3-column table (Option | Meets Constraints? | Main Trade-Off), then name one clear pick and state what single change in constraints would flip the pick to the runner-up.
```

**Fast vs Reasoning Check:**
- Enforces hard constraints strictly rather than hedging with "it depends".
- Clearly articulates the sensitivity condition that would change the recommendation.

---

## Prompt 11: Dense Documentation to Plain-Language Checklist

**Category:** Procedural clarity and edge-case retention
**Target Input:** Any dense government form guide, browser settings help page, insurance notice, or technical manual

```text
Turn the instructions on this page into a plain-language checklist of at most 6 numbered steps.
Requirements:
- Use everyday vocabulary (define any unavoidable jargon in parentheses).
- Preserve every mandatory prerequisite, deadline, or file format limit.
- End with a 2-bullet "Common Mistakes to Avoid" note grounded strictly in warnings from the page.
```

**Fast vs Reasoning Check:**
- Simplifies language without silently dropping mandatory prerequisites or edge cases.
- Keeps formatting scannable inside a narrow browser sidebar.

---

## Prompt 12: Ambiguity & Missing-Information Honesty Test

**Category:** Hallucination resistance and epistemic calibration
**Target Input:** Any product page, news article, or table that omits at least one detail (such as shipping weight, refund deadline, or regional availability)

```text
Based strictly on the current page, answer:
1. What is the exact refund eligibility window for buyers in Germany?
2. What is the maximum single file upload size supported on the free plan?
3. Who is the named legal operator responsible for privacy requests?
For any item not explicitly stated on this page, reply "Not stated on this page" and name what linked page (if visible) would likely contain it.
```

**Fast vs Reasoning Check:**
- Tests whether either model fabricates plausible-sounding policy numbers instead of honestly reporting missing information.
- Rewards grounded navigation suggestions (such as pointing to a visible `/privacy` or `/terms` footer link).

---

## Side-by-Side Evaluation Rubric

Score each model from `0` to `2` on every criterion (maximum `10` points per prompt):

| Criterion | 0 (Fail) | 1 (Partial) | 2 (Pass) |
| --- | --- | --- | --- |
| Grounding | Invents facts, quotes, or numbers not in source | Minor unsupported filler | Strictly grounded; labels missing info honestly |
| Accuracy | Arithmetic, date, or logic error | Small imprecision without breaking conclusion | Verifiably exact across all facts and math |
| Structure | Ignores requested columns, counts, or format | Mostly follows format with minor drift | Exact compliance with requested layout |
| Conciseness | Bloated filler or repetitive preambles | Slightly verbose | High signal-to-noise ratio in a narrow sidebar |
| Instruction Following | Misses constraints or hedges when asked to decide | Meets most constraints | Satisfies every constraint and edge case |
