using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class HomePage : ContentPage
{
    private readonly NuviGuidance guidance;
    private readonly PresentationPreferences presentation;

    public HomePage(PresentationPreferences presentation, NuviGuidance guidance)
    {
        this.presentation = presentation;
        this.guidance = guidance;
        InitializeComponent();
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        ContextHelp.Show(guidance, "welcome", "NuviWelcomeTitle", "NuviWelcomeHelp");
        Today.Text = DateTime.Today.ToString("D", presentation.SelectedLanguage.DateCulture);
    }

    private void OpenMore(object? sender, EventArgs args) => App.ShowTab("altro");
    private void OpenDocuments(object? sender, EventArgs args) => App.ShowTab("documenti");
    private void OpenSimulator(object? sender, EventArgs args) => App.ShowTab("simula");
    private async void OpenExample(object? sender, EventArgs args) => await Shell.Current.GoToAsync("strumenti?tool=example");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("nuvi");
}
