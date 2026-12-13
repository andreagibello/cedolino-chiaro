namespace CedolinoChiaro.Core;

public sealed record PayrollEstimate(
    decimal GrossAnnual, decimal Contributions, decimal TaxableIncome, decimal GrossIrpef,
    decimal EmploymentDeduction, decimal AdditionalDeduction, decimal NetIrpef,
    decimal LocalTaxes, decimal TaxFreeBonus, decimal SupplementalCredit, decimal NetAnnual, int Payments)
{
    public decimal AveragePayment => decimal.Round(NetAnnual / Payments, 2, MidpointRounding.AwayFromZero);
}

public static class PayrollEstimate2026
{
    public const int TaxYear = 2026;

    // Scenario per un solo reddito da lavoro dipendente e un anno intero di lavoro.
    // Le aliquote contributive e locali sono ipotesi modificabili nel simulatore.
    public static PayrollEstimate Calculate(decimal grossAnnual, int payments, decimal contributionPercent = 9.19m,
        decimal localTaxPercent = 2m)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(grossAnnual);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(grossAnnual, 10_000_000m);
        ArgumentOutOfRangeException.ThrowIfLessThan(payments, 12);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(payments, 14);
        ArgumentOutOfRangeException.ThrowIfNegative(contributionPercent);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(contributionPercent, 100m);
        ArgumentOutOfRangeException.ThrowIfNegative(localTaxPercent);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(localTaxPercent, 100m);

        var contributions = grossAnnual * contributionPercent / 100m;
        var taxable = Math.Max(0m, grossAnnual - contributions);
        var grossTax = GrossIrpef(taxable);
        var employment = taxable switch
        {
            <= 15_000m => 1_955m,
            <= 28_000m => 1_910m + 1_190m * (28_000m - taxable) / 13_000m,
            <= 50_000m => 1_910m * (50_000m - taxable) / 22_000m,
            _ => 0m
        };
        if (taxable is > 25_000m and <= 35_000m)
            employment += 65m;

        var bonus = taxable switch
        {
            <= 8_500m => taxable * .071m,
            <= 15_000m => taxable * .053m,
            <= 20_000m => taxable * .048m,
            _ => 0m
        };
        var additionalDeduction = taxable switch
        {
            > 20_000m and <= 32_000m => 1_000m,
            > 32_000m and <= 40_000m => 1_000m * (40_000m - taxable) / 8_000m,
            _ => 0m
        };
        var nationalTax = Math.Max(0m, grossTax - employment - additionalDeduction);
        var credit = taxable <= 15_000m && grossTax > employment - 75m ? 1_200m : 0m;
        var localTaxes = nationalTax > 0m ? taxable * localTaxPercent / 100m : 0m;
        var net = taxable - nationalTax - localTaxes + bonus + credit;

        return new(Round(grossAnnual), Round(contributions), Round(taxable), Round(grossTax),
            Round(employment), Round(additionalDeduction), Round(nationalTax), Round(localTaxes),
            Round(bonus), credit, Round(net), payments);
    }

    public static decimal GrossIrpef(decimal taxable)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(taxable);
        return Math.Min(taxable, 28_000m) * .23m +
            Math.Clamp(taxable - 28_000m, 0m, 22_000m) * .33m +
            Math.Max(taxable - 50_000m, 0m) * .43m;
    }

    private static decimal Round(decimal amount) => decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
}
