using CedolinoChiaro.App.Services;
using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using System.Globalization;

namespace CedolinoChiaro.App.ViewModels;

public sealed partial class SimulatorViewModel(PresentationPreferences presentation) : ObservableObject
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");
    private const string DefaultContributionRate = "9,19";
    private const string DefaultLocalRate = "2";

    public PresentationPreferences Presentation { get; } = presentation;
    public IReadOnlyList<int> PaymentOptions { get; } = [12, 13, 14];

    [ObservableProperty] private string currentGross = "";
    [ObservableProperty] private string offerGross = "";
    [ObservableProperty] private int currentPayments = 13;
    [ObservableProperty] private int offerPayments = 13;
    [ObservableProperty] private string contributionRate = DefaultContributionRate;
    [ObservableProperty] private string localRate = DefaultLocalRate;
    [ObservableProperty] private bool advanced;
    [ObservableProperty] private string result = "";
    [ObservableProperty] private string details = "";
    private InterfaceLanguage? calculatedLanguage;
    [ObservableProperty] private int scenarioIndex = -1;
    [ObservableProperty] private string scenarioValue = "";
    [ObservableProperty] private string hourlyRate = "";
    [ObservableProperty] private string premium = "";
    [ObservableProperty] private string scenarioResult = "";
    public bool IsOvertime => ScenarioIndex == 0;
    public bool IsRaise => ScenarioIndex == 1;
    public bool IsPartTime => ScenarioIndex == 2;
    public bool HasScenario => ScenarioIndex is >= 0 and <= 2;

    public IReadOnlyList<string> Scenarios => new[] { "DetailOvertime", "RaiseScenario", "PartTimeScenario" }
        .Select(Presentation.Translate).ToArray();

    partial void OnScenarioIndexChanged(int value)
    {
        ScenarioValue = "";
        ScenarioResult = "";
        OnPropertyChanged(nameof(IsOvertime));
        OnPropertyChanged(nameof(IsRaise));
        OnPropertyChanged(nameof(IsPartTime));
        OnPropertyChanged(nameof(HasScenario));
    }

    [RelayCommand]
    private void CalculateScenario()
    {
        if (!TryTaxInputs(out var current, out var contributions, out var local) ||
            !EstimateInput.TryAmount(ScenarioValue, IsPartTime ? 100m : IsOvertime ? 300m : 10_000_000m, out var value))
        {
            ScenarioResult = Presentation.Translate("InvalidEstimateInput");
            return;
        }

        decimal? adjusted = ScenarioIndex switch
        {
            0 when EstimateInput.TryAmount(HourlyRate, 1000m, out var rate) &&
                   EstimateInput.TryAmount(Premium, 1000m, out var markup) =>
                PayrollScenarios.Overtime(current, value, rate, markup),
            1 => PayrollScenarios.Raise(current, value, CurrentPayments),
            2 when value > 0m => PayrollScenarios.PartTime(current, value),
            _ => null
        };
        if (adjusted is not { } gross || gross > 10_000_000m)
        {
            ScenarioResult = Presentation.Translate("InvalidEstimateInput");
            return;
        }

        var baseline = PayrollEstimate2026.Calculate(current, CurrentPayments, contributions, local);
        var estimate = PayrollEstimate2026.Calculate(gross, CurrentPayments, contributions, local);
        ScenarioResult = $"{AmountLine("AnnualNet", estimate.NetAnnual)}\n" +
            $"{AmountLine("AveragePayment", estimate.AveragePayment)}\n" +
            AmountLine("AnnualDifference", estimate.NetAnnual - baseline.NetAnnual);
    }

    public void RefreshLanguage()
    {
        OnPropertyChanged(nameof(Scenarios));
        if (calculatedLanguage is not null && calculatedLanguage != Presentation.SelectedLanguage)
            Calculate();
    }

    [RelayCommand]
    private void Calculate()
    {
        calculatedLanguage = Presentation.SelectedLanguage;
        Details = "";
        var hasOffer = !string.IsNullOrWhiteSpace(OfferGross);
        var offer = 0m;
        if (!TryTaxInputs(out var current, out var contributions, out var local) ||
            (hasOffer && !EstimateInput.TryAmount(OfferGross, 10_000_000m, out offer)))
        {
            Result = Presentation.Translate("InvalidEstimateInput");
            return;
        }

        var estimate = PayrollEstimate2026.Calculate(current, CurrentPayments, contributions, local);
        Result = $"{AmountLine("AnnualNet", estimate.NetAnnual)}\n{AmountLine("AveragePayment", estimate.AveragePayment)}";
        if (hasOffer)
        {
            var comparison = PayrollEstimate2026.Calculate(offer, OfferPayments, contributions, local);
            Result += $"\n\n{AmountLine("OfferAnnualNet", comparison.NetAnnual)}\n" +
                $"{AmountLine("AveragePayment", comparison.AveragePayment)}\n" +
                AmountLine("AnnualDifference", comparison.NetAnnual - estimate.NetAnnual);
        }

        Details = $"{AmountLine("Contributions", estimate.Contributions)}\n{AmountLine("TaxableIncome", estimate.TaxableIncome)}\n" +
            $"{AmountLine("GrossIrpef", estimate.GrossIrpef)} · {AmountLine("NetIrpef", estimate.NetIrpef)}\n" +
            AmountLine("EstimatedLocalTaxes", estimate.LocalTaxes);
    }

    private bool TryTaxInputs(out decimal current, out decimal contributions, out decimal local)
    {
        current = contributions = local = 0m;
        return EstimateInput.TryAmount(CurrentGross, 10_000_000m, out current) &&
            EstimateInput.TryAmount(Presentation.EasyMode ? DefaultContributionRate : ContributionRate, 100m, out contributions) &&
            EstimateInput.TryAmount(Presentation.EasyMode ? DefaultLocalRate : LocalRate, 100m, out local);
    }

    private string AmountLine(string key, decimal amount) =>
        $"{Presentation.Translate(key)} {amount.ToString("C", Italian)}";
}
