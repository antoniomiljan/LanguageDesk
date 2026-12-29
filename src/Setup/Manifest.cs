using System.Collections.Generic;
using System.IO;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;

namespace LanguageDeskSetup
{
    // packs.json, as build/package-public.sh writes it for a release: what there is to install, each file's size and
    // SHA-256, so Setup takes only files that are exactly the ones released
    [DataContract]
    public class Manifest
    {
        [DataMember(Name = "format")] public int Format;
        [DataMember(Name = "version")] public string Version;
        [DataMember(Name = "setup")] public Part Setup;
        [DataMember(Name = "core")] public Part Core;
        [DataMember(Name = "runtime")] public Part Runtime;
        [DataMember(Name = "speech")] public Part Speech;
        [DataMember(Name = "packs")] public List<Part> Packs;

        public const int KnownFormat = 2;

        public static Manifest Parse(string json)
        {
            Manifest m;
            try { m = Json.Read<Manifest>(json); }
            catch (SerializationException) { throw new InvalidDataException("The list of languages is damaged."); }
            if (m.Format > KnownFormat)
                throw new InvalidDataException("This release needs a newer Setup: download Setup.exe from the release page again.");
            if (m.Format < KnownFormat || m.Core == null || m.Runtime == null || m.Packs == null || m.Packs.Count == 0)
                throw new InvalidDataException("The list of languages is empty or damaged.");
            m.Core.Code = "core";
            m.Runtime.Code = "runtime";
            if (m.Speech != null)
                m.Speech.Code = "speech";
            if (m.Setup != null)
                m.Setup.Code = "setup";
            return m;
        }
    }

    [DataContract]
    public class Part
    {
        [DataMember(Name = "code")] public string Code;
        [DataMember(Name = "name")] public string Name;
        [DataMember(Name = "label")] public string Label;
        [DataMember(Name = "file")] public string File;
        [DataMember(Name = "bytes")] public long Bytes;
        [DataMember(Name = "sha256")] public string Sha256;
    }

    // install.json in the install folder: which release file each part came from and the files it put there, so an
    // update can skip what hasn't changed and remove what a part no longer has
    [DataContract]
    public class InstallState
    {
        [DataMember(Name = "version")] public string Version;
        [DataMember(Name = "parts")] public List<InstalledPart> Parts = new List<InstalledPart>();

        public InstalledPart Find(string code) => Parts.Find(p => p.Code == code);

        public static InstallState Load(string dir)
        {
            var f = Path.Combine(dir, "install.json");
            try { return System.IO.File.Exists(f) ? Json.Read<InstallState>(System.IO.File.ReadAllText(f, Encoding.UTF8)) : null; }
            catch { return null; }
        }

        public void Save(string dir) => System.IO.File.WriteAllText(Path.Combine(dir, "install.json"), Json.Write(this), new UTF8Encoding(false));
    }

    [DataContract]
    public class InstalledPart
    {
        [DataMember(Name = "code")] public string Code;
        [DataMember(Name = "sha256")] public string Sha256;
        [DataMember(Name = "files")] public List<string> Files = new List<string>();
    }

    static class Json
    {
        public static T Read<T>(string json)
        {
            using (var s = new MemoryStream(Encoding.UTF8.GetBytes(json)))
                return (T)new DataContractJsonSerializer(typeof(T)).ReadObject(s);
        }

        public static string Write<T>(T value)
        {
            using (var s = new MemoryStream())
            {
                new DataContractJsonSerializer(typeof(T)).WriteObject(s, value);
                return Encoding.UTF8.GetString(s.ToArray());
            }
        }
    }
}
