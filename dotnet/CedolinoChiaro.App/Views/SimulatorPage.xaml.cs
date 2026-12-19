using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class SimulatorPage : ContentPage
{
    private readonly SimulatorViewModel model;

    public SimulatorPage(SimulatorViewModel model)
    {
        InitializeComponent();
        this.model = model;
        BindingContext = model;
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        model.RefreshLanguage();
    }
}
