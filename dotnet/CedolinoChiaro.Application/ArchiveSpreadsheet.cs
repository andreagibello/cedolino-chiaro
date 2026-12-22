using System.Globalization;
using System.Text;

namespace CedolinoChiaro.Application;

public static class ArchiveSpreadsheet
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");

    public static string Export(IEnumerable<ArchivedPayroll> documents)
    {
        var csv = new StringBuilder("Documento;Periodo;Tipo documento;Netto dichiarato (EUR);Voce;Categoria;Importo;Unità\r\n");
        var number = 0;
        foreach (var document in documents.OrderBy(row => row.Period))
        {
            number++;
            if (document.LineItems.Count == 0 && document.Details.Count == 0)
                AddRow("", "", null, "");
            foreach (var line in document.LineItems)
                AddRow(line.Description, line.Category, line.Amount, "EUR");
            foreach (var detail in document.Details)
                AddRow(detail.Name, "Riepilogo", detail.Amount, detail.IsHours ? "ore" : "EUR");

            void AddRow(string label, string category, decimal? amount, string unit)
            {
                csv.Append(CultureInfo.InvariantCulture, $"{number};{document.Period:yyyy-MM};");
                csv.Append(Cell(document.Type)).Append(';').Append(Number(document.DeclaredNet)).Append(';')
                    .Append(Cell(label)).Append(';').Append(Cell(category)).Append(';')
                    .Append(Number(amount)).Append(';').Append(unit).Append("\r\n");
            }
        }

        return csv.ToString();
    }

    private static string Number(decimal? amount) => amount?.ToString("0.00", Italian) ?? "";

    private static string Cell(string text)
    {
        var trim = text.AsSpan().TrimStart();
        if (!trim.IsEmpty && trim[0] is '=' or '+' or '-' or '@')
            text = "'" + text;
        return '"' + text.Replace("\"", "\"\"") + '"';
    }
}
