using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.Views;
using CedolinoChiaro.Application;

namespace CedolinoChiaro.App;

public partial class App : Microsoft.Maui.Controls.Application
{
    private readonly IServiceProvider services;
    private readonly PresentationPreferences presentation;

    public App(IServiceProvider services, PresentationPreferences presentation)
    {
        InitializeComponent();
        this.services = services;
        this.presentation = presentation;
        Routing.RegisterRoute("simula", typeof(SimulatorPage));
        Routing.RegisterRoute("nuvi", typeof(GuidePage));
        ApplyTypeScale();
        ApplyLanguage();
        presentation.PropertyChanged += (_, change) =>
        {
            if (change.PropertyName == nameof(PresentationPreferences.EasyMode))
                ApplyTypeScale();
            if (change.PropertyName == nameof(PresentationPreferences.SelectedLanguage))
                ApplyLanguage();
        };

        void ApplyTypeScale()
        {
            Resources["BodyFontSize"] = presentation.BodyFontSize;
            Resources["SectionFontSize"] = presentation.SectionFontSize;
        }
    }

    private void ApplyLanguage()
    {
        foreach (var key in InterfaceText.Keys)
            Resources["Text" + key] = presentation.Translate(key);

        foreach (var window in Windows)
            if (window.Page is Shell shell)
                ApplyFlowDirection(shell);
    }

    private void ApplyFlowDirection(Shell shell) => shell.FlowDirection = presentation.SelectedLanguage.IsRightToLeft
        ? FlowDirection.RightToLeft : FlowDirection.LeftToRight;

    protected override Window CreateWindow(IActivationState? activationState)
    {
        var tabs = new TabBar();
        AddTab<HomePage>(tabs, "TextStart", "oggi", "tab_start.png");
        AddTab<DocumentsPage>(tabs, "TextDocuments", "documenti", "tab_documents.png");
        AddTab<MorePage>(tabs, "TextMore", "altro", "tab_more.png");
        var shell = new Shell { FlyoutBehavior = FlyoutBehavior.Disabled };
        ApplyFlowDirection(shell);
        shell.SetAppThemeColor(Shell.TabBarBackgroundColorProperty, (Color)Resources["CardLight"], (Color)Resources["CardDark"]);
        shell.SetAppThemeColor(Shell.TabBarForegroundColorProperty, (Color)Resources["AccentLight"], (Color)Resources["AccentDark"]);
        shell.SetAppThemeColor(Shell.TabBarTitleColorProperty, (Color)Resources["AccentLight"], (Color)Resources["AccentDark"]);
        shell.SetAppThemeColor(Shell.TabBarUnselectedColorProperty, (Color)Resources["MutedLight"], (Color)Resources["MutedDark"]);
        shell.Items.Add(tabs);
        return new Window(shell);
    }

    internal static void ShowTab(string route)
    {
        if (Shell.Current?.CurrentItem is { } tabBar &&
            tabBar.Items.FirstOrDefault(tab => tab.Items.Any(page => page.Route == route)) is { } target)
            tabBar.CurrentItem = target;
    }

    private void AddTab<TPage>(TabBar tabs, string titleResource, string route, string icon) where TPage : ContentPage
    {
        var content = new ShellContent
        {
            Route = route,
            Icon = icon,
            ContentTemplate = new DataTemplate(() => services.GetRequiredService<TPage>())
        };
        if (Resources.ContainsKey(titleResource))
            content.SetDynamicResource(BaseShellItem.TitleProperty, titleResource);
        else
            content.Title = titleResource;

        tabs.Items.Add(content);
    }
}
