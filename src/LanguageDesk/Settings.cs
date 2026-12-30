using System.Text;

namespace LanguageDesk;

// Paths. The program folder holds only what Setup installs; user data (settings, progress, background pictures)
// lives in %LOCALAPPDATA%\LanguageDesk so that updates and reinstalls never touch it.
static class Paths
{
    public static readonly string App = AppContext.BaseDirectory.TrimEnd('\\');
    public static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LanguageDesk");
    public static readonly string WebView = Path.Combine(Data, "webview");
    public static readonly string OldEdgeProfile = Path.Combine(Data, "edge");        // the AutoHotkey version's
    public static readonly string Backgrounds = Path.Combine(Data, "background");
    public static readonly string Log = Path.Combine(Data, "log.txt");
}

static class Log
{
    static readonly object Gate = new();
    public static void Write(string text)
    {
        try
        {
            lock (Gate)
            {
                Directory.CreateDirectory(Paths.Data);
                var info = new FileInfo(Paths.Log);
                if (info.Exists && info.Length > 512 * 1024)
                    info.Delete();
                File.AppendAllText(Paths.Log, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {text}{Environment.NewLine}");
            }
        }
        catch { }
    }
    public static void Error(string what, Exception e) => Write($"{what}: {e.GetType().Name}: {e.Message}");
}

// settings.ini, [desk] section, via the Win32 profile API for compatibility with files written by the AutoHotkey
// version. New files are created with a UTF-16 BOM so the API preserves non-ASCII values.
class Settings
{
    readonly string file;
    public Settings(string file)
    {
        this.file = file;
        if (!File.Exists(file))
        {
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            var old = Path.Combine(Paths.App, "settings.ini");       // where the AutoHotkey version kept it
            var defaults = Path.Combine(Paths.App, "defaults.ini");  // optional initial settings for unzipped copies
            if (File.Exists(old))
                File.Copy(old, file);
            else if (File.Exists(defaults))
                File.Copy(defaults, file);
            else
                File.WriteAllText(file, "[desk]\r\n", new UnicodeEncoding(false, true));
        }
    }

    public string Get(string key, string fallback = "")
    {
        var buf = new char[2048];
        var n = Native.GetPrivateProfileString("desk", key, fallback, buf, (uint)buf.Length, file);
        return new string(buf, 0, (int)n);
    }

    public void Set(string key, string value) => Native.WritePrivateProfileString("desk", key, value, file);
}
