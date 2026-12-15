using CedolinoChiaro.Application;
using CommunityToolkit.Mvvm.ComponentModel;

namespace CedolinoChiaro.App.Services;

public sealed class PresentationPreferences(IPreferences preferences) : ObservableObject
{
    private const string EasyModeKey = "presentation.easy";
    private const string InterfaceLanguageKey = "presentation.language";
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

    public bool ShowAdvancedTools => !EasyMode;
    public double BodyFontSize => EasyMode ? 20 : 16;
    public double SectionFontSize => EasyMode ? 25 : 22;
}
