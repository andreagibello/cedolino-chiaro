using CedolinoChiaro.App.Services;
using Windows.Security.Credentials.UI;
using WinRT.Interop;

namespace CedolinoChiaro.App;

public sealed class PlatformDeviceUnlock : IDeviceUnlock
{
    public async Task<bool> ConfirmAsync()
    {
        if (Microsoft.Maui.Controls.Application.Current?.Windows.FirstOrDefault()?.Handler?.PlatformView
            is not Microsoft.UI.Xaml.Window window ||
            await UserConsentVerifier.CheckAvailabilityAsync() != UserConsentVerifierAvailability.Available)
            return false;

        var result = await UserConsentVerifierInterop.RequestVerificationForWindowAsync(
            WindowNative.GetWindowHandle(window), "Apri l’archivio Cedolino Chiaro");
        return result == UserConsentVerificationResult.Verified;
    }
}
