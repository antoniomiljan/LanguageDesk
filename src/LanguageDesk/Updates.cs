using System.Net.Http;
using System.Text.Json;
using Microsoft.Win32;

namespace LanguageDesk;

// Daily update check for Setup-installed copies: reads packs.json from the source Setup recorded
// (HKCU\Software\LanguageDesk, Source) and compares versions. Nothing is sent. Disabled from the tray menu or with
// settings.ini check_updates=0.
static class Updates
{
    const string Key = @"Software\LanguageDesk";

    public static string? Source => Registry.CurrentUser.OpenSubKey(Key)?.GetValue("Source") as string;
    public static string? SetupExe
    {
        get
        {
            var dir = Registry.CurrentUser.OpenSubKey(Key)?.GetValue("InstallLocation") as string;
            return dir != null && File.Exists(Path.Combine(dir, "Setup.exe")) ? Path.Combine(dir, "Setup.exe") : null;
        }
    }

    // only for copies Setup installed here from an https source (not a local folder or the placeholder address)
    public static bool Possible => Source is { } s && s.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
        && !s.Contains("REPLACE-OWNER") && SetupExe != null && InstalledHere;

    static bool InstalledHere => Registry.CurrentUser.OpenSubKey(Key)?.GetValue("InstallLocation") is string dir
        && string.Equals(Path.GetFullPath(dir).TrimEnd('\\'), Paths.App, StringComparison.OrdinalIgnoreCase);

    public static bool Enabled
    {
        get => App.Settings.Get("check_updates", "1") != "0";
        set => App.Settings.Set("check_updates", value ? "1" : "0");
    }

    public static Version Current => typeof(Updates).Assembly.GetName().Version ?? new Version(0, 0);

    // The newer version, or null
    public static async Task<Version?> Check()
    {
        if (!Possible || !Enabled)
            return null;
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd($"LanguageDesk/{Current.ToString(3)}");
            var json = await http.GetStringAsync(Source!.TrimEnd('/') + "/packs.json");
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.TryGetProperty("version", out var v) && Version.TryParse(v.GetString(), out var latest))
            {
                App.Settings.Set("update_checked", DateTime.Now.ToString("yyyy-MM-dd"));
                return latest > Current ? latest : null;
            }
        }
        catch (Exception e) { Log.Error("update check", e); }
        return null;
    }
}

// Windows' voices for each pack's language, by the registry token in its pack.ini (voice=nbNO)
static class Voices
{
    public static bool Missing(string code)
    {
        if (code == "")
            return false;
        using var tokens = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Speech_OneCore\Voices\Tokens");
        return !(tokens?.GetSubKeyNames() ?? []).Any(t => t.Contains(code, StringComparison.OrdinalIgnoreCase));
    }
}

// Start with Windows: the per-user Run entry (shown, and switchable, in Task Manager → Startup apps)
static class Startup
{
    const string Run = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string OldLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "LanguageDesk.lnk");

    public static bool On => Registry.CurrentUser.OpenSubKey(Run)?.GetValue("LanguageDesk") != null || File.Exists(OldLink);

    public static void Set(bool on)
    {
        using var key = Registry.CurrentUser.CreateSubKey(Run);
        if (on)
            key.SetValue("LanguageDesk", $"\"{Environment.ProcessPath}\" /startup");
        else
            key.DeleteValue("LanguageDesk", false);
        try { if (File.Exists(OldLink)) File.Delete(OldLink); } catch { }      // the AutoHotkey version's shortcut
    }

    // an entry pointing at another folder (the install was moved) is updated to this copy
    public static void Refresh()
    {
        if (On)
            Set(true);
    }
}
