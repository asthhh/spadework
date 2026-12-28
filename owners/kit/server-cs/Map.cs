// The private map and the only code that looks at it.
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Spadework;

public sealed record Line(Point[] Path, int DepthCm, bool Person);
public sealed record Rules(double hand_m, double machine_m, double map_error_m, double over_cm, double person_m, int days, int per_day, bool tell_depth);
public sealed record Said(string Answer, string Ok, string Until, int? MaxDepthCm);
public sealed record Hold(string Job, Point At, double RadiusM);

public sealed class Map(Line[] lines, Rules rules)
{
    public static Map Load(string folder)
    {
        var rules = JsonDocument.Parse(File.ReadAllText(Path.Combine(folder, "owner.json"))).RootElement.GetProperty("rules").Deserialize<Rules>()!;
        var rows = Csv(File.ReadAllText(Path.Combine(folder, "lines.csv"))); var head = rows[0].Select(h => h.Trim().ToLowerInvariant()).ToList();
        int wkt = head.IndexOf("wkt"), depth = head.IndexOf("depth_cm"), person = head.IndexOf("person");
        var lines = rows.Skip(1).Where(r => r.Count > depth).Select(r => new Line(
            Regex.Matches(r[wkt], @"(-?[\d.]+(?:[eE][-+]?\d+)?)\s+(-?[\d.]+(?:[eE][-+]?\d+)?)").Select(m => new Point(double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture), double.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture))).ToArray(),
            string.IsNullOrWhiteSpace(r[depth]) ? 0 : int.Parse(r[depth], CultureInfo.InvariantCulture), person >= 0 && r[person].Trim().ToLowerInvariant() is "yes" or "true" or "1")).ToArray();
        return new Map(lines, rules);
    }
    public Rules Rules => rules;
    public IEnumerable<object> Lines => lines.Select(l => new { path = l.Path.Select(p => new[] { p.X, p.Y }), depth_cm = l.DepthCm, person = l.Person });

    /// <summary>One word, a last day, and which of the asker's spare places would do.</summary>
    public Said Judge(Ask ask, DateOnly today, IEnumerable<Hold> holds)
    {
        if (Contract.Day(ask.To) < today) throw new Refusal("question", "These days are over. Choose new ones.");
        var flat = new Flat(Contract.Middle(ask.Rings));
        var holes = ask.Rings.Select(r => r.Select(flat.To).ToArray()).ToArray();
        var moves = ask.Spares.Prepend(new Point(0, 0)).ToArray();
        var parts = lines.SelectMany(l => { var p = l.Path.Select(flat.To).ToArray(); return Enumerable.Range(1, p.Length - 1).Select(i => (A: p[i - 1], B: p[i], l.DepthCm, l.Person)); })
            .Where(s => Math.Min(s.A.X, s.B.X) < 90 && Math.Max(s.A.X, s.B.X) > -90 && Math.Min(s.A.Y, s.B.Y) < 90 && Math.Max(s.A.Y, s.B.Y) > -90).ToArray();
        double keep = (ask.Tool == "hand" ? rules.hand_m : rules.machine_m) + rules.map_error_m;
        // Room left at a move: distance to the nearest of our lines, minus the room we want. Deeper lines do not count.
        double Room(Point move, double depth) => parts.Where(s => !s.Person && s.DepthCm < depth + rules.over_cm).Select(s => holes.Min(h => Gap(h, move, s.A, s.B)) - keep).DefaultIfEmpty(1e6).Min();
        double Guard(Point move) => parts.Where(s => s.Person).Select(s => holes.Min(h => Gap(h, move, s.A, s.B)) - rules.person_m).DefaultIfEmpty(1).Min();
        bool held = holds.Any(h => { var p = flat.To(h.At); return Math.Sqrt(p.X * p.X + p.Y * p.Y) < h.RadiusM; });
        var fine = moves.Select((m, i) => !held && Enough(Room(m, ask.DepthCm) - (i > 0 ? .02 : 0)) && Enough(Guard(m) - (i > 0 ? .02 : 0))).ToArray();
        var answer = fine[0] ? "clear" : held || !Enough(Guard(moves[0])) ? "visit" : "move";
        var until = new[] { Contract.Day(ask.To)!.Value.AddDays(2), today.AddDays(rules.days) }.Min();
        int? shallow = null;
        if (answer == "move" && rules.tell_depth) for (int d = (int)Math.Ceiling(ask.DepthCm / 5.0) * 5 - 5; d >= 15; d -= 5) if (Enough(Room(moves[0], d))) { shallow = d; break; }
        return new Said(answer, string.Concat(fine.Skip(1).Select(f => f ? '1' : '0')), Contract.Iso(until), shallow);
    }
    static bool Enough(double room) => Math.Floor(room * 1000 + .5) >= 0;   // to the millimetre

    // Metres between a hole, moved, and a stretch of line. Zero when they touch.
    static double Gap(Point[] hole, Point move, Point a, Point b)
    {
        var h = hole.Select(p => new Point(p.X + move.X, p.Y + move.Y)).ToArray();
        bool inside = false; double best = double.MaxValue;
        for (int i = 0, j = h.Length - 1; i < h.Length; j = i++)
        {
            if ((h[i].Y > a.Y) != (h[j].Y > a.Y) && a.X < (h[j].X - h[i].X) * (a.Y - h[i].Y) / (h[j].Y - h[i].Y) + h[i].X) inside = !inside;
            if (Side(h[j], h[i], a) > 0 != Side(h[j], h[i], b) > 0 && Side(a, b, h[j]) > 0 != Side(a, b, h[i]) > 0) return 0;
            best = Math.Min(best, Math.Min(Math.Min(ToLine(h[j], a, b), ToLine(h[i], a, b)), Math.Min(ToLine(a, h[j], h[i]), ToLine(b, h[j], h[i]))));
        }
        return inside ? 0 : best;
    }
    static double Side(Point a, Point b, Point p) => (b.X - a.X) * (p.Y - a.Y) - (b.Y - a.Y) * (p.X - a.X);
    static double ToLine(Point p, Point a, Point b)
    {
        double vx = b.X - a.X, vy = b.Y - a.Y, len = vx * vx + vy * vy, t = len > 0 ? Math.Clamp(((p.X - a.X) * vx + (p.Y - a.Y) * vy) / len, 0, 1) : 0;
        double dx = p.X - a.X - t * vx, dy = p.Y - a.Y - t * vy; return Math.Sqrt(dx * dx + dy * dy);
    }

    static List<List<string>> Csv(string text)
    {
        var rows = new List<List<string>> { new() }; var cell = new StringBuilder(); bool quoted = false;
        for (int i = 0; i < text.Length; i++)
        {
            char c = text[i];
            if (quoted) { if (c != '"') cell.Append(c); else if (i + 1 < text.Length && text[i + 1] == '"') { cell.Append('"'); i++; } else quoted = false; }
            else if (c == '"') quoted = true;
            else if (c == ',') { rows[^1].Add(cell.ToString()); cell.Clear(); }
            else if (c == '\n') { rows[^1].Add(cell.ToString()); cell.Clear(); rows.Add([]); }
            else if (c != '\r') cell.Append(c);
        }
        if (cell.Length > 0) rows[^1].Add(cell.ToString());
        return rows;
    }
}
