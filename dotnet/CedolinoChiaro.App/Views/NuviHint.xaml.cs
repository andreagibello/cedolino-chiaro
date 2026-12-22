using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App.Views;

public partial class NuviHint : ContentView
{
    private NuviGuidance? guidance;
    private string? topic;

    public NuviHint() => InitializeComponent();

    public void Show(NuviGuidance service, string topicId, string titleKey, string textKey)
    {
        guidance = service;
        topic = topicId;
        HintTitle.SetDynamicResource(Label.TextProperty, "Text" + titleKey);
        HintText.SetDynamicResource(Label.TextProperty, "Text" + textKey);
        IsVisible = !service.HasSeen(topicId);
    }

    private void OnDismiss(object? sender, EventArgs args)
    {
        if (topic is not null)
            guidance?.MarkSeen(topic);
        IsVisible = false;
    }
}
