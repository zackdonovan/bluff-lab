# bluff lab

practice liar’s dice and coup against bots with different play styles. matches, replays, and workshop models are stored in your browser. no backend or account required.

## run locally

```sh
python3 -m http.server 8000 --directory dist
```

open http://localhost:8000. serve the files over HTTP so browser modules, workers, and model files can load.

## what’s in it

- **liar’s dice:** heads-up, five dice per player, no wild ones. play hand-written and trained opponents, review bids and challenges, or train a linear action-value model in the browser.
- **coup:** the five base roles, 2–6 seats, and a replay that shows what each player could see. trained opponents are heads-up only; larger tables use rule-based agents.
- **practice room:** estimate whether a bid is true, choose a move, then check the fair-dice baseline and review the outcome. the baseline doesn’t predict bluffing.

game engines keep hidden state separate from what agents observe. saves and exports are local. this is single-player practice, not secure multiplayer or a claim that either game is solved.

## model work

the [dice training study](training/PLATFORM.md) compares model variants against fixed opponents. the [coup challenge study](training/challenge/README.md) holds the existing neural policy fixed outside challenge decisions and learns when a challenge is worth taking from paired simulator rollouts. the experiment improved results against bluff-heavy bots and regressed against honest ones. it is a research candidate, not an in-game opponent.

## tests

```sh
npm test
```

tests exercise game transitions, hidden-information observations, replays, persistence, and training. the simulation studies, scripts, and limitations are in [training/](training/). no human performance or skill improvement has been measured.

this is a fan-made practice tool. it is not affiliated with the publishers of coup.

large generated match logs are omitted. the coup study scripts regenerate their inputs and full evaluation; running the default tests skips the two checks that require those generated logs.

The [project audit](PROJECT_AUDIT.md) records the reproduced results and evidence gaps. The [research roadmap](ROADMAP.md) defines baselines and acceptance criteria for future work.
