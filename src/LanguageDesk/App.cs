using System.Diagnostics;
using Microsoft.Web.WebView2.Core;

namespace LanguageDesk;

// LanguageDesk runs quietly in the tray. The hotkey (Win+Alt+P; settings.ini [desk] hotkey) picks a desk, which
// fills one monitor inside the desktop; "Stop studying" closes it and puts the person's own wallpaper back.
// Every start begins with the normal desktop: a desk opens only when one is picked.
sealed class App : ApplicationContext
{
    public static readonly Settings Settings = new(Path.Combine(Paths.Data, "settings.ini"));

    readonly List<Pack> packs = Pack.Installed();
    readonly NotifyIcon tray = new();
    readonly ContextMenuStrip menu = new();
    readonly MessageWindow messages;
    readonly System.Windows.Forms.Timer keep = new() { Interval = 1000 };
    Hotkey hotkey;
    string current;
    Monitor? target;
    DeskForm? desk;
    Picker? picker;
    DateTime lastOpen;
    bool focusPending;
    Task migration = Task.CompletedTask;
    ToolStripMenuItem? updateItem;

    public App(string[] args)
    {
        hotkey = Hotkey.Parse(Settings.Get("hotkey", "#!p"));
        current = Settings.Get("profile", "none");
        if (!packs.Any(p => p.Key == current))
            current = "none";
        target = Desktop.Find(Settings.Get("monitor", "main"));

        if (packs.Count == 0)
        {
            RestoreWallpapers();
            Say("No language packs are installed. Run Setup again to add a language.", "LanguageDesk", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            Environment.Exit(1);
        }

        messages = new MessageWindow(this);
        // Windows keeps some Win combinations for itself (Win+Shift+P, which the AutoHotkey version caught with a
        // keyboard hook): if the chosen key is taken, the next free one of these
        foreach (var h in new[] { hotkey, Hotkey.Parse("#!p"), Hotkey.Parse("^+!p") })
        {
            if (Native.RegisterHotKey(messages.Handle, 1, h.Mods | Native.MOD_NOREPEAT, h.Vk))
            {
                hotkey = h;
                break;
            }
            Log.Write($"hotkey {h.Name} is taken (Windows or another program)");
        }
        using (var s = typeof(App).Assembly.GetManifestResourceStream("LanguageDesk.ico"))
            tray.Icon = s != null ? new Icon(s) : SystemIcons.Application;
        tray.Text = $"LanguageDesk — {hotkey.Name}";
        tray.ContextMenuStrip = menu;
        tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) ShowPicker(); };
        menu.Opening += (_, _) => BuildMenu();
        BuildMenu();
        tray.Visible = true;

        Startup.Refresh();
        // a copy unzipped without Setup (the personal builds) can ask, in defaults.ini, to start with Windows once
        if (Settings.Get("start_with_windows") == "1" && Settings.Get("start_with_windows_done") == "")
        {
            Startup.Set(true);
            Settings.Set("start_with_windows_done", "1");
        }
        // the old version's progress first: a desk mustn't open before it is in place
        Run(() => migration = Migration.Run());
        // started again after an update (/sync): the desk that was open when Setup closed LanguageDesk
        var resume = Settings.Get("resume");
        Settings.Set("resume", "");
        if (args.Contains("/sync", StringComparer.OrdinalIgnoreCase) && packs.Any(p => p.Key == resume))
            Run(() => Study(resume, focus: false), 50);     // the person is busy elsewhere: no focus
        else if (current != "none")
            Run(StopStudying, 50);       // left studying last time (Windows shut down with a desk open)
        if (args.Length == 0)
            tray.ShowBalloonTip(4000, "LanguageDesk is running", $"Press {hotkey.Name} to choose a desk.", ToolTipIcon.None);
        // offered once per language, so one added later is offered too; 0.3.7 saved "yes" after its single offer
        var voices = packs.Select(p => p.Voice).Where(v => v != "").ToList();
        var offered = Settings.Get("voices_offered") is var o && o == "yes" ? voices.ToHashSet() : o.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToHashSet();
        var offer = voices.Any(v => Voices.Missing(v) && !offered.Contains(v));
        offered.UnionWith(voices);
        Settings.Set("voices_offered", string.Join(" ", offered));
        if (offer)
            Run(InstallVoices, 3000);
        Run(CheckForUpdate, 60_000);
        // it usually runs for weeks: once a day, not only at start
        var daily = new System.Windows.Forms.Timer { Interval = 3_600_000 };
        daily.Tick += (_, _) => { if (Settings.Get("update_checked") != DateTime.Now.ToString("yyyy-MM-dd")) CheckForUpdate(); };
        daily.Start();
        keep.Tick += (_, _) => Keep();
        keep.Start();
        Microsoft.Win32.SystemEvents.DisplaySettingsChanged += (_, _) => Run(DisplayChanged, 1500);
        Application.ApplicationExit += (_, _) => Quit();
    }

    static void Run(Action a, int delay = 1)
    {
        var t = new System.Windows.Forms.Timer { Interval = delay };
        t.Tick += (_, _) => { t.Dispose(); try { a(); } catch (Exception e) { Log.Error("timer", e); } };
        t.Start();
    }

    // ---------- tray ----------
    void BuildMenu()
    {
        menu.Items.Clear();
        menu.Items.Add(new ToolStripMenuItem($"Choose a desk…", null, (_, _) => ShowPicker()) { ShortcutKeyDisplayString = hotkey.Name, Font = new Font(menu.Font, FontStyle.Bold) });
        menu.Items.Add(new ToolStripSeparator());
        foreach (var p in packs)
            menu.Items.Add(new ToolStripMenuItem($"Study {p.Lang}", null, (_, _) => Study(p.Key)) { Checked = p.Key == current });
        menu.Items.Add(new ToolStripMenuItem("Stop studying", null, (_, _) => StopStudying()) { Enabled = current != "none" });
        menu.Items.Add(new ToolStripSeparator());
        var shows = new ToolStripMenuItem("Show the desk on");
        var mons = Desktop.Monitors();
        var want = Settings.Get("monitor", "main");
        if (want is "1080" or "auto")
            shows.DropDownItems.Add(new ToolStripMenuItem("A 1920×1080 display (else the main one)", null, (_, _) => SetMonitor(want)) { Checked = true });
        shows.DropDownItems.Add(new ToolStripMenuItem("The main display", null, (_, _) => SetMonitor("main")) { Checked = want == "main" });
        foreach (var m in mons)
            shows.DropDownItems.Add(new ToolStripMenuItem(m.ToString(), null, (_, _) => SetMonitor(m.Number.ToString())) { Checked = want == m.Number.ToString() });
        if (mons.Count > 1)
            menu.Items.Add(shows);
        menu.Items.Add(new ToolStripMenuItem("Background picture…", null, (_, _) => ChooseBackground()));
        menu.Items.Add(new ToolStripMenuItem("Background: my own wallpaper", null, (_, _) => SetBackground("")) { Checked = Settings.Get("background") == "" });
        menu.Items.Add(new ToolStripMenuItem("Install offline voices", null, (_, _) => InstallVoices()));
        menu.Items.Add(new ToolStripMenuItem("Start with Windows", null, (_, _) => Startup.Set(!Startup.On)) { Checked = Startup.On });
        if (Updates.Possible)
            menu.Items.Add(new ToolStripMenuItem("Check for updates", null, (_, _) => { Updates.Enabled = !Updates.Enabled; if (Updates.Enabled) CheckForUpdate(); }) { Checked = Updates.Enabled });
        if (updateItem != null)
            menu.Items.Add(updateItem);
        if (Updates.SetupExe is { } setup)
            menu.Items.Add(new ToolStripMenuItem("Add or remove languages…", null, (_, _) => Start(setup)));
        menu.Items.Add(new ToolStripMenuItem("Open the LanguageDesk folder", null, (_, _) => Start(Paths.App)));
        menu.Items.Add(new ToolStripMenuItem("Exit", null, (_, _) => Application.Exit()));
    }

    // A message of its own on top: without an owner, Windows hangs it on the active window, which can be the desk
    // down in the desktop layer, behind every window
    static DialogResult Say(string text, string caption, MessageBoxButtons buttons, MessageBoxIcon icon)
    {
        using var owner = new Form { TopMost = true, ShowInTaskbar = false, FormBorderStyle = FormBorderStyle.None, Size = new Size(1, 1),
            StartPosition = FormStartPosition.CenterScreen, Opacity = 0 };
        owner.Show();
        owner.Activate();
        return MessageBox.Show(owner, text, caption, buttons, icon);
    }

    static void Start(string file, string args = "")
    {
        try { Process.Start(new ProcessStartInfo(file, args) { UseShellExecute = true }); }
        catch (Exception e) { Log.Error("start " + file, e); }
    }

    async void CheckForUpdate()
    {
        if (await Updates.Check() is not { } v || updateItem != null)
            return;
        updateItem = new ToolStripMenuItem($"Update to {v.ToString(3)}…", null, (_, _) => Start(Updates.SetupExe!)) { Font = new Font(menu.Font, FontStyle.Bold) };
        tray.ShowBalloonTip(5000, "LanguageDesk", $"Version {v.ToString(3)} is out. Tray menu → Update.", ToolTipIcon.None);
    }

    // ---------- studying ----------
    // focus: chosen just now by the person, so their keys go to it
    void Study(string key, bool focus = true)
    {
        var pack = packs.First(p => p.Key == key);
        target = Desktop.Find(Settings.Get("monitor", "main"));
        if (current == "none")
            RememberOwnWallpaper();
        current = key;
        Settings.Set("profile", key);
        if (pack.Wall != null && target != null)
            Desktop.SetWallpaper(target, pack.Wall);
        ClearOtherMonitors();
        focusPending = focus;
        OpenDesk();
    }

    void StopStudying()
    {
        if (current == "none")
            return;          // the person may have changed their wallpaper since; leave it alone
        current = "none";
        Settings.Set("profile", "none");
        CloseDesk();
        if (target != null)
            SetOwnWallpaper(target);
        ClearOtherMonitors();
    }

    void OpenDesk()
    {
        if (!migration.IsCompleted)
        {
            migration.ContinueWith(_ => OpenDesk(), TaskScheduler.FromCurrentSynchronizationContext());
            return;
        }
        CloseDesk();
        if (current == "none" || target == null)
            return;
        var pack = packs.First(p => p.Key == current);
        var url = DeskForm.Origin + "app/" + pack.Page;
        var query = new List<string>();
        if (File.Exists(Path.Combine(Paths.App, "app", "whisper.js")))
            query.Add("whisper=1");                 // this copy has the offline speaking check
        if (pack.Wall == null)
            query.Add("wall=" + Uri.EscapeDataString(BehindPicture()));     // "" = a plain background
        if (query.Count > 0)
            url += "?" + string.Join("&", query);
        lastOpen = DateTime.Now;
        desk = new DeskForm(url, target.Bounds) { KeepFocus = focusPending };
        desk.Failed += e =>
        {
            if (e is WebView2RuntimeNotFoundException)
            {
                // nothing to retry until it's installed; the desk goes first, so it can't hold the message
                StopStudying();
                if (Say("LanguageDesk needs Microsoft Edge WebView2, which is part of Windows 11 and up-to-date Windows 10.\n\n"
                    + "Open Microsoft's WebView2 page? Get the \"Evergreen Bootstrapper\" there, then pick a desk again.",
                    "LanguageDesk", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
                    Start("https://developer.microsoft.com/microsoft-edge/webview2/");
                return;
            }
            CloseDesk();
        };
        desk.Show();
    }

    void CloseDesk()
    {
        if (desk == null)
            return;
        var d = desk;
        desk = null;
        var alive = d.Alive;
        try
        {
            if (alive)
            {
                Native.SetParent(d.Handle, IntPtr.Zero);
                d.Close();
            }
            d.Dispose();
        }
        // when Explorer took the window with it, WebView2 has already let go of itself
        catch (InvalidOperationException) when (!alive) { }
        catch (Exception e) { Log.Error("close desk", e); }
    }

    // Keeps the desk inside the desktop. Explorer restarting takes the desk with it, and a change of Windows' scaling
    // doesn't lay it out again: both reopen it.
    void Keep()
    {
        if (current == "none")
            return;
        if (desk == null || !desk.Alive)
        {
            if (DateTime.Now - lastOpen > TimeSpan.FromSeconds(10))
                OpenDesk();
            return;
        }
        if (!Desktop.IsEmbedded(desk.Handle))
            Desktop.Embed(desk.Handle, desk.Screen);
        if (desk.Dpi != 0 && Native.GetDpiForWindow(desk.Handle) != desk.Dpi)
        {
            OpenDesk();
            return;
        }
        if (focusPending && desk.Ready)
        {
            focusPending = false;
            desk.TakeFocus();
            // the page is still starting up and can take the focus away again: once more, unless the person has gone elsewhere
            var d = desk;
            Run(() => { if (d.Alive && Native.GetForegroundWindow() == d.Handle) d.TakeFocus(); }, 1500);
        }
    }

    // The screen size changed, or monitors came or went: the wallpaper follows, and the desk reopens at the new size
    void DisplayChanged()
    {
        if (current == "none")
            return;
        var now = Desktop.Find(Settings.Get("monitor", "main"));
        if (now?.Bounds == target?.Bounds && now?.Id == target?.Id)
            return;
        target = now;
        var pack = packs.First(p => p.Key == current);
        if (pack.Wall != null && target != null)
            Desktop.SetWallpaper(target, pack.Wall);
        ClearOtherMonitors();
        OpenDesk();
    }

    void SetMonitor(string which)
    {
        Settings.Set("monitor", which);
        if (current == "none")
            return;
        var key = current;
        StopStudying();
        Study(key);
    }

    // ---------- the picker ----------
    public void ShowPicker()
    {
        picker?.Close();
        picker = new Picker(packs, current, key =>
        {
            if (key == "none")
                StopStudying();
            else if (key != current || desk == null || !desk.Alive)
                Study(key);
        });
        picker.FormClosed += (_, _) => picker = null;
        picker.Show();
    }

    // ---------- wallpaper (only packs with their own wallpaper change it) ----------
    static bool IsKitWallpaper(string path) => path.StartsWith(Path.Combine(Paths.App, "wallpapers") + "\\", StringComparison.OrdinalIgnoreCase);

    // Taken each time studying starts, so "Stop studying" brings back whatever the person had then
    void RememberOwnWallpaper()
    {
        if (target == null)
            return;
        var path = Desktop.GetWallpaper(target);
        if (path == "")
        {
            Settings.Set("own_wallpaper", "(solid colour)");
            return;
        }
        if (IsKitWallpaper(path))
            return;
        // Windows may report its own cached copy, which it replaces when the wallpaper changes
        if (path.Contains(@"\Themes\", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                Directory.CreateDirectory(Paths.Backgrounds);
                var copy = Path.Combine(Paths.Backgrounds, "own.jpg");
                File.Copy(path, copy, true);
                path = copy;
            }
            catch { }
        }
        Settings.Set("own_wallpaper", path);
    }

    void SetOwnWallpaper(Monitor m)
    {
        var own = Settings.Get("own_wallpaper");
        if (own == "(solid colour)")
            Desktop.SetWallpaper(m, "");
        else if (own != "" && File.Exists(own))
            Desktop.SetWallpaper(m, own);
    }

    // A pack's wallpaper left on a monitor the desk no longer uses gets the person's own back
    void ClearOtherMonitors()
    {
        foreach (var m in Desktop.Monitors())
            if ((current == "none" || m.Id != target?.Id) && IsKitWallpaper(Desktop.GetWallpaper(m)))
                SetOwnWallpaper(m);
    }

    void RestoreWallpapers()
    {
        foreach (var m in Desktop.Monitors())
            if (IsKitWallpaper(Desktop.GetWallpaper(m)))
                SetOwnWallpaper(m);
    }

    // ---------- the picture behind a desk without its own wallpaper ----------
    // The chosen picture, or else this monitor's wallpaper now (copied, since Windows may keep it in a cache file
    // without an extension), so the desk looks see-through. Served to the page from the background folder.
    string BehindPicture()
    {
        var chosen = Settings.Get("background");
        var source = chosen != "" && File.Exists(chosen) ? chosen : target != null ? Desktop.GetWallpaper(target) : "";
        if (source != "" && IsKitWallpaper(source))
            source = Settings.Get("own_wallpaper");
        if (source == "" || source == "(solid colour)" || !File.Exists(source))
            return "";
        try
        {
            Directory.CreateDirectory(Paths.Backgrounds);
            var ext = Path.GetExtension(source).ToLowerInvariant() is ".png" or ".webp" or ".bmp" or ".gif" ? Path.GetExtension(source).ToLowerInvariant() : ".jpg";
            var name = "behind" + ext;
            File.Copy(source, Path.Combine(Paths.Backgrounds, name), true);
            return $"https://{DeskForm.BackgroundHost}/{name}?t={DateTime.Now.Ticks}";      // a new address, so a changed picture shows
        }
        catch (Exception e)
        {
            Log.Error("background", e);
            return "";
        }
    }

    void ChooseBackground()
    {
        using var dlg = new OpenFileDialog { Title = "A picture for behind the desk", Filter = "Pictures|*.jpg;*.jpeg;*.png;*.webp;*.bmp" };
        if (dlg.ShowDialog() == DialogResult.OK)
            SetBackground(dlg.FileName);
    }

    void SetBackground(string pic)
    {
        Settings.Set("background", pic);
        tray.ShowBalloonTip(3000, "Background", pic == "" ? "The desk shows your own wallpaper behind it." : "The desk shows this picture behind it.", ToolTipIcon.None);
        if (current != "none")
            OpenDesk();
    }

    // ---------- Windows' voices ----------
    async void InstallVoices()
    {
        static string Names(IEnumerable<Pack> ps)
        {
            var langs = ps.Select(p => p.Lang).ToArray();
            return langs.Length > 1 ? string.Join(", ", langs[..^1]) + " and " + langs[^1] : langs.FirstOrDefault() ?? "";
        }
        var missing = packs.Where(p => Voices.Missing(p.Voice)).ToList();
        if (missing.Count == 0)
        {
            tray.ShowBalloonTip(3000, "Voices", $"The {Names(packs.Where(p => p.Voice != ""))} voices are already installed.", ToolTipIcon.None);
            return;
        }
        var voice = missing.Count > 1 ? "voices" : "voice";
        if (Say($"LanguageDesk will now install Windows' {Names(missing)} {voice}, which the desks speak with.\n\n"
            + "Click Yes on the Windows prompt that follows. The download takes a few minutes.", "LanguageDesk: voices", MessageBoxButtons.OKCancel, MessageBoxIcon.Information) != DialogResult.OK)
            return;
        var codes = string.Join(",", missing.Where(p => p.Voice.Length == 4).Select(p => p.Voice[..2] + "-" + p.Voice[2..]));
        var script = Path.Combine(Paths.App, "tools", "install-voices.ps1");
        try
        {
            using var ps = Process.Start(new ProcessStartInfo("powershell.exe", $"-NoProfile -ExecutionPolicy Bypass -File \"{script}\" -Langs {codes}") { UseShellExecute = true, Verb = "runas" });
            if (ps != null)
                await ps.WaitForExitAsync();     // minutes of Windows Update: the desk and tray keep working meanwhile
        }
        catch
        {
            tray.ShowBalloonTip(3000, "Voices not installed", "The voices need administrator permission (the Yes on the Windows prompt).", ToolTipIcon.None);
            return;
        }
        tray.ShowBalloonTip(3000, "Voices installed", "The desk reopens so it can use them.", ToolTipIcon.None);
        if (current == "none")
            return;
        // WebView2's browser process lists the voices once, when it starts: a desk reopened in it still has none
        CloseDesk();
        lastOpen = DateTime.Now;        // Keep() waits 10 s before reopening it: not in the old process meanwhile
        await DeskForm.EndBrowser();
        if (current != "none" && desk == null)
            OpenDesk();
    }

    // ---------- ending ----------
    // Setup closes LanguageDesk to update it (/quit): the open desk comes back when it starts again with /sync
    public void RememberForUpdate() => Settings.Set("resume", current);

    bool quitting;
    // However it ends, it never leaves a language wallpaper behind
    public void Quit()
    {
        if (quitting)
            return;
        quitting = true;
        keep.Stop();
        StopStudying();
        CloseDesk();
        Native.UnregisterHotKey(messages.Handle, 1);
        tray.Visible = false;
        tray.Dispose();
        ExitThread();
    }

    // Hotkey messages, and the messages a second copy sends (Program.cs)
    sealed class MessageWindow : NativeWindow
    {
        readonly App app;
        public MessageWindow(App app)
        {
            this.app = app;
            CreateHandle(new CreateParams { Caption = "LanguageDesk.messages" });
        }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == Native.WM_HOTKEY)
                app.ShowPicker();
            else if (m.Msg == Program.ShowPickerMessage)
                app.ShowPicker();
            else if (m.Msg == Program.QuitMessage)
            {
                app.RememberForUpdate();
                Application.Exit();
            }
            base.WndProc(ref m);
        }
    }
}

// settings.ini hotkey, in the AutoHotkey version's notation: # Win, + Shift, ^ Ctrl, ! Alt, then the key ("#!p")
record Hotkey(uint Mods, uint Vk, string Name)
{
    public static Hotkey Parse(string s)
    {
        uint mods = 0;
        var name = "";
        int i = 0;
        for (; i < s.Length && "#+^!".Contains(s[i]); i++)
        {
            switch (s[i])
            {
                case '^': mods |= Native.MOD_CONTROL; name += "Ctrl+"; break;
                case '!': mods |= Native.MOD_ALT; name += "Alt+"; break;
                case '+': mods |= Native.MOD_SHIFT; name += "Shift+"; break;
                case '#': mods |= Native.MOD_WIN; name += "Win+"; break;
            }
        }
        var key = s[i..].Trim();
        if (key.Length == 1 && char.IsLetterOrDigit(key[0]))
            return new Hotkey(mods, char.ToUpperInvariant(key[0]), name + char.ToUpperInvariant(key[0]));
        if (Enum.TryParse<Keys>(key, true, out var k))
            return new Hotkey(mods, (uint)k, name + k);
        return new Hotkey(Native.MOD_WIN | Native.MOD_ALT, 'P', "Win+Alt+P");
    }
}
