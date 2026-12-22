namespace CedolinoChiaro.Core;

public static class PayrollScenarios
{
    public static decimal Overtime(decimal annualGross, decimal monthlyHours, decimal hourlyRate, decimal premium) =>
        annualGross + monthlyHours * hourlyRate * (1m + premium / 100m) * 12m;

    public static decimal Raise(decimal annualGross, decimal monthlyIncrease, int payments) =>
        annualGross + monthlyIncrease * payments;

    public static decimal PartTime(decimal annualGross, decimal percent) => annualGross * percent / 100m;
}
