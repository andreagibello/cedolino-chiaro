using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class EstimateInputTests
{
    [Theory]
    [InlineData("9,19")]
    [InlineData("9.19")]
    [InlineData("٩٫١٩")]
    [InlineData("９.１９")]
    public void ReadsDecimalAmountsFromDifferentKeyboards(string input)
    {
        Assert.True(EstimateInput.TryAmount(input, 100m, out var value));
        Assert.Equal(9.19m, value);
    }

    [Theory]
    [InlineData("12.000")]
    [InlineData("12,000.50")]
    [InlineData("١٢٬٠٠٠")]
    [InlineData("-1")]
    [InlineData("100.01")]
    public void RejectsMixedSeparatorsGroupingAndValuesOutsideRange(string input)
    {
        Assert.False(EstimateInput.TryAmount(input, 100m, out _));
    }
}
