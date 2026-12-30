using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;

namespace LanguageDeskSetup
{
    // Pick the languages (and the offline speaking check), then Install, or Update when it's installed already
    class SetupForm : Form
    {
        readonly Installer installer;
        readonly string installed = Installer.InstalledDir;
        readonly List<(Part pack, CheckBox box)> boxes = new List<(Part, CheckBox)>();
        readonly CheckBox speech, startup;
        readonly TextBox folder;
        readonly Button browse, install, uninstall, cancel;
        readonly ProgressBar bar;
        readonly Label status;

        public SetupForm(Installer installer)
        {
            this.installer = installer;
            var m = installer.Manifest;
            Text = "LanguageDesk Setup";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            Font = new Font("Segoe UI", 10f);
            BackColor = Color.White;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            AutoScaleDimensions = new SizeF(96f, 96f);
            AutoScaleMode = AutoScaleMode.Dpi;
            AutoSize = true;
            AutoSizeMode = AutoSizeMode.GrowAndShrink;

            var col = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoSize = true, Padding = new Padding(24, 18, 24, 18) };
            Controls.Add(col);
            const int W = 540;
            Label Lbl(string text, float size = 10f, bool bold = false, int top = 0) =>
                new Label { Text = text, AutoSize = true, MaximumSize = new Size(W, 0), Font = new Font("Segoe UI" + (bold ? " Semibold" : ""), size), Margin = new Padding(0, top, 0, 2) };

            col.Controls.Add(Lbl("LanguageDesk", 18f, true));
            col.Controls.Add(Lbl("A study desk that sits on your Windows desktop. Pick the languages you want; the first time you open one it asks your level, or gives you a short test.", top: 4));
            col.Controls.Add(Lbl("Languages", bold: true, top: 14));
            foreach (var p in m.Packs)
            {
                var box = new CheckBox { Text = $"{p.Label}      {MB(p.Bytes)}", AutoSize = true, Checked = Installer.HasPack(installed, p.Code), Margin = new Padding(0, 4, 0, 0) };
                boxes.Add((p, box));
                col.Controls.Add(box);
            }
            col.Controls.Add(Lbl("Options", bold: true, top: 14));
            speech = new CheckBox
            {
                Text = $"Speaking check: the desk listens and checks what you say, on this PC ({MB(m.Speech?.Bytes ?? 0)})",
                AutoSize = true, Checked = installed == null || Installer.HasSpeech(installed), Enabled = m.Speech != null, Margin = new Padding(0, 4, 0, 0),
            };
            startup = new CheckBox
            {
                Text = "Start LanguageDesk with Windows (it waits in the tray; Win+Alt+P opens a desk)",
                AutoSize = true, Checked = installed == null || Installer.StartsWithWindows, Margin = new Padding(0, 4, 0, 0),
            };
            col.Controls.Add(speech);
            col.Controls.Add(startup);
            var first = m.Core.Bytes + m.Runtime.Bytes;
            if (installed == null)
                col.Controls.Add(Lbl($"Also downloaded once: LanguageDesk itself ({MB(first)}).", 9f, top: 6));

            col.Controls.Add(Lbl("Install in", top: 14));
            var row = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0) };
            folder = new TextBox { Width = W - 110, Text = installed ?? Installer.DefaultDir, Enabled = installed == null, Margin = new Padding(0, 3, 8, 0) };
            browse = new Button { Text = "Browse…", Width = 100, Height = 30, Enabled = installed == null };
            browse.Click += (s, e) =>
            {
                using (var d = new FolderBrowserDialog { Description = "Where should LanguageDesk go?", SelectedPath = folder.Text })
                    if (d.ShowDialog(this) == DialogResult.OK)
                        folder.Text = d.SelectedPath;
            };
            row.Controls.Add(folder);
            row.Controls.Add(browse);
            col.Controls.Add(row);

            bar = new ProgressBar { Width = W, Height = 10, Visible = false, Margin = new Padding(0, 16, 0, 0), Maximum = 1000 };
            status = Lbl("", top: 6);
            status.Size = new Size(W, 40);
            status.AutoSize = false;
            col.Controls.Add(bar);
            col.Controls.Add(status);

            var buttons = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0, 6, 0, 0) };
            install = new Button { Text = installed != null ? "Update" : "Install", Width = 160, Height = 36 };
            install.Click += async (s, e) => await Install();
            uninstall = new Button { Text = "Uninstall", Width = 120, Height = 36, Visible = installed != null };
            uninstall.Click += (s, e) => { Hide(); Program.UninstallWithQuestions(installed); Close(); };
            cancel = new Button { Text = "Cancel", Width = 100, Height = 36 };
            cancel.Click += (s, e) => Close();
            buttons.Controls.AddRange(new Control[] { install, uninstall, cancel });
            col.Controls.Add(buttons);
            AcceptButton = install;
            CancelButton = cancel;
        }

        static string MB(long bytes) => $"{Math.Max(1, (bytes + 524288) / 1048576)} MB";

        async System.Threading.Tasks.Task Install()
        {
            var picked = boxes.Where(b => b.box.Checked).Select(b => b.pack.Code).ToList();
            if (picked.Count == 0)
            {
                MessageBox.Show(this, "Pick at least one language.", Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (!Installer.HasWebView2() && MessageBox.Show(this,
                    "LanguageDesk shows its desks with Microsoft Edge WebView2, which this PC doesn't seem to have (Windows 11 and up-to-date Windows 10 do).\n\n"
                    + "Open Microsoft's WebView2 page to get it? (Install LanguageDesk anyway with No.)", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
            {
                Process.Start(new ProcessStartInfo("https://developer.microsoft.com/microsoft-edge/webview2/") { UseShellExecute = true });
                return;
            }
            var dir = installed ?? Program.OwnFolder(folder.Text);
            foreach (Control c in new Control[] { install, uninstall, cancel, browse, folder, speech, startup })
                c.Enabled = false;
            foreach (var b in boxes)
                b.box.Enabled = false;
            bar.Visible = true;
            installer.Progress = (what, f) => BeginInvoke((Action)(() => { status.Text = what; bar.Value = (int)(1000 * Math.Min(1, f)); }));
            try
            {
                bool withSpeech = speech.Checked, withStartup = startup.Checked;
                await System.Threading.Tasks.Task.Run(() => installer.Install(dir, picked, withSpeech, withStartup));
            }
            catch (Exception e)
            {
                Program.Log("install failed: " + e);
                if (installer.WasRunning)
                    Installer.StartAgain(dir);
                status.Text = "Setup didn't finish: " + e.Message;
                foreach (Control c in new Control[] { install, cancel, speech, startup })
                    c.Enabled = true;
                foreach (var b in boxes)
                    b.box.Enabled = true;
                return;
            }
            var done = installer.Summary;
            status.Text = $"{done}. It's in Start, and in the tray when it runs.";
            bar.Value = 1000;
            if (installer.WasRunning)
            {
                Installer.StartAgain(dir);
                var again = installer.DeskWasOpen ? "It's open again, with the desk you had." : "It's running again in the tray; press Win+Alt+P to choose a desk.";
                MessageBox.Show(this, $"{done}.\n\n{again}", Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            else if (installer.LeftRunning)
                MessageBox.Show(this, $"{done}.\n\nIt's still running in the tray; nothing needed closing.", Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
            else if (MessageBox.Show(this, $"{done}.\n\nOpen it now? It waits in the tray; press Win+Alt+P to choose a desk.", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                Process.Start(new ProcessStartInfo(Path.Combine(dir, "LanguageDesk.exe")) { WorkingDirectory = dir, UseShellExecute = true });
            Close();
        }
    }
}
