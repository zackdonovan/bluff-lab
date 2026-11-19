# validated match replay

new matches record every accepted action, including responses, influence losses, exchange selections and dice round advances. the table can open a replay directly in the same tab or export it for later import. decision notebooks remain a separate export.

## format

```json
{
  "schema": 2,
  "game": "dice",
  "seed": 42,
  "startingPlayer": 0,
  "actions": [
    {"player": 0, "action": {"type": "bid", "quantity": 1, "face": 2}},
    {"player": 1, "action": {"type": "challenge"}},
    {"player": null, "action": {"type": "next-round"}}
  ]
}
```

Coup uses `game: "coup"` and its existing action objects. dice traces remain heads-up. Coup traces optionally include `players`, an ordered array of 2–6 seat names; omitted means the original two-seat format. each name must be nonblank, at most 48 characters and contain no control characters. actors, targets and first player must be valid seat indices. the trace does not embed an asserted winner as authoritative state; rules and the seed determine the outcome. partial traces are allowed and explicitly labeled incomplete. version 1 review-only exports cannot be reliably reconstructed and are rejected with an explanation. pre-trace saved matches remain playable but require a new match for replay recording.

## validation and limits

- file limit 1 MB, at most 2,000 actions.
- unsigned 32-bit seed, valid starting seat, strict action shapes, bounded faces/quantities/targets/indices.
- every action is validated against the reconstructed current state. illegal raises, wrong turns, impossible round advances and actions after termination reject the file.
- importer does not execute file content or trust asserted outcomes. UI renders imported labels through text content.
- frame views exclude hidden opponent dice and unrevealed opponent roles. rewinding from a reveal hides them again. Coup exchange pools are shown only to their owner; replaced proved cards return to being hidden.
- dice reference advice is computed from the information available before the player's decision, not from the eventual reveal.
- per-frame public logs are capped to the most recent 20 entries, avoiding quadratic growth in stored replay snapshots.

**the export seed is sufficient to reconstruct hidden game state.** this is intended for solo post-game analysis, not secure competitive live sharing. never treat the replay file itself as information-private merely because the viewer masks its display.

## test evidence

eleven replay tests reconstruct 100 complete dice matches and 40 Coup traces, compare resulting resources/outcomes, check temporal information masking, ensure incomplete traces stay incomplete, reject malformed/oversized/legacy data and show that a forged winner field does not override engine results.

desktop and 333 CSS-pixel Chromium tests verify exported-file import, direct in-session review, previous/next, keyboard timeline slider, sequence links, hidden-hand restoration on rewind, Coup role/coin reconstruction and incomplete labeling. other browser engines remain untested.

Multi-seat coverage additionally replays 50 complete 2–6-seat matches and compares every frame to the player-0 observation, including masked roles and resource counts.
