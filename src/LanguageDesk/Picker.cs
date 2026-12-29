namespace LanguageDesk;

// "What are we studying?": a card per desk. ← → and Enter, the desk's number, or a click; 0 or the bar under the
// cards stops studying; Esc or clicking elsewhere closes it.
sealed class Picker : Form
{
    static readonly Color Back = Color.FromArgb(0x15, 0x17, 0x1a), Card = Color.FromArgb(0x2a, 0x2d, 0x31),
        Tile = Color.FromArgb(0x1f, 0x22, 0x26), Gold = Color.FromArgb(0xc9, 0xa3, 0x5b), StopOn = Color.FromArgb(0x5a, 0x4a, 0x2e),
        Text1 = Color.FromArgb(0xf3, 0xef, 0xe8), Text2 = Color.FromArgb(0xa8, 0xa2, 0x9a);

    readonly List<(string key, Control frame, Color on)> items = [];
    readonly int deskCount;
    int sel;
    readonly Action<string> choose;

    public Picker(IReadOnlyList<Pack> packs, string current, Action<string> choose)
    {
        this.choose = choose;
        deskCount = packs.Count;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Back;
        KeyPreview = true;
        AutoScaleMode = AutoScaleMode.None;      // sizes below are scaled by hand (S)
        Text = "LanguageDesk";

        var dpi = DeviceDpi / 96f;
        int S(float v) => (int)Math.Round(v * dpi);
        var area = System.Windows.Forms.Screen.FromPoint(Cursor.Position).WorkingArea;    // opens where the person is looking

        var title = new Label { Text = "What are we studying?", ForeColor = Text1, Font = new Font("Segoe UI Semibold", 20), AutoSize = true, Location = new Point(S(28), S(20)) };
        Controls.Add(title);
        var hint = new Label
        {
            Text = (packs.Count > 1 ? $"← → and Enter, 1–{packs.Count}, or click" : "Enter, 1, or click") + "   —   Esc to close",
            ForeColor = Text2, Font = new Font("Segoe UI", 11), AutoSize = true,
        };
        Controls.Add(hint);
        hint.Location = new Point(title.Right + S(16), title.Top + S(12));

        // cards shrink to fit the screen (three desks don't fit at 400 px on a 1280-wide screen)
        int gap = S(28), top = S(82), n = packs.Count;
        int w = Math.Min(S(400), (area.Width - S(56) - (n - 1) * gap) / n - S(8)), h = w * 9 / 16;
        for (int i = 0; i < n; i++)
        {
            var p = packs[i];
            int x = S(28) + i * (w + S(8) + gap);
            var frame = new Panel { Location = new Point(x, top), Size = new Size(w + S(8), h + S(8)), BackColor = Card, Padding = new Padding(S(4)) };
            Control face = p.Thumb is { } thumb
                ? new PictureBox { Dock = DockStyle.Fill, SizeMode = PictureBoxSizeMode.Zoom, ImageLocation = thumb, BackColor = Tile }
                : new Label { Dock = DockStyle.Fill, Text = p.Native, TextAlign = ContentAlignment.MiddleCenter, ForeColor = Text1, BackColor = Tile, Font = new Font("Segoe UI Semibold", Math.Max(16, w / dpi / 9)) };
            frame.Controls.Add(face);
            var label = new Label
            {
                Text = $"{i + 1}   {p.Label}{(p.Key == current ? "   ✓" : "")}", ForeColor = Text1, Font = new Font("Segoe UI Semibold", 15),
                AutoSize = false, Location = new Point(x, top + h + S(20)), Size = new Size(w + S(8), S(34)),
            };
            Controls.Add(frame);
            Controls.Add(label);
            foreach (var c in new[] { frame, face, label })
                c.Click += (_, _) => Choose(p.Key);
            items.Add((p.Key, frame, Gold));
        }
        int width = Math.Max(S(56) + n * (w + S(8)) + (n - 1) * gap, S(720)), height = top + h + S(80);
        if (current != "none")
        {
            var stop = new Label
            {
                Text = "0   Stop studying — back to my normal desktop", ForeColor = Text1, BackColor = Card, Font = new Font("Segoe UI Semibold", 12),
                TextAlign = ContentAlignment.MiddleCenter, Location = new Point(S(28), height), Size = new Size(width - S(56), S(44)),
            };
            stop.Click += (_, _) => Choose("none");
            Controls.Add(stop);
            items.Add(("none", stop, StopOn));
            height += S(70);
        }
        Bounds = new Rectangle(area.X + (area.Width - width) / 2, area.Y + (area.Height - height) / 2, width, height);
        // start on the other desk: switching is the usual reason to open the picker
        var cur = packs.ToList().FindIndex(p => p.Key == current);
        Highlight(cur >= 0 ? (cur + 1) % n : 0);
        Deactivate += (_, _) => Close();
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = Native.DWMWCP_ROUND;
        Native.DwmSetWindowAttribute(Handle, Native.DWMWA_WINDOW_CORNER_PREFERENCE, ref round, sizeof(int));
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        Activate();
    }

    void Highlight(int i)
    {
        sel = i;
        for (int n = 0; n < items.Count; n++)
            items[n].frame.BackColor = n == i ? items[n].on : Card;
    }

    void Choose(string key)
    {
        Close();
        choose(key);
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        switch (keyData)
        {
            case Keys.Escape: Close(); return true;
            case Keys.Left: if (sel < deskCount) Highlight((sel - 1 + deskCount) % deskCount); return true;
            case Keys.Right: if (sel < deskCount) Highlight((sel + 1) % deskCount); return true;
            case Keys.Down: if (items.Count > deskCount) Highlight(items.Count - 1); return true;
            case Keys.Up: if (sel >= deskCount) Highlight(deskCount - 1); return true;
            case Keys.Enter or Keys.Space: Choose(items[sel].key); return true;
        }
        int digit = keyData is >= Keys.D0 and <= Keys.D9 ? keyData - Keys.D0 : keyData is >= Keys.NumPad0 and <= Keys.NumPad9 ? keyData - Keys.NumPad0 : -1;
        if (digit == 0 && items.Count > deskCount)
            Choose("none");
        else if (digit >= 1 && digit <= deskCount)
            Choose(items[digit - 1].key);
        return digit >= 0 || base.ProcessCmdKey(ref msg, keyData);
    }
}
