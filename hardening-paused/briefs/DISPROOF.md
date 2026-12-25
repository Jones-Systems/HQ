# Disproof brief (phase 2)

Your job is to prove the finding WRONG. You did not write it, so do not defend it. The first brief ($S/BRIEF.md, S=/tmp/claude-0/s/438329747010/scratchpad) still applies: workspace, `heavy` for heavy commands, no pushes, no fixes.

For each finding, in this order:
1. Read the code yourself before you read the finding's reasoning. Can the trigger really happen in the shipped app or service, through callers that exist? Trace it from a real entry point.
2. Is the behaviour deliberate? Check comments, docs, tests and `git log -S` / `git blame`.
3. Run the reproduction in YOUR worktree: copy the test there (the owner may be editing theirs), run it, then remove your copy. Does it fail for the stated reason, or because of its own set-up, stubs or timing? For a speed claim, run the measurement again and judge whether the scenario is realistic.
4. Is it already covered by an open PR? The heads are in the shared repository as refs/pr/<number>: `git show refs/pr/333:<path>`.
5. Is the proposed fix the smallest right one? What would it break? Name callers and tests that rely on the present behaviour. Is there a second place with the same fault?

Give one verdict per finding: CONFIRMED, CONFIRMED BUT (smaller severity, different cause or different fix), or REFUTED, with evidence: the command and its output, or file and line. If you cannot tell, say so.
Append each verdict to $S/disproof/<area of the finding>.md as soon as you have it. Return a short summary as your final message.
