using CedolinoChiaro.App.Services;
using Microsoft.Extensions.Logging;

namespace CedolinoChiaro.App.Views;

public partial class GuidePage : ContentPage
{
    private readonly ILogger<GuidePage> logger;
    private readonly PresentationPreferences presentation;
    private CancellationTokenSource? speech;

    public GuidePage(ILogger<GuidePage> logger, PresentationPreferences presentation)
    {
        InitializeComponent();
        this.logger = logger;
        this.presentation = presentation;
    }

    private async void OpenDocuments(object? sender, EventArgs args)
    {
        await Shell.Current.GoToAsync("..");
        App.ShowTab("documenti");
    }

    private async void ReadIntro(object? sender, EventArgs args)
    {
        if (speech is not null)
        {
            speech.Cancel();
            return;
        }

        using var session = new CancellationTokenSource();
        speech = session;
        var language = presentation.SelectedLanguage.Code;
        var introduction = presentation.Translate("GuideIntro");
        try
        {
            var error = await UserOperation.RunAsync(logger, "guide_read", async () =>
            {
                var locales = await TextToSpeech.Default.GetLocalesAsync();
                session.Token.ThrowIfCancellationRequested();
                var matching = locales.Where(locale =>
                    string.Equals(locale.Language.Split('-', '_')[0], language, StringComparison.OrdinalIgnoreCase));
                var voice = language == "zh"
                    ? matching.FirstOrDefault(locale => string.Equals(locale.Country, "CN", StringComparison.OrdinalIgnoreCase))
                    : matching.FirstOrDefault();
                voice ??= matching.FirstOrDefault();
                if (voice is null)
                {
                    await DisplayAlertAsync("Nuvi", presentation.Translate("VoiceUnavailable"), "OK");
                    return;
                }

                await TextToSpeech.Default.SpeakAsync(introduction, new SpeechOptions { Locale = voice }, session.Token);
            });
            if (error is not null && !session.IsCancellationRequested)
                await DisplayAlertAsync("Nuvi", presentation.Translate("GuideActionFailed"), "OK");
        }
        finally
        {
            speech = null;
        }
    }

    protected override void OnDisappearing()
    {
        speech?.Cancel();
        base.OnDisappearing();
    }

    private async void OpenInps(object? sender, EventArgs args) => await OpenPortalAsync("https://www.inps.it/");
    private async void OpenTax(object? sender, EventArgs args) =>
        await OpenPortalAsync("https://infoprecompilata.agenziaentrate.gov.it/portale/accedere-alla-dichiarazione");

    private async Task OpenPortalAsync(string url)
    {
        var error = await UserOperation.RunAsync(logger, "guide_portal",
            () => Browser.Default.OpenAsync(new Uri(url), BrowserLaunchMode.External));
        if (error is not null)
            await DisplayAlertAsync("Nuvi", presentation.Translate("GuideActionFailed"), "OK");
    }
}
