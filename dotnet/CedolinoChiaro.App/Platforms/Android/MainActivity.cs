using Android.App;
using Android.Content.PM;

namespace CedolinoChiaro.App;

[Activity(Theme = "@style/Maui.MainTheme", MainLauncher = true, LaunchMode = LaunchMode.SingleTop,
    ConfigurationChanges = ConfigChanges.ScreenSize | ConfigChanges.Orientation | ConfigChanges.UiMode |
        ConfigChanges.ScreenLayout | ConfigChanges.SmallestScreenSize | ConfigChanges.Density)]
public sealed class MainActivity : MauiAppCompatActivity
{
    private const int CreateCsvRequestCode = 701;
    private TaskCompletionSource<Android.Net.Uri?>? pendingCsv;

    protected override void OnCreate(Android.OS.Bundle? savedInstanceState)
    {
        base.OnCreate(savedInstanceState);
        Window?.AddFlags(Android.Views.WindowManagerFlags.Secure);
    }

    public async Task<bool> SaveCsvAsync(string csv)
    {
        if (pendingCsv is not null)
            return false;

        pendingCsv = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            using var intent = new Android.Content.Intent(Android.Content.Intent.ActionCreateDocument);
            intent.AddCategory(Android.Content.Intent.CategoryOpenable);
            intent.SetType("text/csv");
            intent.PutExtra(Android.Content.Intent.ExtraTitle, "cedolino-chiaro-riepilogo.csv");
            StartActivityForResult(intent, CreateCsvRequestCode);
            using var uri = await pendingCsv.Task;
            if (uri is null)
                return false;

            await using var target = ContentResolver?.OpenOutputStream(uri, "wt")
                ?? throw new IOException("Output stream unavailable.");
            await using var writer = new StreamWriter(target, new System.Text.UTF8Encoding(true));
            await writer.WriteAsync(csv);
            return true;
        }
        finally
        {
            pendingCsv = null;
        }
    }

    protected override void OnActivityResult(int requestCode, Result resultCode, Android.Content.Intent? data)
    {
        base.OnActivityResult(requestCode, resultCode, data);
        if (requestCode == CreateCsvRequestCode)
            pendingCsv?.TrySetResult(resultCode == Result.Ok ? data?.Data : null);
    }

    protected override void OnDestroy()
    {
        pendingCsv?.TrySetCanceled();
        base.OnDestroy();
    }
}
