using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.ViewModels;
using Microsoft.Extensions.Logging;

namespace CedolinoChiaro.App.Views;

public partial class ToolboxPage : ContentPage, IQueryAttributable
{
    private readonly ToolboxViewModel model;
    private readonly NuviGuidance guidance;
    private readonly ILogger<ToolboxPage> logger;
    private CancellationTokenSource? speech;

    public ToolboxPage(ToolboxViewModel model, NuviGuidance guidance, ILogger<ToolboxPage> logger)
    {
        this.model = model;
        this.guidance = guidance;
        this.logger = logger;
        InitializeComponent();
        BindingContext = model;
    }

    public void ApplyQueryAttributes(IDictionary<string, object> query)
    {
        var tool = query.TryGetValue("tool", out var value) ? value as string : null;
        var tools = new (string Route, View Panel, string Title, string? Hint)[]
        {
            ("glossary", GlossaryPanel, "GlossaryTool", "GlossaryHelp"),
            ("question", QuestionPanel, "AskNuvi", "AskTermHelp"),
            ("clarification", ClarificationPanel, "ClarificationTool", "ClarificationHelp"),
            ("shield", ShieldPanel, "ShieldTool", "ShieldHelp"),
            ("seniority", StepPanel, "SeniorityTool", "StepHelp"),
            ("pay", PayPanel, "PayReminderTool", "PayHelp"),
            ("sources", SourcesPanel, "OfficialSources", null),
            ("privacy", PrivacyPanel, "PrivacyTool", null),
            ("certificate", CertificatePanel, "CheckCertification", "CertificateHelp"),
            ("spreadsheet", SpreadsheetPanel, "ExportArchiveTool", "SpreadsheetHelp"),
            ("example", ExamplePanel, "TryExample", "ExampleHelp")
        };
        var selected = tools.FirstOrDefault(item => item.Route == tool);
        if (selected.Panel is null)
            selected = tools[0];

        foreach (var item in tools)
            item.Panel.IsVisible = item.Panel == selected.Panel;

        ArchivePickerPanel.IsVisible = selected.Panel == CertificatePanel || selected.Panel == SpreadsheetPanel;
        this.SetDynamicResource(TitleProperty, "Text" + selected.Title);
        if (selected.Hint is not null)
            ContextHelp.Show(guidance, "tool." + selected.Route, selected.Title, selected.Hint);
        else
            ContextHelp.IsVisible = false;
        model.Refresh();
        if (selected.Panel == ExamplePanel)
            model.ShowExample();
    }

    private async void OpenSource(object? sender, EventArgs args)
    {
        if (sender is Button { CommandParameter: string source })
            await model.OpenOfficialSourceAsync(source);
    }

    private async void PronounceTerm(object? sender, EventArgs args)
    {
        if (sender is not Button { CommandParameter: string term } || speech is not null)
            return;

        using var session = new CancellationTokenSource();
        speech = session;
        try
        {
            await UserOperation.RunAsync(logger, "glossary_pronounce", async () =>
            {
                var locales = await TextToSpeech.Default.GetLocalesAsync();
                var italian = locales.FirstOrDefault(locale => locale.Language.Split('-', '_')[0] == "it");
                if (italian is not null)
                    await TextToSpeech.Default.SpeakAsync(term, new SpeechOptions { Locale = italian }, session.Token);
            });
        }
        finally
        {
            speech = null;
        }
    }

    protected override void OnNavigatedFrom(NavigatedFromEventArgs args)
    {
        model.Clear();
        base.OnNavigatedFrom(args);
    }

    protected override void OnDisappearing()
    {
        speech?.Cancel();
        base.OnDisappearing();
    }
}
