# Technical spec

The technical spec: what the system must achieve that a user wouldn't see (`TR`, in GEARS), the
architecture (`AD`) and design (`TD`) decisions, each with its reason, and the code standards
(`CS`), that new code could follow or break from anywhere. Decisions carried out in one place in
the code are comments there instead.

## T-SEC-1. Terms

- **Action.** One choice a player sends that changes a game, such as laying a tile, deploying an
  enforcer or deciding on a garrison.
- **Action log.** A game's actions, in the sequence they were applied.
- **Border position.** One of the eight half-edges of a tile where wasteland can reach the tile's
  border: NW, NE, EN, ES, SE, SW, WS and WN, clockwise from the top-left. The first letter names
  the edge and the second names the half.
- **Client.** The part of the code that runs in each player's browser. It shows the game and sends
  the player's actions.
- **Link code.** The random code in a player link that says which game and player it opens.
- **Game record.** A game's game setup, seed and action log.
- **Engine.** The part of the code that holds the game rules and the game state.
- **Player view.** The copy of a game's state that the server sends to one player.
- **Random number generator.** The seeded source of random numbers for one game.
- **Seed.** The number a game's random number generator starts from.
- **Server.** The part of the code that runs games and talks to the players' clients.
- **Tile generator.** The part of the engine that creates each drawn tile.

## T-SEC-2. Architecture decisions

**AD-1.** TypeScript in strict mode for the engine, the server and the client.

*Why:* agents write the code, so it should leave them as few options and as little to interpret as
possible. Strict static types do that. One language also lets the server and the client share the
engine and its types.

**AD-2.** React for the client.

*Why:* it's common and well known, so agents and people can work on the client easily.

**AD-3.** Vite builds the client.

*Why:* it's the usual build tool for React and TypeScript, and needs little setup.

**AD-4.** Vitest runs the tests, except the end-to-end tests (AD-111-1).

*Why:* it works with Vite and TypeScript with little setup. The end-to-end tests are left out
because they need a real browser, and Vitest runs the UI tests in jsdom, which works out no layout.

**AD-111-1.** Playwright runs the end-to-end tests, in Chromium and WebKit. An end-to-end test uses
the app in a real browser, as a user would.

*Why:* only a real browser can tell how big a button is, or whether something is cut off. The app is
for desktop browsers and the iPad's (FR-63-1), and WebKit is the engine of both Safari and Chrome on
an iPad. The software factory's image already holds Playwright and both browsers, so its runs can run
these tests with no download.

**AD-5.** Node runs the server.

*Why:* the server then runs the same TypeScript engine as the client.

**AD-6.** The code is split into three parts: the engine, the server and the client.

*Why:* it keeps the game logic apart from the network and the UI, so it can be tested on its own
(TR-1).

**AD-7.** The engine holds all game rules and the game state, including the tile generator, and
has no network code, no DOM and no React.

*Why:* the game logic must run and be tested without the server or the client (TR-1).

**AD-8.** The server and the clients talk through Socket.IO, over WebSockets.

*Why:* a WebSocket stays open, so the server can push a new player view the moment anyone acts
(FR-4). Socket.IO adds rooms, which keep each game separate (FR-2), and automatic reconnecting,
which helps a player get back into their game (FR-112).

**AD-9.** The server keeps each game as its game record, and gets the current state by replaying
the game record through the engine.

*Why:* it makes any game easy to reproduce, test and debug. Saving a game only needs its game record.

**AD-10.** The code is one npm workspace with three packages: engine, server and client.

*Why:* the server and the client both import the engine.

**AD-11.** Games live only in the server's memory.

*Why:* it's the simplest option, and a game is kept only for its game lifetime.

**AD-12.** The game ships as one container image.

*Why:* it can then run anywhere, such as on a desktop or a cloud server.

**AD-13.** One Node server process serves both the built client and the Socket.IO connections.

*Why:* there's then one thing to start and one port to open.

## T-SEC-3. Code standards

**CS-1.** Use common, well-maintained libraries, never obscure or abandoned packages.

**CS-2.** Every rule the engine carries out has a unit test.

**CS-3.** When code fails a check, such as a size limit or a lint rule, the code changes to pass
it, and the check stays the same.

*Why:* the limits keep the code modular. Raising one to fit the code takes that pressure away.

*Examples:*

- A function with too many branches becomes two functions with clear names.
- A file over the line limit becomes two modules, each with one job.

**CS-4.** A fix for a bug comes with a test that fails without the fix and passes with it.

**CS-5.** Names in code use the specs' terms, such as `GameRecord` for a game record or
`PlayerView` for a player view.

*Why:* a reader finds the code that carries out a spec item by searching for the item's terms.

**CS-6.** Data that reaches the code at runtime from outside it, such as an action a client sends
to the server, or a server setting, is parsed with a schema where it enters, and never asserted to
a type.

**CS-113-1.** A test that plays a game to reach what it checks starts from the seed whose game had
the fewest turns, among the seeds tried when the test was written, and searches for another game
only when that seed's game no longer shows what the test checks.

*Why:* each turn played on the page takes time, and so does trying many seeds each time the test
runs. The search is still there because a change to the shape catalog can change the game a seed
gives.

## T-SEC-4. Engine

**TR-1.** The engine shall run and be tested on its own, without the server or the client.

**TR-2.** The engine shall take every random choice in a game from that game's one random number
generator, including the turn order, the bounty picks and every choice the tile generator makes.

**TR-3.** When the engine replays a game record, the engine shall produce the same game state every
time.

**TD-1.** The engine takes a game state and an action, and either rejects the action or returns
the resulting game state. It meets TR-1 and TR-3.

*Why:* a function like this is easy to test, and replaying an action log is just applying each
action in turn.

**TD-2.** The random number generator is passed into the engine, which uses no other source of
randomness. It meets TR-2 and TR-3.

*Why:* tests can pass in a generator with a fixed seed and get the same game every time.

## T-SEC-5. Tile model and shape catalog

**TR-5.** The shape catalog shall put each border position on a road edge or a wasteland edge in
exactly one wasteland segment of its shape, and no border position on a bastion edge in any.

**TR-6.** The shape catalog shall include at least one shape with a bastion edge, one with a road
edge and one with a wasteland edge.

*Why:* an empty space with only one adjacent tile needs a shape with one matching edge. FR-44
makes sure such a space always exists, and a wasteland edge also matches an outpost, so this is
what lets FR-32 always find a shape that fits.

**TR-7.** The shape catalog shall give each shape a weight greater than zero.

**TR-8.** The shape weights in the shape catalog shall add up to 100.

*Why:* each weight then reads as a rough percentage of draws.

**TD-5.** The shape catalog, the shape weights and the hostile chance are kept in a data file that
the engine loads, not in code. It meets FR-22, FR-33 and FR-34.

*Why:* the weights and the hostile chance are expected to change after playtesting, and this lets
them change without touching game logic.

## T-SEC-6. Server

**TR-9.** When the server receives an action, the server shall apply it only if the rules in
F-SEC-3, F-SEC-6, F-SEC-7, F-SEC-8 and F-SEC-11 allow it.

*Why:* a client someone has changed must not be able to make an illegal action.

**TR-10.** The server shall make every draw itself, never letting a client decide what a player
draws.

**TR-11.** The server shall never send a client a game's seed or the state of its random number
generator.

*Why:* anyone who has either could predict every draw.

**TR-12.** The server shall put in each player view only the hand contents that FR-95 lets that
player see.

**TR-4.** Where the server's fixed seed setting isn't set, when a game starts, the server shall pick
the game's seed.

**TR-116-1.** Where the server's fixed seed setting is set, when a game starts, the server shall use
that setting's value as the game's seed.

*Why:* an end-to-end test has to play the same game each time.

**TR-13.** The server shall make each link code from at least 128 bits taken from a
cryptographically secure random source.

*Why:* no one can then open a player's game by guessing or changing a link.

**TR-14.** The server shall apply an action only for the player whose player link opened the
connection it came on.

**TR-106-1.** The game's container image shall serve the app over HTTP on the port that the
environment variable `PORT` gives.

**TD-11.** The game lifetime is a server setting, with FR-131's 24 hours as its default. It meets
FR-116 and FR-131.

*Why:* it can then be adjusted later without a code change.

**TD-12.** A game setup stays in the host's browser until the host starts the game, and the server
starts holding the game only then. It meets FR-116.

*Why:* the server then holds only started games, so the game lifetime covers every game it holds.

**TD-7.** Each game is its own Socket.IO room. It meets FR-2.

*Why:* a room sends each update only to the players in that game, which keeps games separate.

**TD-8.** After the server applies an action, it sends a new player view to every player in the
game. It meets FR-4.

*Why:* sending the whole player view is simpler than sending only what changed, and a game's
state is small.

**TD-13.** Zod checks data that reaches the code from outside it. It meets TR-9.

*Why:* one Zod schema gives both the check at runtime and the TypeScript type, so the two can't
drift apart. Zod is also the most common library for this (CS-1).

**TD-116-1.** The server package holds the schemas and the types of the messages between the server
and the clients, and the client imports only the types. It meets TR-9.

*Why:* the two sides then can't disagree about a message, and no server code ends up in the browser.

## T-SEC-7. Client

**TD-9.** The client imports the engine and uses it to highlight where a tile can be laid and to
offer only legal choices, with no rules logic of its own. The server's check under TR-9 always has
the final say. It meets FR-97 and FR-99.

*Why:* the highlights then always match what the server allows, since both use the same rules.

**TD-123-2.** The client finds the dead zones with the engine, from the board alone, and neither the
game state nor the player view holds them. It meets FR-123-1.

*Why:* the board already settles which spaces are dead zones, so a stored or sent copy would be a
second record of the same fact that could disagree with the board.

**TD-123-1.** Everything on the board is rendered as SVG in code, with no image files. It meets
FR-123-3.

*Why:* SVG stays sharp at any size, so everything on the board looks right as players zoom it (FR-93).

## T-SEC-8. Running the checks

**TR-111-1.** When a PR is opened or changed, or joins the merge queue, the checks workflow shall
run every end-to-end test in every browser AD-111-1 names.

**TR-111-2.** When `make check` runs, or `make test` runs with no file, the project's checks shall
leave out the end-to-end tests (AD-111-1).

*Why:* a software factory run runs `make check` many times, so they would slow each run down.
`make test` with no file leaves them out too, since the factory needs `make check` to run every test
that `make test` runs.
