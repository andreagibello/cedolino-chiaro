using CedolinoChiaro.Application;
using CommunityToolkit.Mvvm.ComponentModel;

namespace CedolinoChiaro.App.Services;

public sealed class PresentationPreferences(IPreferences preferences) : ObservableObject
{
    private const string EasyModeKey = "presentation.easy";
    private const string InterfaceLanguageKey = "presentation.language";
    private const string ThemeKey = "presentation.theme";
    private const string LargeTextKey = "presentation.large-text";
    private bool largeText = preferences.Get(LargeTextKey, false);
    private AppTheme theme = Enum.TryParse<AppTheme>(preferences.Get(ThemeKey, ""), out var savedTheme) &&
        savedTheme is AppTheme.Light or AppTheme.Dark ? savedTheme : AppTheme.Unspecified;
    private bool easyMode = preferences.Get(EasyModeKey, false);
    private InterfaceLanguage selectedLanguage = InterfaceText.FindLanguage(preferences.Get(InterfaceLanguageKey, "it"));

    public IReadOnlyList<InterfaceLanguage> Languages => InterfaceText.Languages;

    public InterfaceLanguage SelectedLanguage
    {
        get => selectedLanguage;
        set
        {
            if (value is not null && SetProperty(ref selectedLanguage, value))
                preferences.Set(InterfaceLanguageKey, value.Code);
        }
    }

    public string Translate(string key) => InterfaceText.Get(SelectedLanguage, key);

    public bool EasyMode
    {
        get => easyMode;
        set
        {
            if (SetProperty(ref easyMode, value))
            {
                preferences.Set(EasyModeKey, value);
                OnPropertyChanged(nameof(ShowAdvancedTools));
                OnPropertyChanged(nameof(BodyFontSize));
                OnPropertyChanged(nameof(SectionFontSize));
            }
        }
    }

    public AppTheme Theme
    {
        get => theme;
        set
        {
            if (SetProperty(ref theme, value))
                preferences.Set(ThemeKey, value.ToString());
        }
    }

    public bool LargeText
    {
        get => largeText;
        set
        {
            if (SetProperty(ref largeText, value))
            {
                preferences.Set(LargeTextKey, value);
                OnPropertyChanged(nameof(BodyFontSize));
                OnPropertyChanged(nameof(SectionFontSize));
            }
        }
    }

    public bool ShowAdvancedTools => !EasyMode;
    public double BodyFontSize => EasyMode || LargeText ? 20 : 16;
    public double SectionFontSize => EasyMode || LargeText ? 25 : 22;
}
