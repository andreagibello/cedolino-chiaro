using Android.Hardware.Biometrics;
using Android.OS;
using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App;

public sealed class PlatformDeviceUnlock : IDeviceUnlock
{
    public async Task<bool> ConfirmAsync()
    {
        var activity = Platform.CurrentActivity;
        if (!OperatingSystem.IsAndroidVersionAtLeast(30))
            return activity is MainActivity main && await main.ConfirmDeviceCredentialAsync();
        if (activity?.MainExecutor is not { } executor)
            return false;

        using var signal = new CancellationSignal();
        using var callback = new UnlockCallback();
        using var builder = new BiometricPrompt.Builder(activity);
        using var prompt = builder.SetTitle("Apri l’archivio Cedolino Chiaro")
            .SetAllowedAuthenticators((int)(BiometricManagerAuthenticators.BiometricStrong |
                BiometricManagerAuthenticators.DeviceCredential))
            .Build();
        prompt.Authenticate(signal, executor, callback);
        return await callback.Completion.Task;
    }

    private sealed class UnlockCallback : BiometricPrompt.AuthenticationCallback
    {
        public TaskCompletionSource<bool> Completion { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public override void OnAuthenticationSucceeded(BiometricPrompt.AuthenticationResult? result) =>
            Completion.TrySetResult(true);

        public override void OnAuthenticationError(BiometricErrorCode errorCode, Java.Lang.ICharSequence? errString) =>
            Completion.TrySetResult(false);
    }
}
