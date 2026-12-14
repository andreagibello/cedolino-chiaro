using Android.App;
using Android.Content.PM;

namespace CedolinoChiaro.App;

[Activity(Theme = "@style/Maui.MainTheme", MainLauncher = true, LaunchMode = LaunchMode.SingleTop,
    ConfigurationChanges = ConfigChanges.ScreenSize | ConfigChanges.Orientation | ConfigChanges.UiMode |
        ConfigChanges.ScreenLayout | ConfigChanges.SmallestScreenSize | ConfigChanges.Density)]
public sealed class MainActivity : MauiAppCompatActivity
{
    private const int CreateDocumentRequestCode = 701;
    private const int ConfirmCredentialRequestCode = 702;
    private TaskCompletionSource<Android.Net.Uri?>? pendingDocument;
    private TaskCompletionSource<bool>? pendingCredential;

    protected override void OnCreate(Android.OS.Bundle? savedInstanceState)
    {
        base.OnCreate(savedInstanceState);
        Window?.AddFlags(Android.Views.WindowManagerFlags.Secure);
    }

    public async Task<bool> SaveDocumentAsync(string fileName, string contentType, byte[] contents)
    {
        if (pendingDocument is not null)
            return false;

        pendingDocument = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            using var intent = new Android.Content.Intent(Android.Content.Intent.ActionCreateDocument);
            intent.AddCategory(Android.Content.Intent.CategoryOpenable);
            intent.SetType(contentType);
            intent.PutExtra(Android.Content.Intent.ExtraTitle, fileName);
            StartActivityForResult(intent, CreateDocumentRequestCode);
            using var uri = await pendingDocument.Task;
            if (uri is null)
                return false;

            await using var target = ContentResolver?.OpenOutputStream(uri, "wt")
                ?? throw new IOException("Output stream unavailable.");
            await target.WriteAsync(contents);
            return true;
        }
        finally
        {
            pendingDocument = null;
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
        if (requestCode == CreateDocumentRequestCode)
            pendingDocument?.TrySetResult(resultCode == Result.Ok ? data?.Data : null);
        else if (requestCode == ConfirmCredentialRequestCode)
            pendingCredential?.TrySetResult(resultCode == Result.Ok);
    }

    protected override void OnDestroy()
    {
        pendingDocument?.TrySetCanceled();
        pendingCredential?.TrySetResult(false);
        base.OnDestroy();
    }
}
