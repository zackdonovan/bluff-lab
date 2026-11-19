# guided first session

`session.html` is a self-contained entry path, separate from the open-ended calibration room and model-based replay analysis. It asks for six probability estimates and legal actions, grouped into three immediate pairs:

1. make a read and lock a legal move;
2. review known support, required hidden matches, exact fair-dice probability and one independently sampled outcome;
3. try a fresh scenario with the same counting structure;
4. finish with a descriptive summary, optionally saved locally or exported.

The three regimes require at least one of five hidden dice, two of four, and three of five to match. Within each pair, the target face and visible hand change while the exact reference probability stays fixed. Layout/bid generation and hidden sampling use separate deterministic streams. The synthetic bid is not selected based on the hidden hand, so fair-dice probability is the appropriate exercise reference. This is not a posterior inferred from strategic human bidding.

## what feedback means

The primary summary reports absolute percentage-point distance from the exact fair-dice probability. It does not score an action as optimal. The export also includes Brier scores against the sampled outcomes, but the screen deliberately emphasizes the known probability reference rather than rewarding a lucky outcome. Matched examples are meant to support understanding, not measure lasting learning. Remembering the previous explanation is expected; six related examples are not an improvement study or human-strength benchmark.

## local state and privacy

Active progress auto-resumes on the same browser, including whether an answer was locked and awaiting review. The optional saved summary is separate and retains only the most recently saved complete session. Restart replaces active progress but leaves that saved summary. Clear removes only the guided session and summary, not games, model candidates or calibration history. Export is a local JSON download; no app backend or telemetry receives responses.

Saved state contains a seed and canonical answers, not trusted computed scores. `validateSession` reconstructs encounters from the seed and validates phases, bounds and legal actions. Unknown fields and forged derived scores are rejected. This is reproducible practice, not an anti-cheating test: a knowledgeable person could reconstruct seeded outcomes from stored state. Storage errors are visible; an unavailable browser store does not prevent in-memory play. Cross-tab changes pause active controls rather than silently overwriting newer progress.

## verification

Eight module tests cover immediate matched pairs, distinct visible hands, equal probabilities, legal engine challenges, independent-stream smoke checks, every-phase resume, invalid/forged records and duplicate-transition guards. Full browser-flow QA and the aggregate run are recorded in `QA.md`; this does not substitute for a human usability study or cross-browser accessibility audit.
