using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace LanguageDesk;

// One-time migration from the AutoHotkey version, which ran the desks in Edge from file:// pages with a dedicated
// profile (%LOCALAPPDATA%\LanguageDesk\edge). A hidden WebView2 opens a copy of that profile, reads the "ld-*" local
// storage keys and writes them under the current origin. The old profile is left in place.
static class Migration
{
    static string Temp => Path.Combine(Paths.Data, "migrate");

    public static async Task Run()
    {
        if (App.Settings.Get("migrated") != "")
        {
            await RemoveTemp();
            return;
        }
        var oldStorage = Path.Combine(Paths.OldEdgeProfile, "Default", "Local Storage");
        if (!Directory.Exists(oldStorage))
        {
            App.Settings.Set("migrated", "nothing");
            return;
        }
        var tmp = Temp;
        using var form = new Form { ShowInTaskbar = false, FormBorderStyle = FormBorderStyle.None, Size = new Size(1, 1), Location = new Point(-32000, -32000), StartPosition = FormStartPosition.Manual };
        try
        {
            if (Directory.Exists(tmp))
                Directory.Delete(tmp, true);
            CopyDir(oldStorage, Path.Combine(tmp, "EBWebView", "Default", "Local Storage"));
            File.WriteAllText(Path.Combine(tmp, "read.html"), "<!doctype html><title>read</title>");
            form.Show();

            // 1. the old progress, from file:// (every file:// page shares one storage)
            var json = await InWebView(form, await CoreWebView2Environment.CreateAsync(null, tmp), new Uri(Path.Combine(tmp, "read.html")).AbsoluteUri,
                "JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('ld-')).map(k => [k, localStorage.getItem(k)])))");
            var saved = JsonSerializer.Deserialize<string>(json) ?? "{}";
            var keys = JsonSerializer.Deserialize<Dictionary<string, string>>(saved) ?? [];
            if (keys.Count == 0)
            {
                App.Settings.Set("migrated", "nothing");
                return;
            }
            // 2. into the new address's storage; a language already started in this version keeps its own
            var env = await DeskForm.Environment();
            var script = $"(() => {{ const old = {saved}; let n = 0; for (const k in old) if (localStorage.getItem(k) === null) {{ localStorage.setItem(k, old[k]); n++; }} return n; }})()";
            var copied = await InWebView(form, env, DeskForm.Origin + "migrate.html", script, serveBlank: true);
            App.Settings.Set("migrated", DateTime.Now.ToString("yyyy-MM-dd"));
            Log.Write($"progress from the AutoHotkey version ({string.Join(", ", keys.Keys)}): {copied} moved, the rest were already here");
        }
        catch (Exception e)
        {
            // retried on the next start; the desks work meanwhile, and a backup can be restored from Settings
            Log.Error("moving old progress", e);
        }
        finally
        {
            form.Close();
            await RemoveTemp();
        }
    }

    // the browser process holds the folder briefly after the control is disposed
    static async Task RemoveTemp()
    {
        for (var i = 0; i < 20 && Directory.Exists(Temp); i++)
        {
            try { Directory.Delete(Temp, true); }
            catch { await Task.Delay(500); }
        }
    }

    static async Task<string> InWebView(Form host, CoreWebView2Environment env, string url, string script, bool serveBlank = false)
    {
        using var web = new WebView2 { Dock = DockStyle.Fill };
        host.Controls.Add(web);
        await web.EnsureCoreWebView2Async(env);
        if (serveBlank)
        {
            // a blank page on the desks' origin, so no desk script runs
            web.CoreWebView2.AddWebResourceRequestedFilter(url, CoreWebView2WebResourceContext.Document);
            web.CoreWebView2.WebResourceRequested += (_, a) =>
                a.Response = web.CoreWebView2.Environment.CreateWebResourceResponse(
                    new MemoryStream("<!doctype html><title>migrate</title>"u8.ToArray()), 200, "OK", "Content-Type: text/html");
        }
        var done = new TaskCompletionSource<bool>();
        web.CoreWebView2.NavigationCompleted += (_, a) => done.TrySetResult(a.IsSuccess);
        web.CoreWebView2.Navigate(url);
        if (await Task.WhenAny(done.Task, Task.Delay(20000)) != done.Task || !done.Task.Result)
            throw new Exception($"couldn't open {url}");
        var result = await web.CoreWebView2.ExecuteScriptAsync(script);
        host.Controls.Remove(web);
        return result;
    }

    static void CopyDir(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.GetFiles(from))
            if (!Path.GetFileName(f).Equals("LOCK", StringComparison.OrdinalIgnoreCase))
                File.Copy(f, Path.Combine(to, Path.GetFileName(f)), true);
        foreach (var d in Directory.GetDirectories(from))
            CopyDir(d, Path.Combine(to, Path.GetFileName(d)));
    }
}
