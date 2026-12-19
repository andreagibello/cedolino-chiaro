using System.Globalization;

namespace CedolinoChiaro.Application;

public sealed record InterfaceLanguage(string Code, string Name)
{
    public bool IsRightToLeft => Code == "ar";
    public CultureInfo DateCulture => CultureInfo.GetCultureInfo(Code == "ar" ? "ar-EG" : Code);
}

public static class InterfaceText
{
    public static IReadOnlyList<InterfaceLanguage> Languages { get; } = Array.AsReadOnly<InterfaceLanguage>(
    [
        new("it", "Italiano"), new("en", "English"), new("fr", "Français"), new("de", "Deutsch"), new("es", "Español"),
        new("ro", "Română"), new("sq", "Shqip"), new("uk", "Українська"), new("ar", "العربية"), new("zh", "中文")
    ]);

    private static readonly Dictionary<string, Dictionary<string, string>> Catalog = LoadCatalog();

    public static IEnumerable<string> Keys => Catalog["it"].Keys;

    public static InterfaceLanguage FindLanguage(string? code) =>
        Languages.FirstOrDefault(language => language.Code == code) ?? Languages[0];

    public static string Get(InterfaceLanguage language, string key) => Catalog[language.Code][key];

    private static Dictionary<string, Dictionary<string, string>> LoadCatalog()
    {
        using var resource = typeof(InterfaceText).Assembly.GetManifestResourceStream("CedolinoChiaro.Interface.tsv")
            ?? throw new InvalidOperationException("The interface catalog is missing.");
        using var reader = new StreamReader(resource);
        var columns = reader.ReadLine()?.Split('\t') ?? [];
        if (!columns.SequenceEqual(new[] { "Key" }.Concat(Languages.Select(language => language.Code))))
            throw new InvalidDataException("Invalid language columns in the interface catalog.");

        var catalog = Languages.ToDictionary(language => language.Code, _ => new Dictionary<string, string>());
        while (reader.ReadLine() is { } line)
        {
            var cells = line.Split('\t');
            if (cells.Length != columns.Length || cells.Any(string.IsNullOrWhiteSpace))
                throw new InvalidDataException("Invalid translation row in the interface catalog.");

            for (var index = 1; index < columns.Length; index++)
                catalog[columns[index]].Add(cells[0], cells[index]);
        }

        return catalog;
    }
}
