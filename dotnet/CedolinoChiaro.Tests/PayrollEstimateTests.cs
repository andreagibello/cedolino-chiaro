using CedolinoChiaro.Core;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class PayrollEstimateTests
{
    [Theory]
    [InlineData(0, 0)]
    [InlineData(28000, 6440)]
    [InlineData(28100, 6473)]
    [InlineData(50000, 13700)]
    [InlineData(50100, 13743)]
    public void GrossTaxFollowsThe2026Brackets(int taxable, int expected) =>
        Assert.Equal(expected, PayrollEstimate2026.GrossIrpef(taxable));

    [Theory]
    [InlineData(20000, 0)]
    [InlineData(20001, 1000)]
    [InlineData(32000, 1000)]
    [InlineData(36000, 500)]
    [InlineData(40000, 0)]
    public void AdditionalDeductionAtIncomeBoundaries(int taxable, int expected) =>
        Assert.Equal(expected, PayrollEstimate2026.Calculate(taxable, 13, 0, 0).AdditionalDeduction);

    [Fact]
    public void ZeroGrossHasNoNetAndNoTaxes()
    {
        var result = PayrollEstimate2026.Calculate(0, 12);
        Assert.Equal(0m, result.NetAnnual);
        Assert.Equal(0m, result.LocalTaxes);
    }

    [Fact]
    public void CompareOffersWithDifferentNumberOfPayments()
    {
        var current = PayrollEstimate2026.Calculate(30_000m, 13);
        var offer = PayrollEstimate2026.Calculate(30_000m, 14);
        Assert.Equal(current.NetAnnual, offer.NetAnnual);
        Assert.True(current.AveragePayment > offer.AveragePayment);
    }

    [Fact]
    public void CreditThresholdUsesStatutoryReductionOfDeduction()
    {
        Assert.Equal(0m, PayrollEstimate2026.Calculate(8_173.91m, 12, 0, 0).SupplementalCredit);
        Assert.Equal(1_200m, PayrollEstimate2026.Calculate(8_173.92m, 12, 0, 0).SupplementalCredit);
    }

    [Theory]
    [InlineData(-1, 13)]
    [InlineData(10000, 11)]
    [InlineData(10000, 15)]
    public void InvalidInputIsRejected(int gross, int payments) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => PayrollEstimate2026.Calculate(gross, payments));
}
