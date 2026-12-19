using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class InterfaceTextTests
{
    [Theory]
    [InlineData("ReportOmitted", 17)]
    [InlineData("PreviousYearUnavailable", 2025)]
    public void ReportMessagesRetainTheirValuesInEveryLanguage(string key, int value)
    {
        foreach (var language in InterfaceText.Languages)
        {
            var message = string.Format(System.Globalization.CultureInfo.InvariantCulture,
                InterfaceText.Get(language, key), value);
            Assert.Contains(value.ToString(System.Globalization.CultureInfo.InvariantCulture), message);
        }
    }

    [Fact]
    public void EveryLanguageHasTheNavigationAndPhotoRecoveryInstructions()
    {
        Assert.Equal(10, InterfaceText.Languages.Count);
        foreach (var language in InterfaceText.Languages)
        {
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "Documents")));
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "RetryPhoto")));
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "GuideIntro")));
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "VoiceUnavailable")));
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "InvalidEstimateInput")));
        }

        Assert.True(InterfaceText.FindLanguage("ar").IsRightToLeft);
        Assert.False(InterfaceText.FindLanguage("en").IsRightToLeft);
        Assert.Equal("it", InterfaceText.FindLanguage("unknown").Code);
    }
}
