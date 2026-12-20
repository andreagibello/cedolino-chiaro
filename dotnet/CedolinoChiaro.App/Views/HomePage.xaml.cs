using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class HomePage : ContentPage
{
    private readonly PresentationPreferences presentation;

    public HomePage(PresentationPreferences presentation)
    {
        this.presentation = presentation;
        InitializeComponent();
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        Today.Text = DateTime.Today.ToString("D", presentation.SelectedLanguage.DateCulture);
    }

    private void OpenMore(object? sender, EventArgs args) => App.ShowTab("altro");
    private void OpenDocuments(object? sender, EventArgs args) => App.ShowTab("documenti");
    private void OpenSimulator(object? sender, EventArgs args) => App.ShowTab("simula");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("nuvi");
}
