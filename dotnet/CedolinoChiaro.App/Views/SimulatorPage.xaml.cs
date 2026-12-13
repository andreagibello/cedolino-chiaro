using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class SimulatorPage : ContentPage
{
    public SimulatorPage(SimulatorViewModel model)
    {
        InitializeComponent();
        BindingContext = model;
    }
}
