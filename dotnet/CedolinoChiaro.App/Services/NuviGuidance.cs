using CommunityToolkit.Mvvm.Input;

namespace CedolinoChiaro.App.Services;

public sealed class NuviGuidance(IPreferences preferences, PresentationPreferences presentation)
{
    private bool actionPromptOpen;

    public bool HasSeen(string topic) => preferences.Get("nuvi.seen." + topic, false);

    public void MarkSeen(string topic) => preferences.Set("nuvi.seen." + topic, true);

    public async Task RunActionAsync(ContentPage page, string topic, string messageKey, IAsyncRelayCommand command)
    {
        if (actionPromptOpen || !command.CanExecute(null))
            return;

        if (!HasSeen(topic))
        {
            actionPromptOpen = true;
            try
            {
                if (!await page.DisplayAlertAsync("Nuvi", presentation.Translate(messageKey),
                        presentation.Translate("NuviContinue"), presentation.Translate("NuviCancel")))
                    return;
                MarkSeen(topic);
            }
            finally
            {
                actionPromptOpen = false;
            }
        }

        if (command.CanExecute(null))
            await command.ExecuteAsync(null);
    }
}
