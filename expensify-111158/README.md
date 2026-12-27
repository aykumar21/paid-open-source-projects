# Expensify/App issue 111158: test and trial fix

Split preview stuck on "Scanning…" after creating the split fails.
Based on Expensify/App commit `d52106dd5ac97eb8ac749d4243635630a6d52ff1`.

- `SplitScanFailureReproTest.tsx`: Jest reproduction. Uses the real app code; server replies and Pusher delivery are faked.
- `trial-fix.patch`: trial fix for the chat preview only. The split details page (banner and amount field) is not covered.

## Run it

In an Expensify/App checkout with dependencies installed, copy the test to `tests/ui/`.

Original code (the test expects the bug):

    npm test -- tests/ui/SplitScanFailureReproTest.tsx

With the fix (the test expects no "Scanning…"):

    git apply trial-fix.patch
    FIXED=1 npm test -- tests/ui/SplitScanFailureReproTest.tsx

Not tested in the live app. Before using this in a PR, tidy the test's types and formatting, sort the imports, and run lint and typecheck.
