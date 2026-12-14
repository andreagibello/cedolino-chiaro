using CedolinoChiaro.App.Services;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace CedolinoChiaro.App;

public sealed class PlatformDocumentExport : IDocumentExport
{
    public async Task<bool> SaveAsync(string fileName, string contentType, byte[] contents)
    {
        if (Microsoft.Maui.Controls.Application.Current?.Windows.FirstOrDefault()?.Handler?.PlatformView
            is not Microsoft.UI.Xaml.Window window)
            return false;

        var picker = new FileSavePicker { SuggestedFileName = Path.GetFileNameWithoutExtension(fileName) };
        var label = contentType switch
        {
            "text/csv" => "CSV",
            "text/calendar" => "Calendario iCalendar",
            _ => "Backup cifrato"
        };
        picker.FileTypeChoices.Add(label, [Path.GetExtension(fileName)]);
        InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(window));
        var file = await picker.PickSaveFileAsync();
        if (file is null)
            return false;

        await using var target = await file.OpenStreamForWriteAsync();
        target.SetLength(0);
        await target.WriteAsync(contents);
        return true;
    }
}
