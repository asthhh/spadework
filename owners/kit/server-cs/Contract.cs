// The contract in C#, written from contract/README.md and not translated line by line from the JavaScript.
// contract/check-owner.mjs shows that both give the same answers to the same questions.
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Spadework;

public sealed record Point(double X, double Y);
public sealed record Ask(string Job, Point[][] Rings, int DepthCm, string Tool, string From, string To, Point[] Spares, string Raw);
public sealed class Refusal(string kind, string say) : Exception(say) { public string Kind => kind; }

public static class Contract
{
    static Refusal Bad(string why) => new("question", why);

    /// <summary>Reads a dig-ask/1 question. Throws a Refusal with a sentence for people when it makes no sense.</summary>
    public static Ask Read(JsonElement q)
    {
        if (q.ValueKind != JsonValueKind.Object || Text(q, "v") != "dig-ask/1") throw Bad("Send a dig-ask/1 question.");
        var job = Text(q, "job");
        if (job is null || !Regex.IsMatch(job, @"\AJ-[0-9A-Z]{4,16}\z")) throw Bad("The job needs an id such as J-7F3A2C.");
        if (!q.TryGetProperty("shape", out var shape) || shape.ValueKind != JsonValueKind.Object || Text(shape, "type") != "MultiPolygon"
            || !shape.TryGetProperty("coordinates", out var holes) || holes.ValueKind != JsonValueKind.Array || holes.GetArrayLength() is < 1 or > 40)
            throw Bad("Draw 1 to 40 holes as a GeoJSON MultiPolygon.");
        var rings = holes.EnumerateArray().Select(Ring).ToArray();
        var flat = new Flat(Middle(rings));
        if (rings.SelectMany(r => r).Select(flat.To).Any(p => Math.Abs(p.X) > 75 || Math.Abs(p.Y) > 75)) throw Bad("The whole job must fit in 150 metres.");
        if (Whole(q, "depth_cm") is not int depth || depth is < 5 or > 600) throw Bad("Depth is a whole number of centimetres, 5 to 600.");
        var tool = Text(q, "tool");
        if (tool is not ("hand" or "machine")) throw Bad("The tool is hand or machine.");
        if (Day(Text(q, "from")) is not DateOnly from || Day(Text(q, "to")) is not DateOnly to || to < from || to.DayNumber - from.DayNumber > 31) throw Bad("Dates are YYYY-MM-DD, at most 31 days apart.");
        var spares = q.TryGetProperty("spares", out var list) ? Spares(list) : [];
        return new Ask(job, rings, depth, tool, Iso(from), Iso(to), spares, q.GetRawText());
    }

    static Point[] Ring(JsonElement polygon)
    {
        var refuse = Bad("Each hole is one closed ring of 3 to 24 corners, each [longitude, latitude].");
        if (polygon.ValueKind != JsonValueKind.Array || polygon.GetArrayLength() != 1 || polygon[0].ValueKind != JsonValueKind.Array || polygon[0].GetArrayLength() is < 4 or > 25) throw refuse;
        var ring = polygon[0].EnumerateArray().Select(p => Pair(p) ?? throw refuse).ToArray();
        if (ring.Any(p => Math.Abs(p.X) > 180 || Math.Abs(p.Y) > 85) || ring[0] != ring[^1]) throw refuse;
        return ring[..^1];
    }

    static Point[] Spares(JsonElement list)
    {
        var refuse = Bad("Spares are up to 64 moves of at most 6 metres.");
        if (list.ValueKind != JsonValueKind.Array || list.GetArrayLength() > 64) throw refuse;
        var moves = list.EnumerateArray().Select(p => Pair(p) ?? throw refuse).ToArray();
        return moves.Any(m => Math.Abs(m.X) > 6 || Math.Abs(m.Y) > 6) ? throw refuse : moves;
    }

    static Point? Pair(JsonElement p) => p.ValueKind == JsonValueKind.Array && p.GetArrayLength() == 2 && p[0].ValueKind == JsonValueKind.Number && p[1].ValueKind == JsonValueKind.Number ? new(p[0].GetDouble(), p[1].GetDouble()) : null;
    static string? Text(JsonElement o, string name) => o.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    static int? Whole(JsonElement o, string name) => o.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) ? n : null;
    public static DateOnly? Day(string? text) => DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
    public static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static Point Middle(Point[][] rings)
    {
        var all = rings.SelectMany(r => r).ToArray();
        return new((all.Min(p => p.X) + all.Max(p => p.X)) / 2, (all.Min(p => p.Y) + all.Max(p => p.Y)) / 2);
    }

    // ---- fingerprints -------------------------------------------------------------------------------------------
    static long Units(double v, double per) => (long)Math.Round(v * per, MidpointRounding.AwayFromZero);
    public static string Fingerprint(Ask a) => Sha($"dig-shape/1\n{a.DepthCm} {a.Tool}\n" + string.Join(';', a.Rings.Select(r => string.Join(',', r.Select(p => $"{Units(p.X, 1e7)} {Units(p.Y, 1e7)}")))));
    public static string SparesPrint(Ask a) => Sha("dig-spares/1\n" + string.Join(',', a.Spares.Select(m => $"{Units(m.X, 100)} {Units(m.Y, 100)}")))[..16];
    static string Sha(string text) => B64(SHA256.HashData(Encoding.UTF8.GetBytes(text)));
    public static string B64(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    public static byte[] Unb64(string text) => Convert.FromBase64String(text.Replace('-', '+').Replace('_', '/').PadRight((text.Length + 3) / 4 * 4, '='));
}

/// <summary>Longitude and latitude to metres around a point, with the constants the contract names.</summary>
public sealed class Flat(Point centre)
{
    readonly double kx = 111412.84 * Math.Cos(centre.Y * Math.PI / 180) - 93.5 * Math.Cos(3 * centre.Y * Math.PI / 180) + 0.118 * Math.Cos(5 * centre.Y * Math.PI / 180);
    readonly double ky = 111132.954 - 559.822 * Math.Cos(2 * centre.Y * Math.PI / 180) + 1.175 * Math.Cos(4 * centre.Y * Math.PI / 180);
    public Point To(Point p) => new((p.X - centre.X) * kx, (p.Y - centre.Y) * ky);
}

/// <summary>An owner's signing key: P-256, kept as a JWK file. Made on the first start when there is none.</summary>
public sealed class Key
{
    readonly ECDsa ec; public string Kid { get; } readonly string x, y;
    public Key(string file, string owner)
    {
        if (!File.Exists(file)) { using var fresh = ECDsa.Create(ECCurve.NamedCurves.nistP256); var p = fresh.ExportParameters(true); File.WriteAllText(file, JsonSerializer.Serialize(new { kid = $"{owner}-{DateTimeOffset.UtcNow.ToUnixTimeSeconds()}", kty = "EC", crv = "P-256", x = Contract.B64(p.Q.X!), y = Contract.B64(p.Q.Y!), d = Contract.B64(p.D!) })); }
        var jwk = JsonDocument.Parse(File.ReadAllText(file)).RootElement; string S(string n) => jwk.GetProperty(n).GetString()!;
        (Kid, x, y) = (S("kid"), S("x"), S("y"));
        ec = ECDsa.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = new() { X = Contract.Unb64(x), Y = Contract.Unb64(y) }, D = Contract.Unb64(S("d")) });
    }
    public object Public => new { kid = Kid, kty = "EC", crv = "P-256", x, y };
    /// <summary>A JWS with ES256, as in RFC 7515: any library can check it.</summary>
    public string Sign(object claims)
    {
        var body = Contract.B64(JsonSerializer.SerializeToUtf8Bytes(new { alg = "ES256", typ = "dig-answer+jwt", kid = Kid })) + "." + Contract.B64(JsonSerializer.SerializeToUtf8Bytes(claims));
        lock (ec) return body + "." + Contract.B64(ec.SignData(Encoding.UTF8.GetBytes(body), HashAlgorithmName.SHA256));
    }
}
