using CommunityToolkit.Mvvm.ComponentModel;

namespace CedolinoChiaro.App.Services;

public sealed class PresentationPreferences(IPreferences preferences) : ObservableObject
{
    private const string EasyModeKey = "presentation.easy";
    private bool easyMode = preferences.Get(EasyModeKey, false);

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
