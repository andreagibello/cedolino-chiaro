using CedolinoChiaro.App.Services;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace CedolinoChiaro.App;

public sealed class PlatformReportExport : IReportExport
{
    public async Task<bool> SaveCsvAsync(string csv)
    {
        if (Microsoft.Maui.Controls.Application.Current?.Windows.FirstOrDefault()?.Handler?.PlatformView
            is not Microsoft.UI.Xaml.Window window)
            return false;

        var picker = new FileSavePicker { SuggestedFileName = "cedolino-chiaro-riepilogo" };
        picker.FileTypeChoices.Add("CSV", [".csv"]);
        InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(window));
        var file = await picker.PickSaveFileAsync();
        if (file is null)
            return false;

        await using var target = await file.OpenStreamForWriteAsync();
        target.SetLength(0);
        await using var writer = new StreamWriter(target, new System.Text.UTF8Encoding(true));
        await writer.WriteAsync(csv);
        return true;
    }
}
