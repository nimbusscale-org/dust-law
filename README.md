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
game. The demo isn't part of the game.

To play from separate browsers, press "Start a game on the server", at the end of the demo's panel.
It starts a game for two players, Red and Blue, with 10 tiles each, and shows a player link for each
one. You're Red, the host. Open your own link, and send Blue's to someone else, or open it in another
window. The page shows the links only once. The server keeps each game for 24 hours, and loses every
game when it stops.

Each merge to `main` puts the newest demo up at <https://dust-law.projects.jjk3.com>.

To run the same container image on your own machine, build it, start it, and open
<http://localhost:8080>:

```bash
docker build -t dust-law .
docker run --rm -e PORT=8080 -p 8080:8080 dust-law
```

To run the server without the image, build the demo and the server, start the server from the repo's
root, and open <http://localhost:8080>:

```bash
npm run build:demo -w packages/client
npm run build -w packages/server
PORT=8080 node packages/server/dist/bundle/main.mjs
```

`make check` deletes the built demo, so build it again after it.

The server reads these environment variables:

- `PORT`: the port to listen on. It's required.
- `GAME_LIFETIME_HOURS`: how many hours the server keeps a game. It's any number above 0 and up to
  596, and 24 when it isn't set.
- `FIXED_SEED`: a whole number that every game uses as its seed. It's for tests only, since anyone who
  knows it can predict every draw.

## Docs

- [Functional spec](docs/functional-spec.md): what the game does, including every rule.
- [Technical spec](docs/technical-spec.md): how it's built.
- [Blueprints](docs/blueprints/): plans to build from, retired once the code exists.
