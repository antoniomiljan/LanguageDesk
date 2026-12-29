using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace LanguageDesk;

// A language pack: a folder in app\ with a pack.ini (UTF-8, so the label can be in the language's own script)
record Pack(string Key, string Label, string Lang, string Page, string Voice, int Order, string? Wall, string? Thumb)
{
    public string Native => Label.Split("  ")[0];

    public static List<Pack> Installed()
    {
        var list = new List<Pack>();
        var app = Path.Combine(Paths.App, "app");
        if (!Directory.Exists(app))
            return list;
        foreach (var dir in Directory.GetDirectories(app))
        {
            var ini = Path.Combine(dir, "pack.ini");
            if (!File.Exists(ini))
                continue;
            var v = new Dictionary<string, string>();
            foreach (var line in File.ReadAllLines(ini))
                if (Regex.Match(line, @"^\s*(\w+)\s*=\s*(.*?)\s*$") is { Success: true } m)
                    v[m.Groups[1].Value] = m.Groups[2].Value;
            string Val(string k) => v.TryGetValue(k, out var s) ? s : "";
            if (Val("key") == "" || !File.Exists(Path.Combine(app, Val("page"))))
                continue;
            // a pack's own wallpaper is optional (only the personal builds have them)
            var wall = Path.Combine(Paths.App, "wallpapers", Val("key") + ".jpg");
            var thumb = Path.Combine(Paths.App, "wallpapers", Val("key") + "-thumb.jpg");
            list.Add(new Pack(Val("key"), Val("label"), Val("lang"), Val("page"), Val("voice"),
                int.TryParse(Val("order"), out var o) ? o : 99,
                File.Exists(wall) ? wall : null, File.Exists(thumb) ? thumb : File.Exists(wall) ? wall : null));
        }
        return list.OrderBy(p => p.Order).ThenBy(p => p.Key).ToList();
    }
}

record Monitor(string Id, Rectangle Bounds, bool Main, int Number)
{
    public override string ToString() => $"Display {Number}  ({Bounds.Width}×{Bounds.Height}{(Main ? ", main" : "")})";
}

static class Desktop
{
    static IDesktopWallpaper Wallpaper() => (IDesktopWallpaper)new DesktopWallpaperClass();

    public static List<Monitor> Monitors()
    {
        var list = new List<Monitor>();
        try
        {
            var dw = Wallpaper();
            var main = Screen.PrimaryScreen?.Bounds.Location ?? Point.Empty;
            for (uint i = 0; i < dw.GetMonitorDevicePathCount(); i++)
            {
                var id = dw.GetMonitorDevicePathAt(i);
                Native.RECT r;
                try { r = dw.GetMonitorRECT(id); }
                catch (COMException) { continue; }       // a monitor Windows remembers but isn't connected
                var b = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
                list.Add(new Monitor(id, b, b.Location == main, list.Count + 1));
            }
        }
        catch (Exception e) { Log.Error("monitors", e); }
        return list;
    }

    // settings.ini [desk] monitor= : a number (Display N), "1080" (a 1920×1080 one, the main one if several are), or main;
    // "auto" is what the AutoHotkey version wrote for 1080
    public static Monitor? Find(string want)
    {
        var mons = Monitors();
        if (mons.Count == 0)
            return null;
        if (int.TryParse(want, out var n) && n >= 1 && n <= mons.Count && want != "1080")
            return mons[n - 1];
        bool Is1080(Monitor m) => m.Bounds.Width == 1920 && m.Bounds.Height == 1080;
        if (want is "1080" or "auto")
            return mons.FirstOrDefault(m => Is1080(m) && m.Main) ?? mons.FirstOrDefault(Is1080) ?? mons.FirstOrDefault(m => m.Main) ?? mons[0];
        return mons.FirstOrDefault(m => m.Main) ?? mons[0];
    }

    public static string GetWallpaper(Monitor m)
    {
        try
        {
            var w = Wallpaper().GetWallpaper(m.Id) ?? "";
            if (w != "")
                return w;
        }
        catch { }
        // while Explorer is (re)starting it answers nothing; the one Windows saved is right on one screen and close on several
        return Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Control Panel\Desktop", "WallPaper", "") as string ?? "";
    }

    // "" shows the person's background colour (Windows' "solid colour")
    public static void SetWallpaper(Monitor m, string path)
    {
        try { Wallpaper().SetWallpaper(m.Id, path); }
        catch (Exception e) { Log.Error("set wallpaper", e); }
    }

    // The window holding the desktop icons: Progman, or a WorkerW if a wallpaper tool has split the desktop.
    // The desk is put inside it, over the icons: every window and the taskbar stay above it, it has no taskbar
    // button, and Show desktop (Win+D) leaves it alone.
    public static IntPtr Layer()
    {
        var progman = Native.FindWindow("Progman", null);
        if (Native.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
            return progman;
        var w = IntPtr.Zero;
        while ((w = Native.FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero)
            if (Native.FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
                return w;
        return progman;
    }

    public static void Embed(IntPtr hwnd, Rectangle screen)
    {
        var layer = Layer();
        Native.SetParent(hwnd, layer);
        var pt = new Native.POINT { X = screen.X, Y = screen.Y };
        Native.ScreenToClient(layer, ref pt);
        Native.SetWindowPos(hwnd, IntPtr.Zero, pt.X, pt.Y, screen.Width, screen.Height, Native.SWP_NOZORDER | Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW);
    }

    // GA_PARENT, not GetParent: for a window without WS_CHILD, GetParent gives the owner
    public static bool IsEmbedded(IntPtr hwnd) => Native.GetAncestor(hwnd, Native.GA_PARENT) == Layer();
}
