# Spadework

**Before you dig, everyone under your yard has to say yes.**

Live: https://asthhh.github.io/spadework/ (no key needed, on a phone too, in English, Russian and Kazakh)

![A real schoolyard from the air with the gas, power, heating and fibre lines under it. Four padlocks are open, the one of the water network is shut](docs/7-real-lines.jpg)

Every pipe and cable in the ground has an owner, and every owner keeps its own map. Some publish a rough one and write on it that nobody may dig by it. Most publish nothing, so an AI that searches the web will not find them, and an owner who has not answered yet is easily taken for a yes. On 11 December 2026 [an excavator in Almaty cut a 110 kV cable](https://informburo.kz/novosti/stala-izvestna-istinnaia-pricina-blekauta-na-symbulake-ekskliuzivnye-podrobnosti-rezonansnogo-cp) because nobody had agreed the work with the power company.

Spadework asks each owner about your exact hole, on the owner's own agent site. Each one checks its own map and sends back one signed word. The spade unlocks only when all of them say yes to exactly that hole.

**Does it matter to ask everyone? On real ground, yes.** We tried 229,743 trees on all 476 primary school grounds of greater Lyon, against the open maps of the gas, power, heating and fibre networks. Of the spots that got a no, **90% had exactly one owner against, while the other three said yes** ([how it was counted](lyon/README.md#the-numbers)).

## Try it in one minute, no key

1. Open the site and press **Ask all 4 owners**. Town Gas says the fence is too close.
2. Press **Ask its agent why** at its padlock. The front desk calls the agent on the gas company's own site, and what it says appears beside the lock. The site lends a small model for a few questions a day, and your own key works too.
3. Press **Move it there and ask again**. All four locks open. **Show what was under me** shows the gas pipe in three of the holes you drew first.
4. Press the six buttons under **Try to break it**: a silent company, a fake yes, an edited answer, a yes taken back.
5. Press [**A real schoolyard**](https://asthhh.github.io/spadework/?at=lyon) at the top. A tree is drawn in the sandy corner. Ask, move it, and press **Show the real lines**.
6. Press **Try the whole yard**. Four desks answer for some 940 spots in about two seconds, and none of them sends its map.

| | |
| --- | --- |
| ![A fence of eight posts. Town Gas says move, the others say yes, and an arrow shows a place that suits all four](docs/1-gas-says-move.png) | ![Every spot of the schoolyard: white where four desks say yes, else in the colour of the one that says no](docs/8-the-whole-yard.jpg) |
| ![The lawn lifted: pipes, the first holes and a side view](docs/2-under-the-lawn.png) | ![A permit for the gate with a QR code](docs/4-permit.png) |
| ![A signed yes from a look-alike site is refused](docs/3-a-fake-yes.png) | ![The desk of Town Power with its private map](docs/5-the-owners-desk.png) |

## A real schoolyard

The practice street is invented, and it says so. The schoolyard is not: a primary school ground in greater Lyon on an aerial photo, with the lines that its gas, power, heating and fibre networks publish as open data. City gardeners plant trees in such yards every winter.

Four stand-in desks answer there, each from one open map. They are not the companies, so their yes is no permission. The fifth owner is the water network. It publishes no map and has no desk, yet the city's survey found 41 of its covers around this yard. So the spade never unlocks there, and that is the point: a map somebody collected would look complete, and the lock knows that it is not. One folder made with the kit would change that.

Below the grass the page shows all 476 grounds of the count side by side, each with its real lines. Point at one to read what lies inside, click to go closer.

![All 476 primary school grounds of greater Lyon in rows, each with the gas, power, heating and fibre lines that four networks publish](docs/9-every-ground.jpg)

[lyon/README.md](lyon/README.md) has the sources, the licences and the numbers.

## Five sites, not one

| | |
| --- | --- |
| [asthhh.github.io/spadework](https://asthhh.github.io/spadework/) | The yard, the lock, the front desk and its two helpers |
| [town-gas](https://town-gas.jamaltopimbakaif.workers.dev/), [town-water](https://town-water.jamaltopimbakaif.workers.dev/), [town-power](https://town-power.jamaltopimbakaif.workers.dev/), [town-fibre](https://town-fibre.jamaltopimbakaif.workers.dev/) | Four practice owners. Each has its own address, server, database, signing key and agent |

The owners' maps and keys stay on their servers. A signing key is made there on the first question and is never sent anywhere, so not even this repository holds one that the town's list would accept. Every visitor gets a street of their own, so nobody can spoil the town for the next one. When the servers are down, the spade stays locked, and the page offers to practise with [copies in the browser](https://asthhh.github.io/spadework/?owners=here). The four stand-ins of the schoolyard are folders of the first site, with maps that are open anyway.

## How it works

1. **One exact hole.** The job becomes shapes in longitude and latitude, a depth, a tool and days. Together they have a fingerprint.
2. **One round of questions.** Every owner gets the same question, with up to 64 nearby places added. Each answers `clear`, `move`, `visit` or `withdrawn`, and ticks the nearby places that suit its own lines. The page keeps the places that all of them ticked. Nobody has said where a line is.
3. **A lock nobody can set.** `open` is not stored anywhere. It is worked out from the signed answers each time: [a pure function](js/permit.js) on the page, [a view](contract/permit.sql) in a database. Silence, a broken server, an unknown key, an edited word, another hole or a passed date all mean locked.
4. **Changing one's mind.** An owner signs a new answer, and the page locks again and says stop. Old answers are never edited or deleted.
5. **A permit that travels.** The question and the notes fit into a link and a QR code. Whoever opens it checks the signatures again.

The formats are written down in [contract/README.md](contract/README.md), with [examples](contract/examples.json) and a [test for any owner's server](contract/check-owner.mjs).

## The agents

![A talk with the agents beside the real schoolyard. The visitor wants the tree in the east, away from the buildings. An arrow shows the place the agents found, 79 m away, the fibre network's agent speaks at its padlock, and under the chat stands the lock's own line: Locked. 3 of 5 say yes.](docs/6-say-it.jpg)

The talk stands beside the yard and the locks, so what the agents do can be watched while they do it: the hole moves, the padlocks turn, and an owner's agent speaks at its own lock.

| Agent | What it does | What it cannot do |
| --- | --- | --- |
| `front_desk` | Takes the visitor's words, calls the others, explains the answers | Open the lock |
| `job_clerk` | Turns "eight posts on the left, 80 cm" into an exact job, asks for what is missing | Choose a depth or a size: the page reads the visitor's words too, and nothing that nobody said gets through |
| `mover` | Finds a place that all owners accept and that suits the visitor's wish: away from the apple tree, or in the east of the schoolyard, where it tries the whole ground. Moves the job there when the visitor agrees | Make up a place: the page looks up the one that was agreed to, and refuses any other |
| `gas_desk`, `water_desk`, `power_desk`, `fibre_desk` | Each on its owner's own site: explains its answer and names every change that would get a yes | See the asker's name, give away the map, or answer differently from its own check |
| `lyongas_desk`, `lyonpower_desk`, `lyonheat_desk`, `lyonfibre_desk` | The same for the schoolyard, from an open map | Speak for the company, or call its yes a permission |

The exact hole goes to an owner's agent, and the signed note comes back, as private data (`sly_data`) that no model reads. In a scripted run of all agents, none of 35 model requests held a signature or a coordinate. The model can talk, choose and ask. It has no tool that unlocks anything, because no such operation exists. Under its newest answer stands the lock's own line, worked out from the signatures, so a model never has the last word.

**A small free model runs all of this**, so the page leaves it little to get wrong. Every message starts with a line that says what the locks say at that moment, so nothing has to be remembered. The page reads the visitor's sentence too: the depth, the days, the wish, the place that was agreed to. A desk's answer holds every change that would get a yes, so its agent has nothing to try out. And when the model stays silent for a few seconds, the same request goes out once more.

The visitor is asked before the owners are, before each owner's agent is called, and before "I start digging" is written down.

Other agent sites can call `https://asthhh.github.io/spadework/spadework`: `check_permit` says whether a permit link is good today, `owners_here` names who must be asked, and who has no desk. [examples/digger-hire](examples/digger-hire/) is a shop that keeps its keys until the permit is open.

## If you own something in the ground

```
node owners/kit/new-desk.mjs heat "Town Heat" "the heating pipes"
```

Add your lines as a table (`wkt,depth_cm`, which QGIS saves with Export, CSV, AS_WKT) and your rules, and the kit answers for you. Leave a depth empty when nobody knows it: the line then counts for every hole. Two servers keep the map and the key on your side:

- [owners/kit/server](owners/kit/server): Cloudflare Workers and D1, free to start. `npx wrangler deploy --config owners/heat/wrangler.toml` puts the site, the agent and the server at one address and makes the database. The four practice owners run on it.
- [owners/kit/server-cs](owners/kit/server-cs): C# on .NET 8 and SQLite, no packages: `dotnet run --project owners/kit/server-cs -- owners/gas`

Both pass the same test, and on 300 random holes per owner both gave exactly the answers of the kit in the browser. The heaviest question the format allows takes about 2 ms to work out.

## What was checked

`node --test "tests/*.test.mjs"` runs 36 tests, the owners' and the model's servers included. `node eval/schools.mjs` and `node eval/holes.mjs` repeat the numbers below ([schools.json](eval/schools.json), [holes.json](eval/holes.json)) with the code the site runs.

| 229,743 trees on 476 real school grounds, against four open maps | |
| --- | --- |
| Somebody says no | 4.0% |
| Of these, exactly one owner says no and the other three say yes | 90.1% |
| Of these, missed when only the gas network is asked, or only the power network | 79.8%, 32.1% |
| Of these, saved by one round of questions and a move of up to 3 m | 76.0% |

Open maps show the mains, seldom the branch to a building, and nothing of the water. The real share of noes is higher.

| 20,000 made-up holes in 800 made-up yards | |
| --- | --- |
| Went into a line when nobody was asked | 10.4% |
| Still did when silence counted as a yes and owners were late one time in ten | 1 in 215 |
| Refused as drawn | 28.9% |
| Of these, saved by one round of questions | 83%: 56% by a move of 1.3 m on average, 27% by a smaller depth |
| Unlocked holes that touched a line on the owners' maps | 0 of 19,009 |
| The same if every map were off by 0.5 m | 1.3% |

- A hijacked agent, played by 20,000 random moves with forged, stolen, old and foreign notes, never opened the lock without four real yeses.
- 40 hostile texts, tried in every field of an answer, opened nothing.
- The page and the database agreed on the lock in 3,000 random cases.

The numbers from the made-up yards show that the way of asking works. They are no forecast of accidents: the town, the holes and the lateness are invented.

**The agents with a real model.** `eval/talk.js` types messages in three languages into the live chat and judges what happened on the page, not the words: the job that is drawn, the place it moves to, the lock, the calls that were made. On 30 December the fourteen talks ran twice with the lent GLM-4.7-Flash, and 28 of 28 came out right, half of them within 7 seconds ([eval/talk.json](eval/talk.json)). The words can still be off: one answer in Kazakh said that two owners had not answered, when they had said no. The padlocks and the line under the chat showed it right. Earlier versions missed up to three in fourteen. A model moved the job to another place than the one it had offered, answered from memory without a look at the locks, or tried one depth after another until its steps ran out. Each time the cure was to take that step away from the model.

## What it cannot do

- It cannot know whether an owner's map is right. A yes means "nothing of ours on our map", never "safe". Dig the first hole by hand.
- It asks only the owners on the list.
- The practice street, its four companies, their lines and their rules are invented. In the schoolyard the place and the lines are real, the desks are not. Before a real hole, call the owners. In the US that is 811, in France [the guichet unique](https://www.reseaux-et-canalisations.ineris.fr).
- Enough questions would draw an owner's map. So a desk answers for at most so many different holes per address and day. Only the stand-ins, whose maps are open, let anyone try a whole yard.
- The four live owners are practice companies, so the code of their desks is the word `practice` and anyone may sit there. A real owner sets its own.
- Someone who opens a permit without a connection sees the last signed word, not a yes taken back this morning. The page says so.

## Run it

```
node tools/serve.mjs            # http://localhost:8080/spadework/
```

No build and no packages. After a change to `core/near.c` run `core/build.sh` (clang). After a change to a `.hocon` file run `build_network.mjs` from [agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

| Folder | |
| --- | --- |
| `contract/` | The formats, the reference code, the SQL rule, examples, the server test |
| `core/` | `near.c`: how far a hole is from a line, compiled to WebAssembly |
| `js/`, `css/` | The page: job, question, lock, yard, permit, three languages |
| `owners/` | Four practice owners and the kit they run on, server included |
| `model/` | The server that lends visitors a small model, inside a free daily allowance |
| `town/` | The invented street and the town's list of owners |
| `lyon/` | The real schoolyard: photo, ground, list of owners, sources, and the 476 grounds of the count |
| `spadework.hocon`, `site-actions.js`, `bridge/` | The agents and what they may do |
| `runtime/` | The hackathon's browser runtime, unchanged |

## Credits

Code: MIT. The browser runtime in `runtime/` comes from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under its own [license](runtime/LICENSE.txt). Letters: [Overpass](https://github.com/RedHatOfficial/Overpass), SIL Open Font License. QR code: [lean-qr](https://github.com/davidje13/lean-qr), MIT. Photo, lines and grounds of the schoolyard: open data of Métropole de Lyon, GRDF, Enedis and IGN under the Licence Ouverte, listed in [lyon/README.md](lyon/README.md). Damage figures: [Kazinform](https://www.inform.kz/ru/kazahtelekom-predlozhil-uzhestochit-nakazanie-zapovrezhdenie-liniy-svyazi-50e0ce7a) and [Water Finance & Management](https://waterfm.com/report-underground-utility-damage-costs-america-83-2-billion-a-year/).
