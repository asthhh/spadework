// SQLite through its own C functions, so the server needs no package at all: Windows, macOS and Linux bring the library.
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

namespace Spadework;

public sealed class Db : IDisposable
{
    const string Lib = "sqlite3";
    static Db() => NativeLibrary.SetDllImportResolver(Assembly.GetExecutingAssembly(), (name, _, _) => name != Lib ? 0
        : NativeLibrary.Load(OperatingSystem.IsWindows() ? "winsqlite3.dll" : OperatingSystem.IsMacOS() ? "libsqlite3.dylib" : "libsqlite3.so.0"));
    [DllImport(Lib)] static extern int sqlite3_open_v2(byte[] file, out nint db, int flags, nint vfs);
    [DllImport(Lib)] static extern int sqlite3_exec(nint db, byte[] sql, nint callback, nint arg, nint error);
    [DllImport(Lib)] static extern int sqlite3_prepare_v2(nint db, byte[] sql, int bytes, out nint statement, nint tail);
    [DllImport(Lib)] static extern int sqlite3_bind_text(nint statement, int at, byte[] text, int bytes, nint destructor);
    [DllImport(Lib)] static extern int sqlite3_bind_int64(nint statement, int at, long value);
    [DllImport(Lib)] static extern int sqlite3_bind_double(nint statement, int at, double value);
    [DllImport(Lib)] static extern int sqlite3_step(nint statement);
    [DllImport(Lib)] static extern int sqlite3_finalize(nint statement);
    [DllImport(Lib)] static extern int sqlite3_close_v2(nint db);
    [DllImport(Lib)] static extern int sqlite3_column_count(nint statement);
    [DllImport(Lib)] static extern int sqlite3_column_type(nint statement, int column);
    [DllImport(Lib)] static extern long sqlite3_column_int64(nint statement, int column);
    [DllImport(Lib)] static extern double sqlite3_column_double(nint statement, int column);
    [DllImport(Lib)] static extern nint sqlite3_column_name(nint statement, int column);
    [DllImport(Lib)] static extern nint sqlite3_column_text(nint statement, int column);
    [DllImport(Lib)] static extern nint sqlite3_errmsg(nint db);
    const int Row = 100, Done = 101, ReadWriteCreate = 6; static readonly nint Copy = -1;
    readonly nint db; readonly object gate = new();
    static byte[] Z(string s) => Encoding.UTF8.GetBytes(s + "\0");
    Exception Fail() => new InvalidOperationException(Marshal.PtrToStringUTF8(sqlite3_errmsg(db)));

    public Db(string file, string schema)
    {
        if (sqlite3_open_v2(Z(file), out db, ReadWriteCreate, 0) != 0 || sqlite3_exec(db, Z("PRAGMA journal_mode = WAL;" + schema), 0, 0, 0) != 0) throw Fail();
    }
    /// <summary>Runs one statement with bound values. Nothing from outside is ever pasted into the SQL.</summary>
    public List<Dictionary<string, object?>> Query(string sql, params object?[] values)
    {
        lock (gate)
        {
            if (sqlite3_prepare_v2(db, Z(sql), -1, out var s, 0) != 0) throw Fail();
            try
            {
                for (int i = 0; i < values.Length; i++)
                    _ = values[i] switch { null => 0, long n => sqlite3_bind_int64(s, i + 1, n), int n => sqlite3_bind_int64(s, i + 1, n), double d => sqlite3_bind_double(s, i + 1, d), var v => Bind(s, i + 1, v.ToString()!) };
                var rows = new List<Dictionary<string, object?>>(); int state;
                while ((state = sqlite3_step(s)) == Row)
                    rows.Add(Enumerable.Range(0, sqlite3_column_count(s)).ToDictionary(c => Marshal.PtrToStringUTF8(sqlite3_column_name(s, c))!, c => (object?)(sqlite3_column_type(s, c) switch { 1 => sqlite3_column_int64(s, c), 2 => sqlite3_column_double(s, c), 5 => null, _ => Marshal.PtrToStringUTF8(sqlite3_column_text(s, c)) })));
                return state == Done ? rows : throw Fail();
            }
            finally { _ = sqlite3_finalize(s); }
        }
    }
    static int Bind(nint s, int at, string v) { var b = Encoding.UTF8.GetBytes(v); return sqlite3_bind_text(s, at, b.Length == 0 ? [0] : b, b.Length, Copy); }
    public void Dispose() => _ = sqlite3_close_v2(db);
}
