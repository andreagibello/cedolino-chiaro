using CedolinoChiaro.Core;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using System.Globalization;

namespace CedolinoChiaro.App.ViewModels;

public sealed partial class SimulatorViewModel : ObservableObject
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");

    public IReadOnlyList<int> PaymentOptions { get; } = [12, 13, 14];

    [ObservableProperty] private string currentGross = "";
    [ObservableProperty] private string offerGross = "";
    [ObservableProperty] private int currentPayments = 13;
    [ObservableProperty] private int offerPayments = 13;
    [ObservableProperty] private string contributionRate = "9,19";
    [ObservableProperty] private string localRate = "2";
    [ObservableProperty] private bool advanced;
    [ObservableProperty] private string result = "";
    [ObservableProperty] private string details = "";

    [RelayCommand]
    private void Calculate()
    {
        Details = "";
        if (!TryAmount(CurrentGross, 10_000_000m, out var current) ||
            !TryAmount(ContributionRate, 100m, out var contributions) ||
            !TryAmount(LocalRate, 100m, out var local) ||
            (!string.IsNullOrWhiteSpace(OfferGross) && !TryAmount(OfferGross, 10_000_000m, out _)))
        {
            Result = "Controlla RAL e percentuali. Usa la virgola per i decimali.";
            return;
        }

        var estimate = PayrollEstimate2026.Calculate(current, CurrentPayments, contributions, local);
        Result = $"Netto annuo stimato {Money(estimate.NetAnnual)}\nMedia per mensilità {Money(estimate.AveragePayment)}";
        if (!string.IsNullOrWhiteSpace(OfferGross) && TryAmount(OfferGross, 10_000_000m, out var offer))
        {
            var comparison = PayrollEstimate2026.Calculate(offer, OfferPayments, contributions, local);
            Result += $"\n\nOfferta {Money(comparison.NetAnnual)} netti annui · {Money(comparison.AveragePayment)} in media\n" +
                $"Differenza annua {Money(comparison.NetAnnual - estimate.NetAnnual)}";
        }

        Details = $"Contributi {Money(estimate.Contributions)}\nImponibile {Money(estimate.TaxableIncome)}\n" +
            $"IRPEF lorda {Money(estimate.GrossIrpef)} · IRPEF netta {Money(estimate.NetIrpef)}\n" +
            $"Addizionali stimate {Money(estimate.LocalTaxes)}";
    }

    private static bool TryAmount(string text, decimal max, out decimal amount) =>
        decimal.TryParse(text?.Trim(), NumberStyles.AllowDecimalPoint, Italian, out amount) && amount >= 0m && amount <= max;

    private static string Money(decimal amount) => amount.ToString("C", Italian);
}
