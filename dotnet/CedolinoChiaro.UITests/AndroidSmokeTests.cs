using System.Diagnostics;
using System.Globalization;
using System.Xml.Linq;
using Xunit;

namespace CedolinoChiaro.UITests;

public sealed class AndroidSmokeTests
{
    private const string Package = "it.cedolino.spiegato.preview";

    [Fact]
    public async Task DashboardOpensImportAndDiaryHasItsOwnPanel()
    {
        await AdbAsync("shell", "am", "force-stop", Package);
        await AdbAsync("shell", "monkey", "-p", Package, "-c", "android.intent.category.LAUNCHER", "1");
        await DismissNuviIfVisibleAsync();
        await TapAsync(await WaitForNodeAsync("HomeAddDocument", "Aggiungi un documento"));
        await WaitForNodeAsync("PickPayrollPdf", "Scegli un PDF");
        await DismissNuviIfVisibleAsync();
        await TapAsync(await WaitForNodeAsync("DocumentsDiaryTab", "Diario"));
        await WaitForTextAsync("Crea o apri un diario");
        await DismissNuviIfVisibleAsync();
        await WaitForTextAsync("Crea diario vuoto");
        Assert.Null(FindNode(await CaptureTreeAsync(), "PickPayrollPdf", "Scegli un PDF"));
        await TapAsync(await WaitForNodeAsync("DocumentsImportTab", "Aggiungi"));
        await WaitForNodeAsync("PickPayrollPdf", "Scegli un PDF");
        await TapAsync(await WaitForNodeAsync("NavigationMore"));
        await WaitForTextAsync("Modalità facile");
        await TapAsync(await WaitForNodeAsync("NavigationStart"));
        await WaitForNodeAsync("HomeAddDocument", "Aggiungi un documento");
    }

    [Fact]
    public async Task BottomNavigationOpensSimulatorAndCalculatesNetSalary()
    {
        await AdbAsync("shell", "am", "force-stop", Package);
        await AdbAsync("shell", "monkey", "-p", Package, "-c", "android.intent.category.LAUNCHER", "1");
        await WaitForNodeAsync("HomeAddDocument", "Aggiungi un documento");
        await SelectSimulatorTabAsync();
        await WaitForTextAsync("Inserisci lo stipendio lordo");
        await DismissNuviIfVisibleAsync();
        await TapAsync(await WaitForNodeAsync("CurrentGross", "32000"));
        await AdbAsync("shell", "input", "text", "32000");
        await AdbAsync("shell", "input", "keyevent", "4");

        for (var attempt = 0; attempt < 4; attempt++)
        {
            var tree = await CaptureTreeAsync();
            if (FindNode(tree, "Calcola la stima") is { } calculate)
            {
                await TapAsync(calculate);
                await WaitForTextAsync("Netto annuo stimato");
                return;
            }

            var root = tree?.Descendants("node").FirstOrDefault();
            if (root is not null)
            {
                var bounds = ParseBounds(root);
                var x = ((bounds[0] + bounds[2]) / 2).ToString(CultureInfo.InvariantCulture);
                var top = bounds[1] + (bounds[3] - bounds[1]) / 4;
                var bottom = bounds[3] - (bounds[3] - bounds[1]) / 4;
                await AdbAsync("shell", "input", "swipe", x, bottom.ToString(CultureInfo.InvariantCulture),
                    x, top.ToString(CultureInfo.InvariantCulture), "350");
            }
        }

        Assert.Fail("Calculate button is missing from the simulator.");
    }

    [Fact]
    public async Task NuviIntroducesHomeAndExplainsThePdfAction()
    {
        await AdbAsync("shell", "pm", "clear", Package);
        await AdbAsync("shell", "monkey", "-p", Package, "-c", "android.intent.category.LAUNCHER", "1");
        await WaitForTextAsync("Ciao, sono Nuvi!");
        await TapAsync(await WaitForNodeAsync("NuviDismiss"));
        await TapAsync(await WaitForNodeAsync("NavigationDocuments"));
        await WaitForTextAsync("Un PDF originale");
        await TapAsync(await WaitForNodeAsync("NuviDismiss"));
        await TapAsync(await WaitForNodeAsync("PickPayrollPdf", "Scegli un PDF"));
        await TapAsync(await WaitForNodeAsync("Annulla"));
        await WaitForNodeAsync("PickPayrollPdf", "Scegli un PDF");
        await TapAsync(await WaitForNodeAsync("NavigationStart"));
        await WaitForNodeAsync("HomeAddDocument", "Aggiungi un documento");
        Assert.Null(FindNode(await CaptureTreeAsync(), "Ciao, sono Nuvi!"));
    }

    [Fact]
    public async Task MoreOpensTheRestoredGlossary()
    {
        await AdbAsync("shell", "am", "force-stop", Package);
        await AdbAsync("shell", "monkey", "-p", Package, "-c", "android.intent.category.LAUNCHER", "1");
        await WaitForNodeAsync("HomeAddDocument");
        for (var attempt = 0; attempt < 3; attempt++)
        {
            await TapAsync(await WaitForNodeAsync("NavigationMore"));
            if (FindNode(await CaptureTreeAsync(), "Modalità facile") is not null)
                break;
        }
        await WaitForTextAsync("Modalità facile");
        await DismissNuviIfVisibleAsync();

        for (var attempt = 0; attempt < 4; attempt++)
        {
            var tree = await CaptureTreeAsync();
            if (FindNode(tree, "OpenLegacyGlossary") is { } glossary)
            {
                await TapAsync(glossary);
                await WaitForTextAsync("Cerca il termine nella tua lingua");
                await DismissNuviIfVisibleAsync();
                await WaitForNodeAsync("LegacyGlossarySearch", "Cerca una parola");
                return;
            }

            var root = tree?.Descendants("node").FirstOrDefault();
            if (root is not null)
            {
                var bounds = ParseBounds(root);
                var center = ((bounds[0] + bounds[2]) / 2).ToString(CultureInfo.InvariantCulture);
                var top = bounds[1] + (bounds[3] - bounds[1]) / 4;
                var bottom = bounds[3] - (bounds[3] - bounds[1]) / 4;
                await AdbAsync("shell", "input", "swipe", center, bottom.ToString(CultureInfo.InvariantCulture),
                    center, top.ToString(CultureInfo.InvariantCulture), "350");
            }
        }

        Assert.Fail("The restored glossary is missing from More.");
    }

    private static async Task SelectSimulatorTabAsync()
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            await TapAsync(await WaitForNodeAsync("NavigationSimulationTab"));
            if (FindNode(await CaptureTreeAsync(), "CurrentGross", "Inserisci lo stipendio lordo") is not null)
                return;
        }
    }

    private static async Task DismissNuviIfVisibleAsync()
    {
        if (FindNode(await CaptureTreeAsync(), "NuviDismiss") is { } dismiss)
            await TapAsync(dismiss);
    }

    private static Task<XElement> WaitForTextAsync(string text) => WaitForNodeAsync(text);

    private static async Task<XElement> WaitForNodeAsync(params string[] labels)
    {
        XDocument? tree = null;
        for (var attempt = 0; attempt < 12; attempt++)
        {
            tree = await CaptureTreeAsync();
            if (FindNode(tree, labels) is { } node)
                return node;
            await Task.Delay(TimeSpan.FromMilliseconds(250));
        }

        var visible = tree?.Descendants("node").SelectMany(node =>
            new[] { (string?)node.Attribute("text"), (string?)node.Attribute("content-desc"), (string?)node.Attribute("resource-id") })
            .Where(value => !string.IsNullOrEmpty(value)).Distinct().Take(35) ?? [];
        throw new Xunit.Sdk.XunitException(
            $"Missing UI element: {string.Join(" or ", labels)}. Visible values: {string.Join(" | ", visible)}");
    }

    private static XElement? FindNode(XDocument? tree, params string[] labels) => tree?.Descendants("node").FirstOrDefault(node =>
        labels.Any(label =>
            ((string?)node.Attribute("text"))?.Contains(label, StringComparison.Ordinal) == true ||
            ((string?)node.Attribute("content-desc"))?.Contains(label, StringComparison.Ordinal) == true ||
            ((string?)node.Attribute("resource-id"))?.EndsWith(label, StringComparison.Ordinal) == true));

    private static async Task<XDocument?> CaptureTreeAsync()
    {
        try
        {
            await AdbAsync("shell", "uiautomator", "dump", "/sdcard/cedolino-uitest.xml");
            var content = await AdbAsync("shell", "cat", "/sdcard/cedolino-uitest.xml");
            return XDocument.Parse(content);
        }
        catch (InvalidOperationException)
        {
            return null;
        }
    }

    private static async Task TapAsync(XElement node)
    {
        var bounds = ParseBounds(node);
        await AdbAsync("shell", "input", "tap",
            ((bounds[0] + bounds[2]) / 2).ToString(CultureInfo.InvariantCulture),
            ((bounds[1] + bounds[3]) / 2).ToString(CultureInfo.InvariantCulture));
    }

    private static int[] ParseBounds(XElement node) => ((string?)node.Attribute("bounds") ?? "")
        .Split(['[', ']', ','], StringSplitOptions.RemoveEmptyEntries)
        .Select(part => int.Parse(part, CultureInfo.InvariantCulture)).ToArray();

    private static async Task<string> AdbAsync(params string[] args)
    {
        var startInfo = new ProcessStartInfo("adb")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false
        };
        foreach (var argument in args)
            startInfo.ArgumentList.Add(argument);

        using var process = Process.Start(startInfo) ?? throw new InvalidOperationException("ADB is unavailable.");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(25));
        var stdout = process.StandardOutput.ReadToEndAsync(timeout.Token);
        var stderr = process.StandardError.ReadToEndAsync(timeout.Token);
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        catch (OperationCanceledException)
        {
            if (!process.HasExited)
                process.Kill(entireProcessTree: true);
            throw;
        }

        var error = await stderr;
        if (process.ExitCode != 0)
            throw new InvalidOperationException($"ADB command failed with {process.ExitCode}: {error}");
        return await stdout;
    }
}
