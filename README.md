# Dust Law

A tile-laying game for 2 to 5 players, played online in the browser.

The old world is gone. What's left is dust, broken roads and a few walled bastions where law still
means something. Each player commands a squad of enforcers. Players build the wastes one tile at a
time and send enforcers to claim what they build. Finished territory pays. Unfinished territory
pays nothing.

## Why this project exists

Dust Law is a practice project for issue-driven development with coding agents. It only needs to
be good enough for a small group to play and test. Clarity and correctness matter more than
polish.

## Setup

Run `make setup` to install the packages, then `npx lefthook install` once to add the pre-commit
hook, which runs `make check`.

The end-to-end tests in `e2e/` use the demo in real browsers, and `make check` leaves them out. Run
`npx playwright install` once to download the browsers, then `npx playwright test` to run them all.

## Demo

The demo is a page for looking at the game while it's being built. Three test players, Red, Blue and
Green, play a whole game of 10 tiles each, from the start tile to the winners, and you make every
player's choices. Pick a tile from the hand, rotate it, and tap a highlighted space to lay it. Then
deploy an enforcer or skip, and choose any garrisons. The demo scores, draws and starts the next turn
on its own. When no tile in the hand fits, tap one to discard it. Reload the page to start another
game. The demo has no server, and it isn't part of the game.

Each merge to `main` puts the newest demo up at <https://dust-law.projects.jjk3.com>.

To run the same container image on your own machine, build it, start it, and open
<http://localhost:8080>:

```bash
docker build -t dust-law .
docker run --rm -e PORT=8080 -p 8080:8080 dust-law
```

To build the demo without the image, run `npm run build:demo -w packages/client`, which puts it
into `packages/client/dist/demo`. Serve that folder with any web server, and open `demo.html`.
`make check` deletes the folder, so build the demo again after it.

## Docs

- [Functional spec](docs/functional-spec.md): what the game does, including every rule.
- [Technical spec](docs/technical-spec.md): how it's built.
- [Blueprints](docs/blueprints/): plans to build from, retired once the code exists.
