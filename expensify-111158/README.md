# Expensify/App issue 111158: test and fix

Split preview stuck on "Scanning…" after creating the split fails.
Based on Expensify/App commit `d52106dd5ac97eb8ac749d4243635630a6d52ff1`.

- `SplitScanFailureReproTest.tsx`: Jest reproduction. Uses the real app code; server replies and Pusher delivery are faked. For demonstration, not written to the repo's style.
- `fix.patch`: the fix plus unit tests in Expensify's existing test files. Covers the chat preview and the split details page.

After creating the split fails, the details page no longer shows the "scan in progress" banner, "Scanning…" as the amount, or "Concierge will fill in the details for you". The amount stays locked, as before, so nobody can complete a split the server never created.

## Run it

In an Expensify/App checkout with dependencies installed, copy the test to `tests/ui/`.

Original code (the test expects the bug):

    npm test -- tests/ui/SplitScanFailureReproTest.tsx

With the fix (the test expects no "Scanning…"):

    git apply fix.patch
    FIXED=1 npm test -- tests/ui/SplitScanFailureReproTest.tsx

Not tested in the live app.
