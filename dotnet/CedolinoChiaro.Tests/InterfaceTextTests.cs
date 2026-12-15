using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class InterfaceTextTests
{
    [Fact]
    public void EveryLanguageHasTheNavigationAndPhotoRecoveryInstructions()
    {
        Assert.Equal(10, InterfaceText.Languages.Count);
        foreach (var language in InterfaceText.Languages)
        {
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "Documents")));
            Assert.False(string.IsNullOrWhiteSpace(InterfaceText.Get(language, "RetryPhoto")));
        }

        Assert.True(InterfaceText.FindLanguage("ar").IsRightToLeft);
        Assert.False(InterfaceText.FindLanguage("en").IsRightToLeft);
        Assert.Equal("it", InterfaceText.FindLanguage("unknown").Code);
    }
}
