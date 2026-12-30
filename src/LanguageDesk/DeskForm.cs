using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace LanguageDesk;

// A desk: a borderless window covering one monitor, parented to the desktop layer, hosting the page in WebView2.
//
// The install folder is served at https://languagedesk.example/ (.example is reserved, so it can never resolve) and
// the user's background pictures at https://background.languagedesk.example/; neither touches the network.
sealed class DeskForm : Form
{
    public const string Host = "languagedesk.example", BackgroundHost = "background.languagedesk.example";
    static readonly HashSet<string> EditingItems = ["undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "selectAll"];
    public static readonly string Origin = $"https://{Host}/";

    static Task<CoreWebView2Environment>? environment;
    public static Task<CoreWebView2Environment> Environment()
    {
        // failures aren't cached, so the next desk retries after WebView2 is installed
        if (environment is { IsFaulted: true } or { IsCanceled: true })
            environment = null;
        // webview2_folder (testing): a fixed-version runtime to use instead of the installed one; an empty folder
        // simulates a machine without WebView2
        var folder = App.Settings.Get("webview2_folder");
        return environment ??= CoreWebView2Environment.CreateAsync(folder == "" ? null : folder, Paths.WebView,
            new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));
    }

    // With every desk closed the browser process exits; the next desk starts a new one
    public static async Task EndBrowser()
    {
        if (environment is not { IsCompletedSuccessfully: true })
            return;
        var gone = new TaskCompletionSource();
        environment.Result.BrowserProcessExited += (_, _) => gone.TrySetResult();
        environment = null;
        await Task.WhenAny(gone.Task, Task.Delay(5000));
    }

    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(21, 23, 26) };
    readonly string url;
    public Rectangle Screen { get; }
    public uint Dpi { get; private set; }
    public bool Ready { get; private set; }

    // WebView2 grabs keyboard focus while it starts and loads; unless the user just chose this desk (KeepFocus), focus
    // is returned to the previous window
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    public bool KeepFocus { get; set; }
    readonly IntPtr before = Native.GetForegroundWindow();

    void GiveFocusBack()
    {
        if (KeepFocus || before == IntPtr.Zero || !Native.IsWindow(before))
            return;
        var fg = Native.GetForegroundWindow();
        if (fg == Handle || (fg != before && Native.IsChild(Handle, fg)))
            Native.SetForegroundWindow(before);
    }
    public event Action<Exception?>? Failed;

    public DeskForm(string url, Rectangle screen)
    {
        this.url = url;
        Screen = screen;
        Text = "LanguageDesk";
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Bounds = screen;
        BackColor = Color.FromArgb(21, 23, 26);
        Controls.Add(web);
    }

    // not in Alt+Tab
    // never activate on show: reopening (after an update, an Explorer restart, a DPI change) must not steal focus;
    // a desk the user chooses gets it through TakeFocus
    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x80; return p; }      // WS_EX_TOOLWINDOW
    }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        Desktop.Embed(Handle, Screen);
        Dpi = Native.GetDpiForWindow(Handle);
        try
        {
            await web.EnsureCoreWebView2Async(await Environment());
        }
        catch (Exception ex)
        {
            Log.Error("WebView2", ex);
            Failed?.Invoke(ex);
            return;
        }
        var core = web.CoreWebView2;
        // Answered here rather than by SetVirtualHostNameToFolderMapping, which can't add headers: the page has to be
        // cross-origin isolated (COOP + COEP) for the speaking check to run Whisper on several threads
        core.AddWebResourceRequestedFilter(Origin + "*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.Document);
        core.WebResourceRequested += (_, a) => a.Response = Serve(core.Environment, a.Request.Uri);
        Directory.CreateDirectory(Paths.Backgrounds);
        core.SetVirtualHostNameToFolderMapping(BackgroundHost, Paths.Backgrounds, CoreWebView2HostResourceAccessKind.Allow);
        var s = core.Settings;
        var dev = Debugger.IsAttached || App.Settings.Get("devtools") == "1";
        s.AreBrowserAcceleratorKeysEnabled = dev;        // no F5, Ctrl+P, Ctrl+F and the like on a desktop; F12 for devtools
        s.IsZoomControlEnabled = false;
        s.IsStatusBarEnabled = false;
        s.AreDevToolsEnabled = dev;
        s.IsPasswordAutosaveEnabled = false;
        s.IsGeneralAutofillEnabled = false;
        // microphone only; every other permission is denied
        core.PermissionRequested += (_, a) =>
        {
            if (a.PermissionKind == CoreWebView2PermissionKind.Microphone && a.Uri.StartsWith(Origin, StringComparison.OrdinalIgnoreCase))
            {
                a.State = CoreWebView2PermissionState.Allow;
                a.SavesInProfile = true;
            }
        };
        // strip the browser context menu (Back, Refresh, Save as, Print, …); text fields keep the editing items
        core.ContextMenuRequested += (_, a) =>
        {
            if (dev)
                return;
            if (!a.ContextMenuTarget.IsEditable)
            {
                a.Handled = true;
                return;
            }
            var items = a.MenuItems;
            for (var i = items.Count - 1; i >= 0; i--)
                if (items[i].Kind != CoreWebView2ContextMenuItemKind.Separator && !EditingItems.Contains(items[i].Name))
                    items.RemoveAt(i);
            for (var i = items.Count - 1; i >= 0; i--)
                if (items[i].Kind == CoreWebView2ContextMenuItemKind.Separator && (i == 0 || i == items.Count - 1 || items[i - 1].Kind == CoreWebView2ContextMenuItemKind.Separator))
                    items.RemoveAt(i);
            a.Handled = items.Count == 0;
        };
        // external links open in the default browser
        core.NewWindowRequested += (_, a) => { a.Handled = true; OpenOutside(a.Uri); };
        core.NavigationStarting += (_, a) =>
        {
            if (!a.Uri.StartsWith(Origin, StringComparison.OrdinalIgnoreCase))
            {
                a.Cancel = true;
                OpenOutside(a.Uri);
            }
        };
        core.ProcessFailed += (_, a) =>
        {
            Log.Write($"WebView2 process failed: {a.ProcessFailedKind}");
            if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                Failed?.Invoke(null);
            else if (a.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                core.Reload();
        };
        core.NavigationCompleted += (_, _) =>
        {
            Ready = true;
            GiveFocusBack();
            BeginInvoke(async () => { await Task.Delay(500); if (Alive) GiveFocusBack(); });     // WebView2 may grab it again
        };
        core.Navigate(url);
    }

    static readonly Dictionary<string, string> Types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8", [".js"] = "text/javascript; charset=utf-8", [".mjs"] = "text/javascript; charset=utf-8",
        [".css"] = "text/css; charset=utf-8", [".json"] = "application/json", [".wasm"] = "application/wasm",
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".webp"] = "image/webp", [".svg"] = "image/svg+xml",
        [".woff2"] = "font/woff2", [".txt"] = "text/plain; charset=utf-8",
    };
    // credentialless, not require-corp: the background picture comes from the other host, which sends no CORP header
    const string Isolation = "Cross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Embedder-Policy: credentialless\r\nCross-Origin-Resource-Policy: same-origin\r\n";

    static CoreWebView2WebResourceResponse Serve(CoreWebView2Environment env, string uri)
    {
        try
        {
            var path = Uri.UnescapeDataString(new Uri(uri).AbsolutePath).TrimStart('/').Replace('/', '\\');
            var root = Path.GetFullPath(Paths.App).TrimEnd('\\') + "\\";
            var file = Path.GetFullPath(Path.Combine(root, path));
            if (file.StartsWith(root, StringComparison.OrdinalIgnoreCase) && File.Exists(file))
            {
                var type = Types.GetValueOrDefault(Path.GetExtension(file), "application/octet-stream");
                return env.CreateWebResourceResponse(new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete), 200, "OK", $"Content-Type: {type}\r\n{Isolation}Cache-Control: no-cache");
            }
        }
        catch (Exception e)
        {
            Log.Write($"serving {uri}: {e.Message}");
        }
        return env.CreateWebResourceResponse(null, 404, "Not Found", Isolation.TrimEnd());
    }

    static void OpenOutside(string uri)
    {
        if (uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            try { Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true }); } catch { }
    }

    // Gives keyboard focus to a desk the user just switched to. Windows already treats it as active, but WebView2
    // takes keys only after an explicit focus move, as a click would do.
    public void TakeFocus()
    {
        if (!IsHandleCreated)
            return;
        Native.SendMessage(Handle, Native.WM_ACTIVATE, 0, 0);
        Native.SendMessage(Handle, Native.WM_ACTIVATE, 1, 0);
        Native.SetForegroundWindow(Handle);
        web.Focus();
    }

    public bool Alive => !IsDisposed && IsHandleCreated && Native.IsWindow(Handle);

    protected override void Dispose(bool disposing)
    {
        if (disposing)
            web.Dispose();
        base.Dispose(disposing);
    }
}
