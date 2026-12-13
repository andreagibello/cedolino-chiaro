namespace CedolinoChiaro.App.Services;

public interface IDeviceUnlock
{
    Task<bool> ConfirmAsync();
}
