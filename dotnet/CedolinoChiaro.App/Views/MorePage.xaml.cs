using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class MorePage : ContentPage
{
    private readonly NuviGuidance guidance;
    public MorePage(PresentationPreferences presentation, NuviGuidance guidance)
    {
        BindingContext = presentation;
        this.guidance = guidance;
        InitializeComponent();
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        ContextHelp.Show(guidance, "settings", "More", "NuviSettingsHelp");
    }

    private void OpenSimulator(object? sender, EventArgs args) => App.ShowTab("simula");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("nuvi");
}
