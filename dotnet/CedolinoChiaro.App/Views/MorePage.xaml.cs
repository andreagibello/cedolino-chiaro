using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class MorePage : ContentPage
{
    private readonly NuviGuidance guidance;
    private readonly PresentationPreferences presentation;
    private static readonly AppTheme[] Themes = [AppTheme.Unspecified, AppTheme.Light, AppTheme.Dark];
    public MorePage(PresentationPreferences presentation, NuviGuidance guidance)
    {
        BindingContext = presentation;
        this.guidance = guidance;
        this.presentation = presentation;
        InitializeComponent();
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        RefreshThemePicker();
        ContextHelp.Show(guidance, "settings", "More", "NuviSettingsHelp");
    }

    private void RefreshThemePicker()
    {
        ThemePicker.ItemsSource = new[] { "ThemeSystem", "ThemeLight", "ThemeDark" }.Select(presentation.Translate).ToArray();
        ThemePicker.SelectedIndex = Array.IndexOf(Themes, presentation.Theme);
    }

    private void SetTheme(object? sender, EventArgs args)
    {
        var index = ThemePicker.SelectedIndex;
        if (index >= 0 && index < Themes.Length)
            presentation.Theme = Themes[index];
    }

    private async void OpenTool(object? sender, EventArgs args)
    {
        if (sender is Button { CommandParameter: string tool })
            await Shell.Current.GoToAsync("strumenti?tool=" + Uri.EscapeDataString(tool));
    }

    private void OpenSimulator(object? sender, EventArgs args) => App.ShowTab("simula");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("nuvi");
}
