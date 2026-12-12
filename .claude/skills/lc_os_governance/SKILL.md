---
name: lc_os_governance
description: Apply Living Context Operating System (LC-OS) project governance (Adoption Levels 0-4, Running Document, Canonical Numbers, Failure Log, Repair Protocol, Challenge Protocol, and Failure Taxonomy) from LivingFramework/LC-OS-Project.
metadata: {"source":"https://github.com/LivingFramework/LC-OS-Project","license":"CC-BY-4.0"}
---

# LC-OS Governance & Project Reliability Skill

Source: `https://github.com/LivingFramework/LC-OS-Project` (CC BY 4.0)

Core principle: **add structure only when it protects the work more than it burdens the user.**
*"Stability is not the absence of failure; it is the capacity for visible, structured repair."*

## 1. Adoption Levels (Choose Lightest Fit)

- **Level 0 — Native AI Workspace Only**: Short, low-risk work; few/no numbers; no auditability needed.
- **Level 1 — Light LC-OS**: Multi-session work where decisions must persist -> `Running Document` + optional `Canonical Numbers`.
- **Level 2 — Governed LC-OS**: Accuracy, numbers, citations, or recurring failures matter -> `Running Document`, `Canonical Numbers`, `Failure Log`, lightweight `Repair Protocol`, occasional `Stability Ping`.
- **Level 3 — Full LC-OS**: Long-running, multi-domain, high-stakes work -> `Strategy Master` + full Level 2 + `Challenge Protocol` + `Affective Governance`.
- **Level 4 — Research / Audit Mode**: Must be reconstructable or formally audited -> full Level 3 + `TraceSpec` + explicit versioning and preserved logs.

Decision rule: Start one level lower if unsure; escalate only when repeated context loss, numeric drift, hidden failures, or trust loss appear.

## 2. Core Artifacts (Minimal Templates Bundled in `templates/`)

1. **Running Document** (`templates/running-document-template.md`): Single live source of current objective, decisions made, constraints, open questions, and corrections.
2. **Canonical Numbers** (`templates/canonical-numbers-template.md`): Single source of truth for budgets, dates, rates, assumptions, targets, and calculations (prevents numeric drift).
3. **Failure Log** (`templates/failure-log-template.md`): Visible record of recurring failures, root cause, repair applied, and prevention rule.

## 3. Repair Protocol

```text
Stop -> Diagnose -> Rollback -> Note
```

1. **Stop**: Halt compounding changes as soon as drift, broken assumptions, or inconsistency appears.
2. **Diagnose**: Classify via the 6-category Failure Taxonomy (Context & Memory Drift, File & Version Divergence, Numerical Reasoning Errors, Governance & Boundary Violations, Citation/Source Drift, Tool/Execution Drift).
3. **Rollback**: Restore the last verified canonical state or file version.
4. **Note**: Record the root cause and guardrail in the Failure Log / Running Document so it does not recur.
