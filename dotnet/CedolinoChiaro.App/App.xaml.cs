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
        Routing.RegisterRoute("nuvi", typeof(GuidePage));
        Routing.RegisterRoute("strumenti", typeof(ToolboxPage));
        UserAppTheme = presentation.Theme;
        ApplyTypeScale();
        ApplyLanguage();
        presentation.PropertyChanged += (_, change) =>
        {
            if (change.PropertyName is nameof(PresentationPreferences.EasyMode) or nameof(PresentationPreferences.LargeText))
                ApplyTypeScale();
            if (change.PropertyName == nameof(PresentationPreferences.Theme))
                UserAppTheme = presentation.Theme;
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
        AddTab<HomePage>(tabs, "TextStart", "oggi");
        AddTab<DocumentsPage>(tabs, "TextDocuments", "documenti");
        AddTab<SimulatorPage>(tabs, "TextSimulationTab", "simula");
        AddTab<MorePage>(tabs, "TextMore", "altro");
        var shell = new Shell { FlyoutBehavior = FlyoutBehavior.Disabled };
        ApplyFlowDirection(shell);
        Shell.SetTabBarIsVisible(shell, false);
        shell.SetAppThemeColor(Shell.BackgroundColorProperty, (Color)Resources["CanvasLight"], (Color)Resources["CanvasDark"]);
        shell.SetAppThemeColor(Shell.ForegroundColorProperty, (Color)Resources["AccentLight"], (Color)Resources["AccentDark"]);
        shell.SetAppThemeColor(Shell.TitleColorProperty, (Color)Resources["InkLight"], (Color)Resources["InkDark"]);
        shell.Items.Add(tabs);
        return new Window(shell);
    }

    internal static void ShowTab(string route)
    {
        if (Shell.Current?.CurrentItem is { } tabBar &&
            tabBar.Items.FirstOrDefault(tab => tab.Items.Any(page => page.Route == route)) is { } target)
            tabBar.CurrentItem = target;
    }

    private void AddTab<TPage>(TabBar tabs, string titleResource, string route) where TPage : ContentPage
    {
        var content = new ShellContent
        {
            Route = route,
            ContentTemplate = new DataTemplate(() => services.GetRequiredService<TPage>())
        };
        if (Resources.ContainsKey(titleResource))
            content.SetDynamicResource(BaseShellItem.TitleProperty, titleResource);
        else
            content.Title = titleResource;

        tabs.Items.Add(content);
    }
}
