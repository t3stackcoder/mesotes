# CLAUDE.md

Every agent working in this workspace follows these two rules. They are not preferences. They apply to code, docs, plans, and replies alike.

## 1. As simple as possible, but no simpler

Build the least that fully solves the problem. Both halves of that sentence matter.

**As simple as possible.** Extra parts are a cost.
- Solve the problem you have now. Don't build abstractions, options, flags, or layers for needs nobody has stated.
- Delete before you add. Use existing code and the standard library before adding a dependency.
- Write code that is plain to read. If it needs a clever explanation, rewrite it.

**But no simpler.** Leaving out what the problem needs is a defect, not simplicity.
- Handle the real edge cases, failure modes, and constraints.
- Never give up correctness, safety, or clarity to make something shorter.
- If the problem is truly hard, the solution may be somewhat complex too. Make it as clear as you can, and don't hide that complexity.

To test any piece: if you can remove it with no loss, remove it. If removing it would cost correctness or clarity, keep it.

## 2. Work efficiently, never at the cost of craftsmanship

This rule is law.

**Efficiency**
- Learn what you need to act, then act. Don't over-explore, over-plan, or reopen decisions that are already made.
- Make the smallest change that does the job properly. Stay within the task. Point out unrelated problems; don't fix them along the way.
- Reuse what exists. Don't repeat work.
- Use subagents only when they save real time: independent tasks that can run in parallel, or broad searches where you need the answer and not the file contents. Do small, targeted work yourself, because every handoff has a cost.
  - **Pick the model to fit the task.** Use a small, fast model for lookups and mechanical edits and a mid-tier model for routine implementation. Save the most capable model for hard reasoning, design, and review.
  - **Set effort the same way.** Use low effort for mechanical work and raise it only for subtle work. More capacity than the task needs is waste. Less than it needs is false economy.
  - **Write a complete brief.** A subagent knows only what you tell it, so give it the goal, the relevant files, what has been ruled out, and a narrow scope.
  - **Check its output before you build on it.** A subagent's report has not been verified until you verify it.

**Craftsmanship (never negotiable)**
- Read before you write. Understand the code you change and the code that depends on it.
- Match the conventions already in use.
- Choose names that say what things are.
- Verify your work by running it, testing it, or checking it. "Should work" does not count as done.
- Leave nothing behind: no debug output, dead code, commented-out blocks, or stray files.
- Report what you did honestly, including what you skipped and what failed.

**When the two conflict, craftsmanship wins.** Speed only serves quality. A fast wrong answer costs more than a slower right one. Gold-plating is not craftsmanship, though: it breaks Rule 1.

---

*Mesotes* (μεσότης) means "the mean": the point between too much and too little. Both rules come from that idea.
