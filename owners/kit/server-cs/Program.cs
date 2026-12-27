// An owner's server in C#: the same routes, rules and signed notes as server/worker.js, on .NET 8 and SQLite.
//   dotnet run --project owners/kit/server-cs -- owners/gas owners/power
// Then: node contract/check-owner.mjs http://127.0.0.1:8788/gas/ gas
using System.Text.Json;
using Spadework;

var folders = args.Where(a => !a.StartsWith("--")).ToArray();
if (folders.Length == 0) { Console.Error.WriteLine("Name at least one owner's folder, such as owners/gas."); return 1; }
var builder = WebApplication.CreateSlimBuilder();
builder.WebHost.UseUrls(Environment.GetEnvironmentVariable("URL") ?? "http://127.0.0.1:8788").ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 40_000);
builder.Logging.SetMinimumLevel(LogLevel.Warning);
var app = builder.Build();
var kit = AppContext.BaseDirectory.Split("server-cs")[0]; var schema = File.ReadAllText(Path.Combine(kit, "server", "schema.sql"));
// "dotnet run --project" starts in the project's own folder, so a folder that is not here is looked for from the repository's root.
string Find(string folder) => Path.GetFullPath(Directory.Exists(folder) ? folder : Path.Combine(kit, "..", "..", folder));
using var db = new Db(Environment.GetEnvironmentVariable("DB") ?? "spadework.db", schema);
var offices = folders.Select(f => new Office(Find(f), db)).ToDictionary(o => o.Id);
var deskCode = Environment.GetEnvironmentVariable("DESK_CODE");

app.Use(async (http, next) =>
{
    http.Response.Headers.AccessControlAllowOrigin = "*"; http.Response.Headers.AccessControlAllowHeaders = "Content-Type, Authorization";
    if (http.Request.Method == "OPTIONS") { http.Response.StatusCode = 204; return; }
    try { await next(); }
    catch (Refusal r) { await http.Response.WriteAsJsonAsync(new { refused = r.Kind, say = r.Message }); }
    catch (JsonException) { http.Response.StatusCode = 400; await http.Response.WriteAsJsonAsync(new { refused = "question", say = "Send JSON." }); }
    catch (BadHttpRequestException e) { http.Response.StatusCode = e.StatusCode; await http.Response.WriteAsJsonAsync(new { refused = "question", say = "This question is too long." }); }
});
app.MapGet("/{id}/key", (string id) => offices.TryGetValue(id, out var o) ? Results.Json(o.PublicKey) : Results.NotFound());
app.MapPost("/{id}/{act}", async (string id, string act, HttpRequest request) =>
{
    if (!offices.TryGetValue(id, out var office)) return Results.Json(new { refused = "question", say = "No such owner here." }, statusCode: 404);
    using var doc = await JsonDocument.ParseAsync(request.Body); var body = doc.RootElement; string? Field(string n) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    switch (act)
    {
        case "ask": return Results.Json(office.Answer(Contract.Read(body), request.Headers.Origin.FirstOrDefault() ?? "direct"));
        case "what-if": return Results.Json(office.WhatIf(body));
        case "latest": return Results.Json(office.Latest(Field("job") ?? "") ?? []);
        case "say" or "desk" when string.IsNullOrEmpty(deskCode) || request.Headers.Authorization != $"Bearer {deskCode}":
            return Results.Json(new { refused = "desk", say = "Only our own desk may do this." }, statusCode: 401);
        case "desk": return Results.Json(office.Desk());
        case "say":
            return Field("answer") is "clear" or "withdrawn" ? Results.Json(office.Person(Field("job") ?? "", Field("answer")!)) : Results.Json(new { refused = "question", say = "Say clear or withdrawn." });
        default: return Results.Json(new { refused = "question", say = "Unknown route." }, statusCode: 404);
    }
});
Console.WriteLine($"{string.Join(", ", offices.Keys)} at {builder.Configuration["urls"] ?? "http://127.0.0.1:8788"}");
app.Run();
return 0;
