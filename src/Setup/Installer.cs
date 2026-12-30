using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace LanguageDeskSetup
{
    // What Setup does, without its window (Program.cs runs it silently, SetupForm.cs with one)
    public class Installer
    {
        public const string AppName = "LanguageDesk";
        public const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LanguageDesk";
        public const string AppKey = @"Software\LanguageDesk";
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        public static readonly string DataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LanguageDesk");
        public static readonly string DefaultDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "LanguageDesk");
        static readonly string StartMenuLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "LanguageDesk.lnk");
        static readonly string OldStartupLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "LanguageDesk.lnk");

        public string Source;              // a web address or a folder, ending in / or \
        public Manifest Manifest;
        public Action<string, double> Progress = (s, f) => { };     // what's happening, and 0..1

        // ---------- what is installed ----------
        public static string InstalledDir
        {
            get
            {
                var dir = Registry.CurrentUser.OpenSubKey(UninstallKey)?.GetValue("InstallLocation") as string;
                return dir != null && Directory.Exists(Path.Combine(dir, "app")) ? dir : null;
            }
        }

        // the web address the last install came from (Modify in Installed apps runs Setup without /source)
        public static string RecordedSource => Registry.CurrentUser.OpenSubKey(AppKey)?.GetValue("Source") as string;

        public static bool HasPack(string dir, string code) => dir != null && File.Exists(Path.Combine(dir, "app", code, "pack.ini"));
        public static bool HasSpeech(string dir) => dir != null && File.Exists(Path.Combine(dir, "app", "whisper.js"));
        public static bool StartsWithWindows => Registry.CurrentUser.OpenSubKey(RunKey)?.GetValue(AppName) != null || File.Exists(OldStartupLink);

        // WebView2 (Edge's engine for apps): part of Windows 11, and of Windows 10 through its updates
        public static bool HasWebView2()
        {
            const string client = @"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
            foreach (var (hive, path) in new[] { (Registry.LocalMachine, @"SOFTWARE\WOW6432Node\" + client), (Registry.LocalMachine, @"SOFTWARE\" + client), (Registry.CurrentUser, @"Software\" + client) })
                if (hive.OpenSubKey(path)?.GetValue("pv") is string v && v != "" && v != "0.0.0.0")
                    return true;
            // the runtime itself, for when its registration is missing (WebView2 still finds it then)
            foreach (var root in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) })
            {
                var app = Path.Combine(root, "Microsoft", "EdgeWebView", "Application");
                if (Directory.Exists(app) && Directory.GetDirectories(app).Any(d => File.Exists(Path.Combine(d, "msedgewebview2.exe"))))
                    return true;
            }
            return false;
        }

        // ---------- the release ----------
        public static string NormaliseSource(string s) => s.EndsWith("/") || s.EndsWith("\\") ? s : s + (s.Contains("://") ? "/" : "\\");
        bool IsWeb => Source.Contains("://");

        public async Task LoadManifest(string tmp)
        {
            var f = Path.Combine(tmp, "packs.json");
            await Fetch("packs.json", f, 0, null);
            Manifest = Manifest.Parse(File.ReadAllText(f, Encoding.UTF8));
        }

        async Task Fetch(string file, string dest, long bytes, Action<long> got)
        {
            if (!IsWeb)
            {
                var from = Path.Combine(Source, file);
                if (!File.Exists(from))
                    throw new DownloadException($"{file} isn't in that folder.");
                File.Copy(from, dest, true);
                return;
            }
            try
            {
                using (var http = new HttpClient { Timeout = TimeSpan.FromMinutes(30) })
                {
                    http.DefaultRequestHeaders.UserAgent.ParseAdd("LanguageDesk-Setup/" + typeof(Installer).Assembly.GetName().Version.ToString(3));
                    using (var r = await http.GetAsync(Source + file, HttpCompletionOption.ResponseHeadersRead))
                    {
                        if (r.StatusCode == HttpStatusCode.NotFound)
                            throw new DownloadException((file == "packs.json" ? "No release is published at that address, or it has moved."
                                : $"{file} is missing from that release.") + " Get Setup.exe again from the LanguageDesk releases page.");
                        if (!r.IsSuccessStatusCode)
                            throw new DownloadException($"The download server answered {(int)r.StatusCode} {r.ReasonPhrase}. Try again later.");
                        using (var from = await r.Content.ReadAsStreamAsync())
                        using (var to = File.Create(dest))
                        {
                            var buf = new byte[1 << 16];
                            long total = 0;
                            int n;
                            while ((n = await Read(from, buf)) > 0)
                            {
                                await to.WriteAsync(buf, 0, n);
                                total += n;
                                got?.Invoke(total);
                            }
                        }
                    }
                }
            }
            catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException)
            {
                throw Offline(e);
            }
        }

        // only the network side: a full disk while writing must not read as a lost connection
        async Task<int> Read(Stream from, byte[] buf)
        {
            try { return await from.ReadAsync(buf, 0, buf.Length); }
            catch (IOException e) { throw Offline(e); }
        }

        Exception Offline(Exception e) =>
            new DownloadException($"Setup couldn't reach {new Uri(Source).Host}. Check the internet connection and try again.", e);

        public static string Sha256(string file)
        {
            using (var s = File.OpenRead(file))
            using (var sha = SHA256.Create())
                return string.Concat(sha.ComputeHash(s).Select(b => b.ToString("x2")));
        }

        // ---------- install or update ----------
        public async Task Install(string dir, ICollection<string> packs, bool speech, bool startup)
        {
            WasRunning = DeskWasOpen = LeftRunning = false;     // a second try in the same window, after a failed one that had started it again
            var parts = new List<Part> { Manifest.Core, Manifest.Runtime };
            parts.AddRange(Manifest.Packs.Where(p => packs.Contains(p.Code)));
            if (speech && Manifest.Speech != null)
                parts.Add(Manifest.Speech);
            var state = InstallState.Load(dir);
            var legacy = state == null && File.Exists(Path.Combine(dir, "LanguageDesk.ahk"));     // installed by the AutoHotkey Setup
            state = state ?? new InstallState();
            // a part already installed from the same release file is left as it is
            var todo = parts.Where(p => !(state.Find(p.Code) is InstalledPart had && had.Sha256 == p.Sha256 && had.Files.All(f => File.Exists(Path.Combine(dir, f))))).ToList();
            foreach (var p in parts)
                Program.Log((todo.Contains(p) ? "  download " : "  unchanged ") + p.File);
            Summary = Describe(state, legacy, parts, todo);
            Program.Log("  " + Summary);

            var tmp = Path.Combine(Path.GetTempPath(), "LanguageDesk-setup-" + Guid.NewGuid().ToString("N").Substring(0, 8));
            Directory.CreateDirectory(tmp);
            try
            {
                long total = Math.Max(1, todo.Sum(p => p.Bytes)), done = 0;
                for (int i = 0; i < todo.Count; i++)
                {
                    var p = todo[i];
                    var what = $"Downloading {p.Name ?? DisplayName(p.Code)} ({i + 1} of {todo.Count})";
                    Progress(what, 0.9 * done / total);
                    await Fetch(p.File, Path.Combine(tmp, p.File), p.Bytes, got => Progress($"{what}   {got / 1048576} / {Math.Max(1, p.Bytes / 1048576)} MB", 0.9 * (done + Math.Min(got, p.Bytes)) / total));
                    if (!string.Equals(Sha256(Path.Combine(tmp, p.File)), p.Sha256, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException($"{p.File} isn't the file that was released (its checksum doesn't match). Nothing was changed; try again later.");
                    done += p.Bytes;
                }

                Progress("Installing…", 0.92);
                var dropped = state.Parts.Where(o => !parts.Any(p => p.Code == o.Code) && o.Code != "setup").ToList();
                // with no files to unpack or delete, only Setup.exe, the shortcut and the registry change: it can keep running
                if (todo.Count > 0 || dropped.Count > 0 || legacy)
                {
                    WasRunning = QuitRunning(dir);
                    DeskWasOpen = WasRunning && ResumeDesk() is var d && d != "" && d != "none";
                }
                else
                    LeftRunning = IsRunning(dir);
                Directory.CreateDirectory(dir);
                foreach (var p in todo)
                {
                    var files = Unpack(Path.Combine(tmp, p.File), dir);
                    // files this part had before but no longer has, unless another part has them
                    if (state.Find(p.Code) is InstalledPart old)
                    {
                        foreach (var f in old.Files.Except(files, StringComparer.OrdinalIgnoreCase).Where(f => !KeptBy(state, old, f)))
                            Delete(dir, f);
                        state.Parts.Remove(old);
                    }
                    state.Parts.Add(new InstalledPart { Code = p.Code, Sha256 = p.Sha256, Files = files });
                }
                // parts that were unticked; a file another part also has stays (until 0.3.9 the Chinese and Japanese
                // packs both had hanzi-writer.min.js)
                foreach (var old in dropped)
                {
                    state.Parts.Remove(old);
                    foreach (var f in old.Files.Where(f => !KeptBy(state, old, f)))
                        Delete(dir, f);
                }
                if (legacy)
                    RemoveLegacy(dir, packs, speech);
                RemoveEmptyFolders(dir);
                state.Version = Manifest.Version;
                state.Save(dir);
                Progress("Finishing…", 0.97);
                await Register(dir, startup, state, tmp);
                state.Save(dir);
                Progress("Installed.", 1);
            }
            finally
            {
                try { Directory.Delete(tmp, true); } catch { }
            }
        }

        // What this install changes, said in one sentence for Setup's window: an update that only adds a language
        // shouldn't read as a new version, and one that finds everything current should say so
        public string Summary { get; private set; }

        string Describe(InstallState state, bool legacy, List<Part> parts, List<Part> todo)
        {
            if (state.Parts.Count == 0 && !legacy)
                return "LanguageDesk is installed";
            if (legacy)
                return "LanguageDesk is updated to " + Manifest.Version;
            bool Optional(string code) => code == "speech" || Manifest.Packs.Any(p => p.Code == code);
            string Name(string code) => code == "speech" ? "the speaking check" : Manifest.Packs.FirstOrDefault(p => p.Code == code)?.Name ?? code;
            var changes = new List<string>();
            var added = parts.Where(p => Optional(p.Code) && state.Find(p.Code) == null).Select(p => Name(p.Code)).ToList();
            var removed = state.Parts.Where(o => Optional(o.Code) && !parts.Any(p => p.Code == o.Code)).Select(o => Name(o.Code)).ToList();
            if (added.Count > 0)
                changes.Add(And(added) + " added");
            if (removed.Count > 0)
                changes.Add(And(removed) + " removed");
            var newer = state.Version != Manifest.Version;
            var refreshed = todo.Any(p => state.Find(p.Code) != null);
            var head = newer ? "LanguageDesk is updated to " + Manifest.Version : refreshed ? "LanguageDesk is updated" : null;
            if (head == null && changes.Count == 0)
                return $"LanguageDesk was already up to date ({Manifest.Version})";
            return (head ?? "LanguageDesk") + (changes.Count > 0 ? ": " + And(changes) : "");
        }

        static string And(List<string> items) => items.Count > 1 ? string.Join(", ", items.Take(items.Count - 1)) + " and " + items.Last() : items[0];

        static string DisplayName(string code) => code == "core" ? "LanguageDesk" : code == "runtime" ? "the .NET runtime" : code == "speech" ? "the speaking check" : code;

        // Each release zip holds a LanguageDesk\ folder; what's in it goes into the install folder
        static List<string> Unpack(string zip, string dir)
        {
            var files = new List<string>();
            var root = Path.GetFullPath(dir).TrimEnd('\\') + "\\";
            using (var z = ZipFile.OpenRead(zip))
                foreach (var e in z.Entries)
                {
                    if (e.FullName.EndsWith("/"))
                        continue;
                    var rel = e.FullName.Replace('/', '\\');
                    var slash = rel.IndexOf('\\');
                    rel = slash >= 0 ? rel.Substring(slash + 1) : rel;
                    var to = Path.GetFullPath(Path.Combine(dir, rel));
                    if (!to.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("A file in the download points outside the LanguageDesk folder.");
                    Directory.CreateDirectory(Path.GetDirectoryName(to));
                    e.ExtractToFile(to, true);
                    files.Add(rel);
                }
            return files;
        }

        static bool KeptBy(InstallState state, InstalledPart except, string file) =>
            state.Parts.Any(o => o != except && o.Files.Contains(file, StringComparer.OrdinalIgnoreCase));

        static void Delete(string dir, string rel)
        {
            try { File.Delete(Path.Combine(dir, rel)); } catch { }
        }

        static void RemoveEmptyFolders(string dir)
        {
            foreach (var d in Directory.GetDirectories(dir, "*", SearchOption.AllDirectories).OrderByDescending(d => d.Length))
                try { if (!Directory.EnumerateFileSystemEntries(d).Any()) Directory.Delete(d); } catch { }
        }

        // An install from the AutoHotkey Setup has no install.json: its unticked packs and the old program go by name
        static void RemoveLegacy(string dir, ICollection<string> packs, bool speech)
        {
            foreach (var f in new[] { "LanguageDesk.ahk", "DeskCore.ahk" })
                Delete(dir, f);
            var app = Path.Combine(dir, "app");
            foreach (var pack in Directory.GetDirectories(app))
            {
                var ini = Path.Combine(pack, "pack.ini");
                var code = Path.GetFileName(pack);
                if (!File.Exists(ini) || packs.Contains(code))
                    continue;
                var page = File.ReadAllLines(ini).Select(l => l.Trim()).FirstOrDefault(l => l.StartsWith("page="))?.Substring(5);
                if (!string.IsNullOrEmpty(page))
                    Delete(app, page);
                try { Directory.Delete(pack, true); } catch { }
            }
            if (!speech)
            {
                Delete(app, "whisper.js");
                foreach (var d in new[] { "models", Path.Combine("vendor", "whisper") })
                    try { Directory.Delete(Path.Combine(app, d), true); } catch { }
            }
        }

        // A running LanguageDesk is asked to quit (it puts the person's wallpaper back), then made to if it hasn't;
        // true when one was running
        public static bool QuitRunning(string dir)
        {
            var exe = Path.Combine(dir, "LanguageDesk.exe");
            var running = IsRunning(dir);
            if (File.Exists(exe))
                try
                {
                    using (var p = Process.Start(new ProcessStartInfo(exe, "/quit") { UseShellExecute = false, CreateNoWindow = true }))
                        p?.WaitForExit(12000);
                }
                catch { }
            foreach (var p in Process.GetProcessesByName("LanguageDesk"))
                try
                {
                    if (Ours(dir, p))
                    {
                        p.Kill();
                        p.WaitForExit(5000);
                    }
                }
                catch { }
            return running;
        }

        static bool Ours(string dir, Process p)
        {
            var root = Path.GetFullPath(dir).TrimEnd('\\') + "\\";
            try { return p.MainModule.FileName.StartsWith(root, StringComparison.OrdinalIgnoreCase); } catch { return false; }
        }

        static bool IsRunning(string dir) => Process.GetProcessesByName("LanguageDesk").Any(p => Ours(dir, p));

        // True when Install closed a running LanguageDesk; StartAgain then brings it back
        public bool WasRunning { get; private set; }
        // ...and it had a desk open, which /sync reopens
        public bool DeskWasOpen { get; private set; }
        // Nothing needed closing, and it was running all along
        public bool LeftRunning { get; private set; }

        // LanguageDesk writes the open desk (or "none") to settings.ini as it quits for Setup
        static string ResumeDesk()
        {
            var buf = new StringBuilder(64);
            GetPrivateProfileString("desk", "resume", "", buf, buf.Capacity, Path.Combine(DataDir, "settings.ini"));
            return buf.ToString();
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        static extern uint GetPrivateProfileString(string section, string key, string fallback, StringBuilder result, int size, string file);

        // /sync: it reopens the desk that was open when it was asked to quit, and starts without its "is running" note
        public static void StartAgain(string dir)
        {
            try { Process.Start(new ProcessStartInfo(Path.Combine(dir, "LanguageDesk.exe"), "/sync") { WorkingDirectory = dir, UseShellExecute = true }); }
            catch (Exception e) { Program.Log("start again: " + e.Message); }
        }

        // ---------- Start menu, startup, Installed apps ----------
        async Task Register(string dir, bool startup, InstallState state, string tmp)
        {
            await PlaceSetup(dir, state, tmp);
            var exe = Path.Combine(dir, "LanguageDesk.exe");
            Shortcut.Create(StartMenuLink, exe, "", dir, "A language study desk on your desktop");
            using (var run = Registry.CurrentUser.CreateSubKey(RunKey))
                if (startup)
                    run.SetValue(AppName, $"\"{exe}\" /startup");
                else
                    run.DeleteValue(AppName, false);
            if (File.Exists(OldStartupLink))
                File.Delete(OldStartupLink);

            long size = new DirectoryInfo(dir).EnumerateFiles("*", SearchOption.AllDirectories).Sum(f => f.Length);
            var setup = Path.Combine(dir, "Setup.exe");
            using (var k = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                k.SetValue("DisplayName", AppName);
                k.SetValue("DisplayVersion", Manifest.Version ?? "");
                k.SetValue("Publisher", "LanguageDesk contributors");
                k.SetValue("InstallLocation", dir);
                k.SetValue("DisplayIcon", exe);
                k.SetValue("UninstallString", $"\"{setup}\" /uninstall");
                k.SetValue("QuietUninstallString", $"\"{setup}\" /uninstall /silent");
                k.SetValue("ModifyPath", $"\"{setup}\"");
                k.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
                k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                k.SetValue("EstimatedSize", (int)(size / 1024), RegistryValueKind.DWord);
            }
            // for LanguageDesk's own update check (Updates.cs)
            using (var k = Registry.CurrentUser.CreateSubKey(AppKey))
            {
                k.SetValue("InstallLocation", dir);
                k.SetValue("Version", Manifest.Version ?? "");
                if (IsWeb)
                    k.SetValue("Source", Source);
                else
                    k.DeleteValue("Source", false);
            }
        }

        // Setup.exe stays in the folder for Installed apps → Modify / Uninstall, and is updated with the rest. Windows
        // lets a running program be renamed, not overwritten: an older one running from there moves aside first.
        async Task PlaceSetup(string dir, InstallState state, string tmp)
        {
            var self = Process.GetCurrentProcess().MainModule.FileName;
            var target = Path.Combine(dir, "Setup.exe");
            var part = Manifest.Setup;
            string fresh = null;
            if (string.Equals(Path.GetFullPath(self), Path.GetFullPath(target), StringComparison.OrdinalIgnoreCase))
            {
                if (part == null || string.Equals(Sha256(self), part.Sha256, StringComparison.OrdinalIgnoreCase))
                    goto record;
                fresh = Path.Combine(tmp, "Setup.exe");
                await Fetch(part.File, fresh, part.Bytes, null);
                if (!string.Equals(Sha256(fresh), part.Sha256, StringComparison.OrdinalIgnoreCase))
                    goto record;          // keep the one that runs; the rest of the update is in place
                var aside = Path.Combine(dir, "Setup.old.exe");
                if (File.Exists(aside))
                    File.Delete(aside);
                File.Move(target, aside);
            }
            File.Copy(fresh ?? self, target, true);
        record:
            state.Parts.RemoveAll(p => p.Code == "setup");
            state.Parts.Add(new InstalledPart { Code = "setup", Sha256 = Sha256(target), Files = new List<string> { "Setup.exe" } });
        }

        // ---------- uninstall ----------
        public static void Uninstall(string dir, bool keepProgress)
        {
            QuitRunning(dir);
            foreach (var link in new[] { StartMenuLink, OldStartupLink })
                try { if (File.Exists(link)) File.Delete(link); } catch { }
            using (var run = Registry.CurrentUser.OpenSubKey(RunKey, true))
                run?.DeleteValue(AppName, false);
            // only a folder that is LanguageDesk's is deleted
            if (File.Exists(Path.Combine(dir, "LanguageDesk.exe")) || File.Exists(Path.Combine(dir, "install.json")) || File.Exists(Path.Combine(dir, "LanguageDesk.ahk")))
                try { Directory.Delete(dir, true); } catch { }
            if (!keepProgress && Directory.Exists(DataDir))
                try { Directory.Delete(DataDir, true); } catch { }
            Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
            Registry.CurrentUser.DeleteSubKeyTree(AppKey, false);
        }
    }

    // a download problem, worded for the person running Setup
    public class DownloadException : Exception
    {
        public DownloadException(string message, Exception inner = null) : base(message, inner) { }
    }
}
