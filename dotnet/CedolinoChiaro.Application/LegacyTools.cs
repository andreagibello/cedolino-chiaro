using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CedolinoChiaro.Application;

public sealed record GlossaryEntry(string Term, string LocalName, string Explanation)
{
    public string? Translation => Term == LocalName ? null : LocalName;
}

public enum ClarificationReason { Meaning, Changed, Incorrect, Missing }

public static partial class LegacyTools
{
    private static readonly Lazy<Dictionary<string, GlossaryEntry[]>> Glossary = new(() =>
    {
        using var resource = typeof(LegacyTools).Assembly.GetManifestResourceStream("CedolinoChiaro.Glossary.json")
            ?? throw new InvalidOperationException("The payroll glossary is missing.");
        return JsonSerializer.Deserialize<Dictionary<string, GlossaryEntry[]>>(resource)
            ?? throw new InvalidDataException("The payroll glossary is empty.");
    });

    public static IReadOnlyList<GlossaryEntry> SearchGlossary(string? query, InterfaceLanguage language)
    {
        var entries = Glossary.Value[language.Code];
        if (string.IsNullOrWhiteSpace(query))
            return entries;

        var compare = language.DateCulture.CompareInfo;
        const CompareOptions options = CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace;
        var words = query.Split([' ', '?', ',', '.', ';', '!', '¿', '？'], StringSplitOptions.RemoveEmptyEntries)
            .Where(word => word.Length >= 3).Take(20).ToArray();
        if (words.Length == 0)
            return entries.Where(entry => compare.IsPrefix(entry.Term, query.Trim(), options) ||
                compare.IsPrefix(entry.LocalName, query.Trim(), options)).ToArray();

        return entries.Select(entry => (Entry: entry, Rank: words.Count(word =>
                compare.IndexOf(entry.Term, word, options) >= 0 || compare.IndexOf(entry.LocalName, word, options) >= 0)))
            .Where(match => match.Rank > 0).OrderByDescending(match => match.Rank).Select(match => match.Entry).ToArray();
    }

    public static string ComposeClarification(string item, ClarificationReason reason, int addressee)
    {
        var name = string.Join(" ", item.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (name.Length is < 1 or > 120)
            throw new ArgumentOutOfRangeException(nameof(item));

        var greeting = addressee switch
        {
            0 => "Gentile datore di lavoro,",
            1 => "Gentile ufficio del personale,",
            2 => "Gentile consulente del lavoro,",
            _ => throw new ArgumentOutOfRangeException(nameof(addressee))
        };

        var request = reason switch
        {
            ClarificationReason.Meaning => $"Non mi è chiaro cosa indichi la voce «{name}».",
            ClarificationReason.Changed => $"La voce «{name}» è cambiata rispetto al mese precedente.",
            ClarificationReason.Incorrect => $"Vorrei verificare l’importo della voce «{name}».",
            ClarificationReason.Missing => $"Vorrei verificare se manca qualcosa nella voce «{name}».",
            _ => throw new ArgumentOutOfRangeException(nameof(reason))
        };

        return $"{greeting}\nvorrei un chiarimento sulla mia busta paga. {request}\nPotete spiegarmi come è stato determinato l’importo?\nGrazie e cordiali saluti.";
    }

    public static IReadOnlyList<string> MessageSignals(string message)
    {
        var text = message.Trim();
        var signals = new List<string>();
        var isInps = InpsWords().IsMatch(text);
        if (Link().IsMatch(text) && isInps)
            signals.Add("ShieldSignalLink");
        if (Credentials().IsMatch(text))
            signals.Add("ShieldSignalCredentials");
        if (FinancialData().IsMatch(text))
            signals.Add("ShieldSignalFunds");
        if (Pressure().IsMatch(text))
            signals.Add("ShieldSignalPressure");
        if (SensitiveAction().IsMatch(text))
            signals.Add("ShieldSignalAction");
        return signals;
    }

    public static DateOnly? NextSeniorityMonth(DateOnly previous, int intervalMonths, DateOnly today)
    {
        if (intervalMonths is < 1 or > 120)
            return null;
        var first = new DateOnly(previous.Year, previous.Month, 1);
        var elapsed = (today.Year - first.Year) * 12 + today.Month - first.Month;
        var periods = Math.Max(1, (elapsed + intervalMonths - 1) / intervalMonths);
        var next = ((long)first.Year - 1) * 12 + first.Month - 1 + (long)periods * intervalMonths;
        return next < 9999 * 12 ? first.AddMonths(checked(periods * intervalMonths)) : null;
    }

    public static DateOnly? NextPayDate(int day, DateOnly today)
    {
        if (day is < 1 or > 31)
            return null;
        var month = new DateOnly(today.Year, today.Month, 1);
        var date = InMonth(month);
        if (date >= today)
            return date;
        return month.Year == 9999 && month.Month == 12 ? null : InMonth(month.AddMonths(1));

        DateOnly InMonth(DateOnly value) =>
            new(value.Year, value.Month, Math.Min(day, DateTime.DaysInMonth(value.Year, value.Month)));
    }

    public static string ExportReminder(DateOnly date, bool seniority, DateTimeOffset exportedAt)
    {
        var label = seniority ? "Controlla lo scatto di anzianità" : "Controlla l’accredito dello stipendio";
        var kind = seniority ? "scatto" : "stipendio";
        return string.Create(CultureInfo.InvariantCulture,
            $"BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Cedolino Chiaro//Promemoria//IT\r\nBEGIN:VEVENT\r\nUID:{kind}-{date:yyyyMMdd}@cedolino-chiaro\r\nDTSTAMP:{exportedAt.UtcDateTime:yyyyMMdd'T'HHmmss'Z'}\r\nDTSTART;VALUE=DATE:{date:yyyyMMdd}\r\nSUMMARY:{label}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT9H\r\nDESCRIPTION:{label}\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n");
    }

    [GeneratedRegex(@"\b(?:inps|cedolin\w*|pension\w*|naspi|bonus)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex InpsWords();
    [GeneratedRegex(@"https?://|www\.|\b[a-z0-9-]+\.(?:it|com|net|org|info|xyz|ly)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Link();
    [GeneratedRegex(@"\b(?:pin|password|otp|spid|credenziali|codice di verifica)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Credentials();
    [GeneratedRegex(@"\b(?:iban|cvv|pagamento|bonifico|carta di credito|ricarica)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex FinancialData();
    [GeneratedRegex(@"\b(?:urgent\w*|entro \d+ ore|bloccat\w*|sospes\w*|ultim[oa] avviso)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Pressure();
    [GeneratedRegex(@"\b(?:selfie|documento d.identit\w*|installa\w*|apk|aggiorna i tuoi dati)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SensitiveAction();
}
