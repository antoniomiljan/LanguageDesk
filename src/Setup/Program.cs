using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Windows.Forms;

namespace LanguageDeskSetup
{
    //   Setup.exe                                   pick languages and install, or change an install
    //   Setup.exe /silent [/packs=de,no] [/speech | /nospeech] [/nostartup] [/dir=<folder>]
    //                                               no window: the languages given, or else the installed ones
    //   Setup.exe /uninstall [/silent]              remove it (silently: progress is kept)
    //   /source=<web address or folder>             where the release files are; else the folder Setup.exe is in
    //                                               when packs.json is there, else where it last installed
    //                                               from, else the project's latest release
    // Exit code 0 when it worked; the log is %TEMP%\LanguageDesk-setup.log.
    static class Program
    {
        const string Release = "https://github.com/antoniomiljan/LanguageDesk/releases/latest/download/";   // set when the repo exists
        static readonly string LogFile = Path.Combine(Path.GetTempPath(), "LanguageDesk-setup.log");
        const string Title = "LanguageDesk Setup";

        [STAThread]
        static int Main(string[] args)
        {
            var opt = args.Select(a => a.Split(new[] { '=' }, 2)).ToDictionary(a => a[0].ToLowerInvariant(), a => a.Length > 1 ? a[1] : "", StringComparer.OrdinalIgnoreCase);
            bool silent = opt.ContainsKey("/silent");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var self = Process.GetCurrentProcess().MainModule.FileName;
            var here = Path.GetDirectoryName(self);
            try { File.Delete(Path.Combine(here, "Setup.old.exe")); } catch { }      // left by updating Setup itself

            if (opt.ContainsKey("/uninstall"))
                return Uninstall(self, args, silent, opt.ContainsKey("/temp-copy"));

            var installer = new Installer
            {
                Source = Installer.NormaliseSource(opt.TryGetValue("/source", out var s) && s != "" ? s
                    : File.Exists(Path.Combine(here, "packs.json")) ? here
                    : Installer.RecordedSource ?? Release),
            };
            var tmp = Path.Combine(Path.GetTempPath(), "LanguageDesk-setup-list");
            try
            {
                Directory.CreateDirectory(tmp);
                installer.LoadManifest(tmp).GetAwaiter().GetResult();
            }
            catch (Exception e)
            {
                Log("couldn't read the release list: " + e);
                if (!silent)
                    MessageBox.Show($"Setup couldn't get the list of languages from\n{installer.Source}\n\n{e.Message}\n\nCheck the internet connection and try again.", Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
            finally { try { Directory.Delete(tmp, true); } catch { } }

            if (!silent)
            {
                Application.Run(new SetupForm(installer));
                return 0;
            }
            // silent
            var installed = Installer.InstalledDir;
            var packs = opt.TryGetValue("/packs", out var p) ? p.Split(',').Select(x => x.Trim()).Where(x => x != "").ToList()
                : installer.Manifest.Packs.Where(x => Installer.HasPack(installed, x.Code)).Select(x => x.Code).ToList();
            var unknown = packs.Where(x => !installer.Manifest.Packs.Any(m => m.Code == x)).ToList();
            if (packs.Count == 0 || unknown.Count > 0)
            {
                Log(packs.Count == 0 ? "no languages given (/packs=de,no)" : "no such language: " + string.Join(", ", unknown));
                return 2;
            }
            bool speech = opt.ContainsKey("/speech") || !opt.ContainsKey("/nospeech") && Installer.HasSpeech(installed);
            bool startup = !opt.ContainsKey("/nostartup") && (installed == null || Installer.StartsWithWindows);
            var dir = installed ?? OwnFolder(opt.TryGetValue("/dir", out var d) && d != "" ? d : Installer.DefaultDir);
            if (!Installer.HasWebView2())
                Log("warning: WebView2 isn't installed; LanguageDesk will ask for it");
            try
            {
                installer.Install(dir, packs, speech, startup).GetAwaiter().GetResult();
                Log($"installed {installer.Manifest.Version} in {dir}: {string.Join(", ", packs)}{(speech ? " + speech" : "")}");
                return 0;
            }
            catch (Exception e)
            {
                Log("install failed: " + e);
                return 1;
            }
            finally
            {
                if (installer.WasRunning)
                    Installer.StartAgain(dir);
            }
        }

        // always its own folder, so uninstalling can remove all of it
        public static string OwnFolder(string dir)
        {
            dir = Path.GetFullPath(dir.Trim().TrimEnd('\\'));
            return string.Equals(Path.GetFileName(dir), "LanguageDesk", StringComparison.OrdinalIgnoreCase) ? dir : Path.Combine(dir, "LanguageDesk");
        }

        static int Uninstall(string self, string[] args, bool silent, bool fromTemp)
        {
            var dir = Installer.InstalledDir;
            if (dir == null)
            {
                if (!silent)
                    MessageBox.Show("LanguageDesk isn't installed for this user.", Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
                return fromTemp ? DeleteSelfLater(self, 0) : 0;
            }
            // Setup can't delete the folder it runs from: a copy in Temp does it, then removes itself
            var root = Path.GetFullPath(dir).TrimEnd('\\') + "\\";
            if (self.StartsWith(root, StringComparison.OrdinalIgnoreCase))
            {
                var copy = Path.Combine(Path.GetTempPath(), $"LanguageDesk-uninstall-{Guid.NewGuid():N}.exe");
                File.Copy(self, copy, true);
                Process.Start(new ProcessStartInfo(copy, string.Join(" ", args.Select(a => a.Contains(" ") ? $"\"{a}\"" : a)) + " /temp-copy") { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() });
                return 0;
            }
            int code = 0;
            if (silent)
                Installer.Uninstall(dir, true);
            else
                code = UninstallWithQuestions(dir) ? 0 : 1;
            return fromTemp ? DeleteSelfLater(self, code) : code;
        }

        public static bool UninstallWithQuestions(string dir)
        {
            if (MessageBox.Show("Remove LanguageDesk from this PC?", Title, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes)
                return false;
            var keep = MessageBox.Show("Keep your progress (words learned, streaks)? It stays in this Windows account if you install LanguageDesk again.", Title, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes;
            try { Installer.Uninstall(dir, keep); }
            catch (Exception e)
            {
                Log("uninstall failed: " + e);
                MessageBox.Show("Setup couldn't remove everything: " + e.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return false;
            }
            MessageBox.Show("LanguageDesk is removed." + (keep ? " Your progress is kept." : ""), Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return true;
        }

        // The temp copy is still running, so cmd removes it a few seconds after it ends
        static int DeleteSelfLater(string self, int code)
        {
            try
            {
                Process.Start(new ProcessStartInfo("cmd.exe", $"/c ping -n 4 127.0.0.1 >nul & del /q \"{self}\"") { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden });
            }
            catch { }
            return code;
        }

        public static void Log(string text)
        {
            try { File.AppendAllText(LogFile, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {text}{Environment.NewLine}"); } catch { }
        }
    }
}
