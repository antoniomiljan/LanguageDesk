using System.Text;

namespace LanguageDesk;

// Where things live. The program folder holds only what Setup installs; everything the person makes (settings,
// progress, background pictures) is in %LOCALAPPDATA%\LanguageDesk, so updating or reinstalling never touches it.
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

// settings.ini, [desk] section. Windows' own ini functions, so files written by the AutoHotkey version read the same;
// a new file starts with a UTF-16 mark, which makes Windows keep any language's characters in it.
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
            var defaults = Path.Combine(Paths.App, "defaults.ini");  // a personal build's starting settings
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
