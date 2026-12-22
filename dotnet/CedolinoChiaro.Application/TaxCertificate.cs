namespace CedolinoChiaro.Application;

public sealed record TaxCertificate(int? IncomeYear, decimal? Income, decimal? IncomeTax,
    decimal? RegionalTax, decimal? Contributions)
{
    public bool HasAmounts => Income.HasValue || IncomeTax.HasValue || RegionalTax.HasValue || Contributions.HasValue;
}

public sealed record TaxCertificateRow(string LabelKey, decimal CertificateAmount, decimal? ArchiveAmount);

public interface ITaxCertificateReader
{
    Task<TaxCertificate> ReadCertificateAsync(Stream source, CancellationToken cancellationToken);
}

public static class TaxCertificateComparison
{
    public static IReadOnlyList<TaxCertificateRow> Compare(TaxCertificate certificate, IEnumerable<ArchivedPayroll> archive)
    {
        var documents = archive.Where(row => certificate.IncomeYear.HasValue && row.Type == "Busta paga" &&
                row.Period?.Year == certificate.IncomeYear).ToArray();
        var december = documents.Where(row => row.Period?.Month == 12).Take(2).ToArray();
        var annual = december.Length == 1 ? december[0].FiscalYear : null;
        var rows = new List<TaxCertificateRow>();
        Add("CertificateIncome", certificate.Income, annual?.Income);
        Add("CertificateIncomeTax", certificate.IncomeTax, annual?.IncomeTax);
        Add("CertificateRegionalTax", certificate.RegionalTax, null);
        Add("CertificateContributions", certificate.Contributions, TotalContributions(documents));
        return rows;

        void Add(string name, decimal? official, decimal? reported)
        {
            if (official is { } amount)
                rows.Add(new(name, amount, reported));
        }
    }

    private static decimal? TotalContributions(ArchivedPayroll[] documents)
    {
        if (documents.Length != 12 || documents.Select(row => row.Period!.Value.Month).Distinct().Count() != 12)
            return null;

        var amounts = documents.Select(row => row.Details.FirstOrDefault(detail =>
            detail.Name == "Contributi INPS" && !detail.IsHours)?.Amount).ToArray();
        return amounts.All(amount => amount.HasValue) ? amounts.Sum() : null;
    }
}
