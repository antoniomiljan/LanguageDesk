namespace LanguageDesk;

static class Program
{
    // what a second copy tells the running one (it finds it by its message window's title)
    public static readonly int ShowPickerMessage = (int)Native.RegisterWindowMessage("LanguageDesk.ShowPicker");
    public static readonly int QuitMessage = (int)Native.RegisterWindowMessage("LanguageDesk.Quit");

    //   LanguageDesk.exe              start (or, if it's running, open the picker)
    //   LanguageDesk.exe /startup     started with Windows: no "is running" note
    //   LanguageDesk.exe /quit        Setup, before updating or uninstalling: the running copy puts the person's
    //                                 wallpaper back and ends; this waits for that
    [STAThread]
    static int Main(string[] args)
    {
        bool Has(string a) => args.Contains(a, StringComparer.OrdinalIgnoreCase);
        // programs it starts (the browser for a link) inherit this folder; left at the install folder, one still running
        // would keep uninstall from removing it
        try { Directory.SetCurrentDirectory(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)); } catch { }
        using var single = new Mutex(true, @"Local\LanguageDesk", out var first);
        if (Has("/quit"))
        {
            if (first)
                return 0;
            Tell(QuitMessage);
            try { return single.WaitOne(10000) ? 0 : 1; }
            catch (AbandonedMutexException) { return 0; }
        }
        if (!first)
        {
            // /sync comes from Setup or dev-sync restarting it: one already running needs nothing
            if (!Has("/startup") && !Has("/sync"))
                Tell(ShowPickerMessage);
            return 0;
        }
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => Log.Error("unhandled", e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Log.Write($"crash: {e.ExceptionObject}");
        ApplicationConfiguration.Initialize();
        Application.Run(new App(args));
        return 0;
    }

    static void Tell(int message)
    {
        var hwnd = Native.FindWindow(null, "LanguageDesk.messages");
        if (hwnd != IntPtr.Zero)
            Native.PostMessage(hwnd, (uint)message, 0, 0);
    }
}
