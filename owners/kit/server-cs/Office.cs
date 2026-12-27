// Answers questions, signs the answers, keeps every one of them, and lets a person step in.
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Spadework;

public sealed class Office
{
    readonly Db db; readonly Map map; readonly Key key; readonly object desk = new();
    public string Id { get; }
    public object PublicKey => key.Public;
    static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);

    public Office(string folder, Db db)
    {
        this.db = db; map = Map.Load(folder);
        Id = JsonDocument.Parse(File.ReadAllText(Path.Combine(folder, "owner.json"))).RootElement.GetProperty("id").GetString()!;
        var practice = Path.Combine(folder, "practice-key.json"); key = new Key(File.Exists(practice) ? practice : Path.Combine(folder, "key.json"), Id);
    }

    public Dictionary<string, object?>? Latest(string job) => db.Query("SELECT owner, job, n, shape, spares, answer, ok, max_depth_cm, until, decided AS \"by\", at, token FROM answered WHERE owner = ? AND job = ? ORDER BY n DESC LIMIT 1", Id, job).FirstOrDefault();
    IEnumerable<Hold> Holds() => db.Query("SELECT job, lon, lat, radius_m FROM held WHERE owner = ?", Id).Select(h => new Hold((string)h["job"]!, new((double)h["lon"]!, (double)h["lat"]!), (double)h["radius_m"]!));

    public object Answer(Ask ask, string who)
    {
        lock (desk)
        {
            var said = map.Judge(ask, Today, Holds()); string shape = Contract.Fingerprint(ask), spares = Contract.SparesPrint(ask), today = Contract.Iso(Today); var last = Latest(ask.Job);
            // The same question gets the same note. What a person said stands until that person changes it.
            if (last is not null && (string)last["shape"]! == shape && string.CompareOrdinal((string)last["until"]!, today) >= 0)
            {
                bool stands = (string)last["by"]! == "person" ? (string)last["answer"]! == "withdrawn" || string.CompareOrdinal((string)last["until"]!, ask.To) >= 0
                    : (string)last["spares"]! == spares && (string)last["answer"]! == said.Answer && string.CompareOrdinal((string)last["until"]!, said.Until) >= 0;
                if (stands) return last;
            }
            var place = Place(ask);
            if ((long)db.Query("SELECT count(DISTINCT shape) AS c FROM answered WHERE owner = ? AND place = ? AND day = ? AND shape <> ?", Id, place, today, shape)[0]["c"]! >= map.Rules.per_day)
                throw new Refusal("limit", $"That is {map.Rules.per_day} different holes at one address today. Ask again tomorrow, or call us.");
            return Give(ask, said, shape, spares, "map", place, who);
        }
    }
    public object WhatIf(JsonElement body)
    {
        var ask = JsonNode.Parse(body.GetProperty("ask").GetRawText())!.AsObject(); ask["spares"] = new JsonArray();
        if (body.TryGetProperty("change", out var change)) foreach (var name in new[] { "depth_cm", "tool" }) if (change.TryGetProperty(name, out var v)) ask[name] = JsonNode.Parse(v.GetRawText());
        var said = map.Judge(Contract.Read(JsonSerializer.SerializeToElement(ask)), Today, Holds());
        return new { answer = said.Answer, max_depth_cm = said.MaxDepthCm };
    }
    /// <summary>A person decides: clear after marking the ground, or withdrawn to take a yes back.</summary>
    public object Person(string job, string answer)
    {
        lock (desk)
        {
            var row = db.Query("SELECT ask FROM answered WHERE owner = ? AND job = ? ORDER BY n DESC LIMIT 1", Id, job).FirstOrDefault() ?? throw new Refusal("question", "Nobody has asked about this job yet.");
            var ask = Contract.Read(JsonDocument.Parse((string)row["ask"]!).RootElement); var at = Contract.Middle(ask.Rings);
            if (answer == "withdrawn") db.Query("INSERT OR REPLACE INTO held VALUES (?, ?, ?, ?, ?)", Id, job, at.X, at.Y, 15.0); else db.Query("DELETE FROM held WHERE owner = ? AND job = ?", Id, job);
            var until = new[] { Contract.Day(ask.To)!.Value.AddDays(2), Today.AddDays(map.Rules.days) }.Min();
            return Give(ask, new Said(answer, "", Contract.Iso(until), null), Contract.Fingerprint(ask), "", "person", Place(ask), "our desk");
        }
    }
    /// <summary>What the owner's own staff see: the map, and the newest answer for each of the last forty jobs.</summary>
    public object Desk() => new
    {
        lines = map.Lines,
        asked = db.Query("SELECT * FROM answered AS a WHERE owner = ? AND n = (SELECT max(n) FROM answered WHERE owner = a.owner AND job = a.job) ORDER BY at DESC LIMIT 40", Id)
            .Select(r => new { job = r["job"], answer = r["answer"], until = r["until"], by = r["decided"], at = r["at"], ask = JsonNode.Parse((string)r["ask"]!) }),
    };
    static string Place(Ask ask) { var m = Contract.Middle(ask.Rings); return FormattableString.Invariant($"{m.X:F4},{m.Y:F4}"); }

    Dictionary<string, object?> Give(Ask ask, Said said, string shape, string spares, string by, string place, string who)
    {
        var now = DateTimeOffset.UtcNow; var before = Latest(ask.Job)?["n"] as long? ?? 0;
        var note = new Dictionary<string, object?> { ["v"] = "dig-answer/1", ["owner"] = Id, ["job"] = ask.Job, ["answer"] = said.Answer, ["ok"] = said.Ok, ["until"] = said.Until };
        if (said.MaxDepthCm is int d) note["max_depth_cm"] = d;
        note["shape"] = shape; note["spares"] = spares; note["by"] = by; note["n"] = Math.Max(before + 1, now.ToUnixTimeMilliseconds()); note["at"] = now.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'");
        note["token"] = key.Sign(note);
        db.Query("INSERT INTO answered (owner, job, n, shape, spares, answer, ok, max_depth_cm, until, decided, at, token, ask, place, day, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            Id, ask.Job, note["n"], shape, spares, said.Answer, said.Ok, said.MaxDepthCm, said.Until, by, note["at"], note["token"], ask.Raw, place, Contract.Iso(Today), who);
        return note;
    }
}
