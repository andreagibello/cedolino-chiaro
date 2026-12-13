namespace CedolinoChiaro.App.Views;

public partial class HomePage : ContentPage
{
    public HomePage() => InitializeComponent();

    private async void OpenDocuments(object? sender, EventArgs args) => await Shell.Current.GoToAsync("//documenti");
    private async void OpenSimulator(object? sender, EventArgs args) => await Shell.Current.GoToAsync("//simula");
    private async void OpenGuide(object? sender, EventArgs args) => await Shell.Current.GoToAsync("//nuvi");
}
