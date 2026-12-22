using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class SimulatorPage : ContentPage
{
    private readonly NuviGuidance guidance;
    private readonly SimulatorViewModel model;

    public SimulatorPage(SimulatorViewModel model, NuviGuidance guidance)
    {
        this.guidance = guidance;
        InitializeComponent();
        this.model = model;
        BindingContext = model;
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        model.RefreshLanguage();
        ContextHelp.Show(guidance, "simulator", "EstimateSalary", "NuviSimulatorHelp");
    }
}
