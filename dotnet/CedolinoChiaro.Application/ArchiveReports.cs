using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace CedolinoChiaro.Application;

public sealed record MonthlyNet(int Year, int Month, string DocumentType, int Documents, decimal DeclaredNet);
public sealed record AnnualNet(int Year, string DocumentType, int Months, int Documents, decimal DeclaredNet);
public sealed record AnnualNetComparison(decimal CurrentNet, decimal PreviousNet, int MatchingMonths)
{
    public decimal Difference => CurrentNet - PreviousNet;
}

public sealed record ArchiveReport(IReadOnlyList<MonthlyNet> Months, IReadOnlyList<AnnualNet> Years,
    int DocumentsWithoutVerifiedPeriodOrNet)
{
    public decimal? ComparePreviousMonth(MonthlyNet selected)
    {
        if (selected.Year == 1900 && selected.Month == 1)
            return null;

        var priorPeriod = new DateTime(selected.Year, selected.Month, 1).AddMonths(-1);
        var previous = Months.FirstOrDefault(month => month.Year == priorPeriod.Year &&
            month.Month == priorPeriod.Month && month.DocumentType == selected.DocumentType);
        return previous is null ? null : selected.DeclaredNet - previous.DeclaredNet;
    }

    public AnnualNetComparison? ComparePreviousYear(AnnualNet selected)
    {
        var current = Months.Where(month => month.Year == selected.Year && month.DocumentType == selected.DocumentType);
        var previous = Months.Where(month => month.Year == selected.Year - 1 && month.DocumentType == selected.DocumentType);
        var matching = current.Join(previous, month => month.Month, month => month.Month,
            (now, before) => (Current: now.DeclaredNet, Previous: before.DeclaredNet)).ToArray();
        return matching.Length == 0 ? null
            : new(matching.Sum(month => month.Current), matching.Sum(month => month.Previous), matching.Length);
    }

    public string ToCsv()
    {
        var culture = CultureInfo.GetCultureInfo("it-IT");
        var csv = new StringBuilder("Anno;Mese;Tipo;Documenti;Netto dichiarato\r\n");
        foreach (var month in Months)
        {
            csv.Append(CultureInfo.InvariantCulture, $"{month.Year};{month.Month:00};{month.DocumentType};{month.Documents};")
                .Append(month.DeclaredNet.ToString("F2", culture)).Append("\r\n");
        }

        return csv.ToString();
    }
}

public sealed class ArchiveReports(IArchiveStore archive)
{
    public async Task<ArchiveReport> ReadAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var payload = await archive.ReadAsync(id, cancellationToken).ConfigureAwait(false);
        try
        {
            return Build(payload, cancellationToken);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
    }

    public static ArchiveReport Build(ReadOnlyMemory<byte> payload, CancellationToken cancellationToken = default)
    {
        using var snapshot = JsonDocument.Parse(payload);
        var months = new Dictionary<(int Year, int Month, string Type), (int Count, decimal Net)>();
        var missing = 0;
        foreach (var item in snapshot.RootElement.GetProperty("cedolini").EnumerateObject())
        {
            cancellationToken.ThrowIfCancellationRequested();
            var document = item.Value;
            if (document.ValueKind != JsonValueKind.Object ||
                GetPeriod(document) is not { } period ||
                !TryDeclaredNet(document, out var net))
            {
                missing++;
                continue;
            }

            var type = GetDocumentType(item.Name, document);
            var key = (period.Year, period.Month, type);
            var prior = months.GetValueOrDefault(key);
            months[key] = (prior.Count + 1, prior.Net + net);
        }

        var monthly = months.OrderByDescending(row => row.Key.Year).ThenByDescending(row => row.Key.Month)
            .ThenBy(row => row.Key.Type, StringComparer.Ordinal)
            .Select(row => new MonthlyNet(row.Key.Year, row.Key.Month, row.Key.Type, row.Value.Count, row.Value.Net))
            .ToArray();
        var annual = monthly.GroupBy(row => (row.Year, row.DocumentType))
            .Select(g => new AnnualNet(g.Key.Year, g.Key.DocumentType, g.Count(),
                g.Sum(row => row.Documents), g.Sum(row => row.DeclaredNet))).ToArray();
        return new ArchiveReport(monthly, annual, missing);
    }

    internal static string GetDocumentType(string id, JsonElement document)
    {
        var type = document.TryGetProperty("tipoDoc", out var kind) && kind.ValueKind == JsonValueKind.String
            ? kind.GetString() : id.Split('-', 2)[0];
        if (id.Length > 0 && id.All(char.IsAsciiDigit) && (type is null || type == id))
            type = "pensione";

        return type switch
        {
            "busta" => "Busta paga",
            "pensione" => "Pensione",
            _ => "Altro"
        };
    }

    internal static DateOnly? GetPeriod(JsonElement document) =>
        TryInteger(document, "anno", out var year) && year is >= 1900 and <= 9999 &&
        TryInteger(document, "mese", out var month) && month is >= 1 and <= 12
            ? new DateOnly(year, month, 1)
            : null;

    internal static bool TryDeclaredNet(JsonElement document, out decimal amount)
    {
        amount = 0m;
        if (!document.TryGetProperty("voci", out var lines) || lines.ValueKind != JsonValueKind.Array)
            return false;

        var valid = false;
        foreach (var line in lines.EnumerateArray())
        {
            if (line.ValueKind != JsonValueKind.Object || !line.TryGetProperty("cat", out var category) ||
                category.ValueKind != JsonValueKind.String || category.GetString() != "Netto")
                continue;

            valid = line.TryGetProperty("importo", out var value) && value.ValueKind == JsonValueKind.Number &&
                value.TryGetInt64(out _);
            if (valid)
                amount = value.GetInt64() / 100m;
        }

        return valid;
    }

    private static bool TryInteger(JsonElement document, string property, out int number)
    {
        number = 0;
        return document.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.Number &&
            value.TryGetInt32(out number);
    }
}
