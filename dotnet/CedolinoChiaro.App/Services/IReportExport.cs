namespace CedolinoChiaro.App.Services;

public interface IReportExport
{
    Task<bool> SaveCsvAsync(string csv);
}
