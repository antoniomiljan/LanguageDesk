using System.Net.Http;
using System.Text.Json;
using Microsoft.Win32;

namespace LanguageDesk;

// Once a day, when Setup installed this copy: is there a newer release? Setup records where it installed from
// (HKCU\Software\LanguageDesk, Source); the release's packs.json says its version. Only that one small file is
// read, nothing is sent. Off with the tray menu's "Check for updates", or settings.ini check_updates=0.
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

    // Only for a copy Setup installed from a web address, and not before the project has its real release address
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

// Windows' voices for each pack's language (by the registry token: zhCN, nbNO, jaJP, deDE)
static class Voices
{
    public static bool Missing(IEnumerable<string> codes)
    {
        using var tokens = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Speech_OneCore\Voices\Tokens");
        var have = string.Join(" ", tokens?.GetSubKeyNames() ?? []);
        return codes.Any(c => c != "" && !have.Contains(c, StringComparison.OrdinalIgnoreCase));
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

    // An entry made from another folder (the person moved LanguageDesk) follows this copy
    public static void Refresh()
    {
        if (On)
            Set(true);
    }
}
