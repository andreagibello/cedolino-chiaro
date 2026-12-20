using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class MorePage : ContentPage
{
    public MorePage(PresentationPreferences presentation)
    {
        BindingContext = presentation;
        InitializeComponent();
    }

    private async void OpenSimulator(object? sender, EventArgs args) => await Shell.Current.GoToAsync("simula");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("nuvi");
}
