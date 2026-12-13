using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App;

public sealed class AndroidReportExport : IReportExport
{
    public Task<bool> SaveCsvAsync(string csv) =>
        Platform.CurrentActivity is MainActivity activity ? activity.SaveCsvAsync(csv) : Task.FromResult(false);
}
