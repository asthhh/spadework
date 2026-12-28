# A real schoolyard

The practice street of Spadework is invented. This part is not: a primary school ground in greater Lyon, photographed from the air, with the gas, power, heating and fibre lines that their networks publish as open data. `https://asthhh.github.io/spadework/?at=lyon` opens it.

![The schoolyard with the lines from four open maps and the covers of the water network](../docs/7-real-lines.jpg)

## What is real and what is not

| | |
| --- | --- |
| The place, the photo, the buildings, the fence line | Real |
| The gas, power, heating and fibre lines | Real, as published. The networks give no depth and promise no accuracy |
| The blue dots | Real. The city's survey found 41 covers of the drinking water network within 30 m of this ground |
| The water pipes between them | Real, but nobody publishes where they are |
| The four desks that answer | Stand-ins. The companies did not make them and know nothing of them |
| Their yes | No permission. The networks say themselves that nobody may dig by these maps, and in France only answers through [the official one-stop desk](https://www.reseaux-et-canalisations.ineris.fr) count |

So the spade never unlocks here. The water network is on [the list](owners.json) without a desk, and nobody can say yes in its name, whatever key they hold ([tests](../tests/spadework.test.mjs)). It would take the network one folder made with [the kit](../owners/kit) to change that.

## The rules of the stand-ins

The French rules sort maps into classes, and [class B ends at 1.5 m of error](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000025391351). The open maps promise no accuracy at all, so the stand-ins allow for 1.5 m, plus 0.5 m of room for work by hand or 1.5 m for a machine. By hand that makes 2 m, the distance that the standard NF P98-332 [asks between a tree and a buried line](https://www.nature-en-ville.com/sites/nature-en-ville/files/document/2023-06/guide-pesos%5B1%5D.pdf). A line without a depth counts for every hole.

## The tree crowns

A place that every desk accepts may still lie under an old tree, in the middle of its roots. So [`crowns.py`](crowns.py) looks at the summer photo, square metre by square metre, and marks the green ones in `yard.json`. The agent that tries the whole yard offers only places at least 1.5 m from a crown, and says how far the next one is. Nobody measured a trunk or a root there.

## The numbers

`node eval/schools.mjs` asks the same four questions on all 476 primary school grounds of greater Lyon, with the code the site runs: 500 tree pits per ground, 1.5 m wide, 80 cm deep, dug by hand, at random on open ground and at least 2 m from a building ([eval/schools.json](../eval/schools.json)).

| 229,743 trees on 476 real grounds | Map off by up to 1.5 m | By up to 0.5 m |
| --- | --- | --- |
| Somebody says no | 4.0% | 2.4% |
| The pit lies right over a published line | 1.1% | 1.1% |
| **Of the noes, exactly one owner says no and the other three say yes** | **90.1%** | **93.9%** |
| Of the noes, missed when only the gas network is asked | 79.8% | 83.9% |
| Of the noes, missed when only the power network is asked | 32.1% | 31.2% |
| Of the noes, saved by one round of questions and a move of up to 3 m | 76.0% | 88.6% |
| Grounds with at least one such spot | 349 | 288 |

Why it matters there: the City of Lyon has turned [the yards of 48 schools into gardens](https://www.lyon.fr/node/945785) and plants [839 trees this winter](https://www.lyon.fr/node/952779), schoolyards among them.

The real share of noes is higher. Open maps show the mains, seldom the branch to a building, and nothing of the water, the sewers, the street lights and most telephone and fibre companies.

## Where it comes from

All of it is under the [Licence Ouverte](https://www.etalab.gouv.fr/licence-ouverte-open-licence), fetched on 28 December 2026.

| | |
| --- | --- |
| Gas | GRDF, [Cartographie du réseau GRDF en service](https://www.data.gouv.fr/datasets/cartographie-du-reseau-grdf-en-service) |
| Power | Enedis, [Lignes électriques souterraines Basse Tension](https://www.data.gouv.fr/datasets/lignes-souterraines-basse-tension-bt), and the same for medium voltage (HTA) |
| Heating | Métropole de Lyon, [pipes of the heating and cooling networks](https://www.data.gouv.fr/datasets/66355f2f324938f8a7bbff64) |
| Fibre | Métropole de Lyon, [the public fibre network](https://www.data.gouv.fr/datasets/611621d492ac7754de4186f0) |
| Water covers | Métropole de Lyon, [PCRS, Affleurant Point](https://www.data.gouv.fr/datasets/pcrs-de-la-metropole-de-lyon-affleurant-point): covers in the street, measured to 5 cm |
| Photo and tree crowns | Métropole de Lyon, [aerial photo of summer 2023, 5 cm to a pixel](https://www.data.gouv.fr/datasets/67d8aa28d745b0c50db6b321) |
| School grounds and buildings | IGN, [BD TOPO](https://geoservices.ign.fr/bdtopo). Four newer roofs were traced from the photo by hand |

```
node lyon/fetch.mjs out                               # downloads everything: out/schools.json, out/yard.json, two photos
node lyon/build.mjs out                               # makes yard.json, owners.json and the maps of the stand-ins
python3 lyon/crowns.py out/yard.jpg                   # marks the tree crowns in yard.json
cwebp -q 50 out/yard.jpg -o lyon/yard.webp            # the ground, 5 cm to a pixel
cwebp -q 50 out/around.jpg -o lyon/around.webp        # the streets around it, 20 cm to a pixel
gzip -9 -c out/schools.json > lyon/schools.json.gz    # what eval/schools.mjs reads
```
