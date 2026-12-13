using Android.App;
using Android.Content.PM;

namespace CedolinoChiaro.App;

[Activity(Theme = "@style/Maui.MainTheme", MainLauncher = true, LaunchMode = LaunchMode.SingleTop,
    ConfigurationChanges = ConfigChanges.ScreenSize | ConfigChanges.Orientation | ConfigChanges.UiMode |
        ConfigChanges.ScreenLayout | ConfigChanges.SmallestScreenSize | ConfigChanges.Density)]
public sealed class MainActivity : MauiAppCompatActivity
{
    private const int CreateCsvRequestCode = 701;
    private const int ConfirmCredentialRequestCode = 702;
    private TaskCompletionSource<Android.Net.Uri?>? pendingCsv;
    private TaskCompletionSource<bool>? pendingCredential;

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

    [System.Runtime.Versioning.UnsupportedOSPlatform("android30.0")]
    public async Task<bool> ConfirmDeviceCredentialAsync()
    {
        if (pendingCredential is not null ||
            GetSystemService(KeyguardService) is not KeyguardManager { IsDeviceSecure: true } keyguard)
            return false;

#pragma warning disable CA1422 // Device credential fallback on Android 10; the unified prompt requires API 30.
        using var intent = keyguard.CreateConfirmDeviceCredentialIntent("Cedolino Chiaro", "Apri l’archivio");
#pragma warning restore CA1422
        if (intent is null)
            return false;
        pendingCredential = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            StartActivityForResult(intent, ConfirmCredentialRequestCode);
            return await pendingCredential.Task;
        }
        finally
        {
            pendingCredential = null;
        }
    }

    protected override void OnActivityResult(int requestCode, Result resultCode, Android.Content.Intent? data)
    {
        base.OnActivityResult(requestCode, resultCode, data);
        if (requestCode == CreateCsvRequestCode)
            pendingCsv?.TrySetResult(resultCode == Result.Ok ? data?.Data : null);
        else if (requestCode == ConfirmCredentialRequestCode)
            pendingCredential?.TrySetResult(resultCode == Result.Ok);
    }

    protected override void OnDestroy()
    {
        pendingCsv?.TrySetCanceled();
        pendingCredential?.TrySetResult(false);
        base.OnDestroy();
    }
}
