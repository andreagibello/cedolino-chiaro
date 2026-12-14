using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class HomePage : ContentPage
{
    public HomePage(PresentationPreferences presentation)
    {
        BindingContext = presentation;
        InitializeComponent();
    }

    private void OpenDocuments(object? sender, EventArgs args) => App.ShowTab("documenti");
    private void OpenSimulator(object? sender, EventArgs args) => App.ShowTab("simula");
    private void OpenGuide(object? sender, EventArgs args) => App.ShowTab("nuvi");
}
