using CedolinoChiaro.App.Services;
using Foundation;
using UIKit;

namespace CedolinoChiaro.App;

public sealed class PlatformReportExport : IReportExport
{
    public async Task<bool> SaveCsvAsync(string csv)
    {
        var host = Platform.GetCurrentUIViewController();
        if (host is null)
            return false;

        var folder = Directory.CreateTempSubdirectory("cedolino-export-");
        try
        {
            var path = Path.Combine(folder.FullName, "cedolino-chiaro-riepilogo.csv");
            await File.WriteAllTextAsync(path, csv, new System.Text.UTF8Encoding(true));
            using var url = NSUrl.FromFilename(path);
            using var picker = new UIDocumentPickerViewController([url], true);
            var completion = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            picker.DidPickDocumentAtUrls += (_, _) => completion.TrySetResult(true);
            picker.WasCancelled += (_, _) => completion.TrySetResult(false);
            using var dismissal = new PickerDismissal(completion);
            await host.PresentViewControllerAsync(picker, true);
            if (picker.PresentationController is { } presentation)
                presentation.Delegate = dismissal;
            return await completion.Task;
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    private sealed class PickerDismissal(TaskCompletionSource<bool> completion) : UIAdaptivePresentationControllerDelegate
    {
        public override void DidDismiss(UIPresentationController presentationController) => completion.TrySetResult(false);
    }
}
