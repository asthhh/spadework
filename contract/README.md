# The contract

Four small JSON formats, so that a site which wants to dig and an owner who has lines in the ground can talk without knowing each other's code. `dig.js` is the reference, `examples.json` has questions with the fingerprints and notes they must give, and `check-owner.mjs` tests any owner's server.

## 1. The town's list: `dig-owners/1`

Who must be asked, and whose signature counts. The town (or a 811 centre, or a ministry) keeps it. Nobody else can add an owner.

```json
{ "v": "dig-owners/1", "town": "Buoy Lane, Null Island",
  "owners": [{ "id": "gas", "name": { "en": "Town Gas" }, "site": "./owners/gas/", "network": "gas_desk",
               "area": [[0.0009, 0.0008], [0.0028, 0.0014]],
               "keys": [{ "kid": "gas-practice-1", "kty": "EC", "crv": "P-256", "x": "…", "y": "…" }] }] }
```

`area` is the box, longitude and latitude, where this owner has anything at all. That is the only thing an owner has to make public.

An owner without `site` and with empty `keys` is known, but has no desk yet. It stays on the list all the same. It cannot say yes, and nobody can say it in its name, so nothing unlocks where it is needed ([lyon/owners.json](../lyon/owners.json) has one). `kind` is optional: `gas`, `water`, `power`, `heat` or `fibre`, for the sign on the padlock.

## 2. The question: `dig-ask/1`

```json
{ "v": "dig-ask/1", "job": "J-7F3A2C",
  "shape": { "type": "MultiPolygon", "coordinates": ["…one ring per hole, GeoJSON, longitude and latitude…"] },
  "depth_cm": 80, "tool": "hand", "from": "2027-01-02", "to": "2027-01-03",
  "spares": [[1, 0], [1.25, 0], [0, 1]] }
```

`tool` is `hand` or `machine`. `spares` are other places the hole could go, as metres east and north, at most 64. There is no field for a name, a phone number or an address, and none should be added.

**Fingerprint of a hole.** SHA-256, base64url, of this text, with every coordinate as a whole number of 1e-7 degrees and rings without their closing corner:

```
dig-shape/1
<depth_cm> <tool>
<lon> <lat>,<lon> <lat>,…;<next hole>
```

Move a hole by a palm, dig 5 cm deeper or bring a machine, and the fingerprint is another one.

## 3. The answer: `dig-answer/1`

A signed note, as a JWS with ES256 (RFC 7515), so any library in any language can check it. Its content:

```json
{ "v": "dig-answer/1", "owner": "gas", "job": "J-7F3A2C", "shape": "<fingerprint>", "n": 1798362345678,
  "answer": "move", "ok": "0011", "max_depth_cm": 40, "until": "2027-01-05", "by": "map", "at": "2026-12-27T10:11:12.000Z" }
```

| `answer` | It means |
| --- | --- |
| `clear` | Nothing of ours is in the way of this exact hole. |
| `move` | Something of ours is too close. `ok` has one digit per spare place: 1 where it would be fine. |
| `visit` | A person has to come and mark the ground first. |
| `withdrawn` | We take our yes back. |

- `n` only goes up. The newest note of an owner for a job is the one that counts.
- `until` is the last day it is good for: at most two days after the job, and at most as long as the owner allows.
- `by` is `map` or `person`.
- The note never says where a line is. An owner may leave out `max_depth_cm`.
- The same question gets the same note again. Once a person has taken a yes back, asking again does not return it.

## 4. The rule

The spade is unlocked when, for **every** owner on the list for that place, the newest note with a good signature by that owner's listed key

1. names this job and this fingerprint,
2. says `clear`,
3. lasts at least until the last day of the job, and has not run out today.

Anything else is locked: no answer, a slow server, an unknown key, an edited word. The rule is a pure function in [`js/permit.js`](../js/permit.js) and a view in [`permit.sql`](permit.sql). There is no "open" to store, so nobody can set it.

## 5. The permit: `dig-permit/1`

The question and the notes, packed into the part of a link after `#`. Whoever opens it checks every signature against the town's list again and works the rule out for today. The link itself need not be trusted.

## An owner's server

`POST <owner>/ask` with a question gives the note. `POST <owner>/latest` with `{"job": "…"}` gives the newest one. `GET <owner>/key` gives the public key. The owner's own staff also have `POST <owner>/say` with `{"job": "…", "answer": "clear"}` or `"withdrawn"`, which wants their desk code. Two servers speak it: [`owners/kit/server`](../owners/kit/server) (Cloudflare Workers and D1) and [`owners/kit/server-cs`](../owners/kit/server-cs) (C# and SQLite). To check a third:

```
node contract/check-owner.mjs https://your-server.example/gas/
```

A job number is all an owner learns about who asks. This page makes it from six characters that belong to the browser and three for the job, and the practice owners use the first part to keep visitors apart.
