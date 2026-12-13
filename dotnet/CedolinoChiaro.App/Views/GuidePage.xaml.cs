using CedolinoChiaro.App.Services;
using Microsoft.Extensions.Logging;

namespace CedolinoChiaro.App.Views;

public partial class GuidePage : ContentPage
{
    private readonly ILogger<GuidePage> logger;
    private CancellationTokenSource? speech;

    public GuidePage(ILogger<GuidePage> logger)
    {
        InitializeComponent();
        this.logger = logger;
    }

    private async void OpenDocuments(object? sender, EventArgs args) => await Shell.Current.GoToAsync("//documenti");

    private async void ReadIntro(object? sender, EventArgs args)
    {
        if (speech is not null)
        {
            speech.Cancel();
            return;
        }

        using var session = new CancellationTokenSource();
        speech = session;
        try
        {
            var error = await UserOperation.RunAsync(logger, "guide_read", async () =>
            {
                var locales = await TextToSpeech.Default.GetLocalesAsync();
                var italian = locales.FirstOrDefault(locale => locale.Language.StartsWith("it", StringComparison.OrdinalIgnoreCase));
                await TextToSpeech.Default.SpeakAsync(Intro.Text, new SpeechOptions { Locale = italian }, session.Token);
            });
            if (error is not null && !session.IsCancellationRequested)
                await DisplayAlertAsync("Nuvi", error, "OK");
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
            await DisplayAlertAsync("Nuvi", error, "OK");
    }
}
