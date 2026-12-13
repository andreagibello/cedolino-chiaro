using CedolinoChiaro.App.Services;
using LocalAuthentication;

namespace CedolinoChiaro.App;

public sealed class PlatformDeviceUnlock : IDeviceUnlock
{
    public async Task<bool> ConfirmAsync()
    {
        using var context = new LAContext();
        const LAPolicy policy = LAPolicy.DeviceOwnerAuthentication;
        if (!context.CanEvaluatePolicy(policy, out _))
            return false;

        var result = await context.EvaluatePolicyAsync(policy, "Apri l’archivio Cedolino Chiaro");
        return result.Item1;
    }
}
