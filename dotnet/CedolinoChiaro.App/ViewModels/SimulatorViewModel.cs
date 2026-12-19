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

    public void RefreshLanguage()
    {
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
        if (!EstimateInput.TryAmount(CurrentGross, 10_000_000m, out var current) ||
            !EstimateInput.TryAmount(Presentation.EasyMode ? DefaultContributionRate : ContributionRate, 100m, out var contributions) ||
            !EstimateInput.TryAmount(Presentation.EasyMode ? DefaultLocalRate : LocalRate, 100m, out var local) ||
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

    private string AmountLine(string key, decimal amount) =>
        $"{Presentation.Translate(key)} {amount.ToString("C", Italian)}";
}
