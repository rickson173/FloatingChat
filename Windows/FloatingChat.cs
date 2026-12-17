using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Linq;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using System.Windows.Media.Imaging;
using System.Windows.Media.Animation;
using System.Windows.Markup;
using System.Runtime.InteropServices;
using System.Windows.Interop;

[assembly: System.Reflection.AssemblyVersion("0.4.53.0")]
[assembly: System.Reflection.AssemblyFileVersion("0.4.53.0")]

class FloatingChat : Window {
    static string T(string key) { return FFText.Translate(key); }
    static string TM(string message) { return FFText.Message(message); }
    static JavaScriptSerializer Serializer() { return new JavaScriptSerializer { MaxJsonLength = 8000000, RecursionLimit = 64 }; }
    static readonly Stream Input = Console.OpenStandardInput(), Output = Console.OpenStandardOutput();
    static readonly object WriteLock = new object();
    static readonly Brush White = new SolidColorBrush(Color.FromRgb(236,236,236));
    static readonly Brush Muted = new SolidColorBrush(Color.FromRgb(150,150,150));
    static readonly Brush Black = new SolidColorBrush(Color.FromRgb(12,12,12));
    static readonly Brush Composer = new SolidColorBrush(Color.FromArgb(220, 34, 34, 34));
    static readonly Brush BorderSoft = new SolidColorBrush(Color.FromArgb(130, 72, 72, 72));

    TextBlock status, qstatus, imageState, activityDetail, downloadName, downloadSub;
    Grid activityHeading;
    StackPanel activityPanel, activityStepsPanel;
    ScrollViewer activityStepsScroll;
    ContentControl activityIconHost;
    Button activityToggle, downloadNameButton, downloadFolderButton, downloadDeleteButton;
    Border downloadPanel;
    ProgressBar downloadProgress;
    bool activityExpanded;
    LinearGradientBrush shimmerBrush;
    TranslateTransform shimmerTransform;
    string activityIconSignature="", activityStepsSignature="";
    sealed class ActivityItem { public string Text,Kind; }
    List<ActivityItem> currentActivitySteps=new List<ActivityItem>();
    sealed class DownloadEntry { public int Id,Sequence; public string Name,Path,State,Danger,Error; public long Bytes,Total; public bool Exists; }
    readonly Dictionary<int,DownloadEntry> downloads=new Dictionary<int,DownloadEntry>();
    DownloadEntry currentDownload;
    int dismissedDownloadSequence;
    System.Windows.Shapes.Ellipse activityDot;
    DispatcherTimer typingTimer, positionTimer;
    object renderedHistory;
    readonly object receiveLock=new object();
    readonly Queue<Dictionary<string,object>> receiveQueue=new Queue<Dictionary<string,object>>();
    bool receiveScheduled;
    string activity="idle", animatedKey="", receivedStreamKey="", diagnosticRequest="";
    DateTime pendingEchoAt=DateTime.MinValue;
    bool capturingScreen;
    Rect? savedBounds;
    bool geometryReady;
    TextBox draft, qdraft, delayBox;
    Button send, plus, start, pause, attach;
    ListBox jobs;
    Grid chat, tasks;
    CheckBox files;
    string route = "", lastAnswers = "", lastTasks = "", selected = "", pendingId = "", settingsSig = "", pendingText = "";
    TextBox pendingField;
    readonly HashSet<string> linkRequests = new HashSet<string>();
    readonly Dictionary<string,int> deleteRequests=new Dictionary<string,int>();
    string linkNotice = ""; DateTime linkNoticeUntil = DateTime.MinValue;
    bool ready, canSend, running, busy, updating;
    int imageCount;
    class LocalImage { public string Name, Mime; public byte[] Bytes; }
    readonly List<LocalImage> staged = new List<LocalImage>();
    WrapPanel previews;
    bool pendingImages, canReviewImages;
    DispatcherTimer pinTimer;
    System.Windows.Forms.NotifyIcon tray;
    Window bubble, taskbarWindow;
    bool taskbarSwitching;
    bool overlayEnabled=true;
    string closeReason="user";
    static Task<Dictionary<string,object>> firstFrame;
    ImageSource chatIcon;
    Button pinButton;
    bool pinned = true, closing = false, connectionEnded = false, switchingWindow = false, startHandled = false;
    Point? bubblePosition;
    readonly List<Thumb> resizeHandles = new List<Thumb>();
    FrameworkElement dragHandle;
    IntPtr lastForeground;
    string lastPinReport = "";
    const uint SWP_NOSIZE=0x0001, SWP_NOMOVE=0x0002, SWP_NOACTIVATE=0x0010;
    const int GWL_EXSTYLE=-20, WS_EX_TOPMOST=0x00000008;
    [DllImport("user32.dll", SetLastError=true)] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll", EntryPoint="GetWindowLongW", SetLastError=true)] static extern int GetWindowLong(IntPtr hwnd,int index);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    static bool NativeTopmost(IntPtr hwnd) { return hwnd!=IntPtr.Zero && (GetWindowLong(hwnd,GWL_EXSTYLE)&WS_EX_TOPMOST)!=0; }
    static bool ApplyTopmost(Window w, bool enabled) {
        if(w.Topmost!=enabled)w.Topmost=enabled;
        var hwnd=new WindowInteropHelper(w).Handle;
        if(hwnd==IntPtr.Zero)return false;
        bool result=SetWindowPos(hwnd,new IntPtr(enabled?-1:-2),0,0,0,0,SWP_NOSIZE|SWP_NOMOVE|SWP_NOACTIVATE);
        return result&&NativeTopmost(hwnd)==enabled;
    }
    void ReportPin(bool confirmed) {
        if(pinButton==null)return;
        string report = "0.4.53 | solicitado="+pinned+" | Windows="+confirmed+" | topmost="+NativeTopmost(new WindowInteropHelper(this).Handle);
        if(lastPinReport!=report){
            lastPinReport=report;
            try{string dir=AppDomain.CurrentDomain.BaseDirectory;Directory.CreateDirectory(dir);File.WriteAllText(System.IO.Path.Combine(dir,"pin-status.txt"),DateTime.Now.ToString("o")+Environment.NewLine+report);}catch{}
        }
        pinButton.ToolTip=pinned?(confirmed?T("Fixado no topo e posição travada — clique para liberar (0.4.53)"):T("Posição travada; fixação no topo ainda não confirmada pelo Windows (0.4.53)")):(confirmed?T("Livre para mover e redimensionar — clique para fixar (0.4.53)"):T("Aguardando confirmação do Windows (0.4.53)"));
    }
    void ReassertPin() {
        if(closing)return;
        IntPtr foreground=GetForegroundWindow();
        bool changed=foreground!=lastForeground;lastForeground=foreground;
        if(IsVisible&&WindowState==WindowState.Normal){
            var hwnd=new WindowInteropHelper(this).Handle;
            if(hwnd!=IntPtr.Zero){
                bool actual=NativeTopmost(hwnd);
                bool confirmed=actual==pinned;
                if(!confirmed||(pinned&&changed))confirmed=ApplyTopmost(this,pinned);
                ReportPin(confirmed);
            }
        }
        if(bubble!=null&&bubble.IsVisible&&Mouse.Captured==null){
            var hwnd=new WindowInteropHelper(bubble).Handle;
            if(changed||!NativeTopmost(hwnd))ApplyTopmost(bubble,true);
        }
    }
    void UpdatePin() {
        if(dragHandle!=null)dragHandle.Cursor=pinned?Cursors.Arrow:Cursors.SizeAll;
        foreach(var thumb in resizeHandles){if(pinned&&thumb.IsDragging)thumb.CancelDrag();thumb.IsHitTestVisible=!pinned;}
        bool applied=ApplyTopmost(this,pinned);
        if(pinButton==null)return;
        pinButton.Background=pinned?Solid(235,235,235):Solid(28,28,28);
        pinButton.BorderBrush=Brushes.Transparent;
        pinButton.BorderThickness=new Thickness(0);
        pinButton.Content=DrawIcon("Pin",pinned?Black:White);
        ReportPin(applied);
    }
    const int MaxImages=10, MaxBytes=20*1024*1024;
    [StructLayout(LayoutKind.Sequential)] struct CursorPoint { public int X,Y; }
    [DllImport("user32.dll")] static extern bool GetCursorPos(out CursorPoint point);
    List<Dictionary<string, object>> taskList = new List<Dictionary<string, object>>();

    [STAThread] static void Main() {
        try {
            // Read the first configuration frame before constructing WPF. The
            // bounded wait also permits older bridges; a single reader consumes
            // the same task afterwards so normal state frames are never lost.
            firstFrame=Task.Factory.StartNew<Dictionary<string,object>>(new Func<Dictionary<string,object>>(ReadInitialFrame));
            try{if(firstFrame.Wait(1000)&&firstFrame.Result!=null&&Str(firstFrame.Result,"type")=="initialize")FFText.Initialize(Str(firstFrame.Result,"language"));}catch{}
            var app = new Application();
            app.ShutdownMode = ShutdownMode.OnMainWindowClose;
            app.Run(new FloatingChat());
        } catch (Exception e) {
            try { File.WriteAllText(Path.Combine(Path.GetTempPath(), "FloatingChat-error.txt"), e.ToString()); } catch {}
        }
    }

    static Brush Solid(byte r, byte g, byte b) { return new SolidColorBrush(Color.FromRgb(r, g, b)); }
    static TextBlock Text(string t, double size, Brush color, FontWeight? weight = null) {
        return new TextBlock { Text = t, FontSize = size, Foreground = color, TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center, FontWeight = weight ?? FontWeights.Normal };
    }
    static Border RoundPanel(double radius, Brush background, Brush border, Thickness padding) {
        return new Border { CornerRadius = new CornerRadius(radius), Background = background, BorderBrush = border, BorderThickness = new Thickness(1), Padding = padding };
    }
    static void Row(Grid g, UIElement e, int row) { Grid.SetRow(e, row); g.Children.Add(e); }
    static Grid Rows(params GridLength[] lengths) { var g = new Grid(); foreach (var l in lengths) g.RowDefinitions.Add(new RowDefinition { Height = l }); return g; }
    static Grid Cols(params GridLength[] lengths) { var g = new Grid(); foreach (var l in lengths) g.ColumnDefinitions.Add(new ColumnDefinition { Width = l }); return g; }
    static GridLength Auto = GridLength.Auto, Star = new GridLength(1, GridUnitType.Star);

    static UIElement DrawIcon(string label, Brush color) {
        string path;
        switch(label) {
            case "Pin": path="M9 3 L15 3 M10 3 L10 8 L6 12 L6 14 L18 14 L18 12 L14 8 L14 3 M12 14 L12 21"; break;
            case "Camera": path="M3 7 Q3 5 5 5 L8 5 L9.5 3 L14.5 3 L16 5 L19 5 Q21 5 21 7 L21 19 Q21 21 19 21 L5 21 Q3 21 3 19 Z M12 9 A4 4 0 1 0 12 17 A4 4 0 1 0 12 9 Z"; break;
            case "Download": path="M12 3 L12 15 M7 10 L12 15 L17 10 M4 17 L4 21 L20 21 L20 17"; break;
            case "Trash": path="M4 6 L20 6 M9 6 L9 3 L15 3 L15 6 M6 6 L7 21 L17 21 L18 6 M10 10 L10 17 M14 10 L14 17"; break;
            case "Folder": path="M3 6 L9 6 L11 8 L21 8 L21 19 Q21 20 20 20 L4 20 Q3 20 3 19 Z M3 10 L21 10"; break;
            case "ChevronDown": path="M6 9 L12 15 L18 9"; break;
            case "ChevronUp": path="M6 15 L12 9 L18 15"; break;
            case "ActivityFile": path="M7 3 L14 3 L19 8 L19 21 L5 21 L5 3 Z M14 3 L14 8 L19 8 M8 12 L16 12 M8 16 L16 16"; break;
            case "ActivitySearch": path="M10 4 A6 6 0 1 0 10 16 A6 6 0 1 0 10 4 M14.5 14.5 L20 20"; break;
            case "ActivityCode": path="M3 5 L21 5 L21 19 L3 19 Z M7 9 L10 12 L7 15 M13 15 L17 15"; break;
            case "ActivityPulse": path="M3 12 L7 12 L10 6 L13 18 L16 12 L21 12"; break;
            case "Img": path="M4 5 L20 5 L20 19 L4 19 Z M4 16 L9 11 L13 15 L16 12 L20 16 M15 9 A1 1 0 1 0 17 9 A1 1 0 1 0 15 9"; break;
            case "+": path="M12 5 L12 19 M5 12 L19 12"; break;
            case "↑": path="M12 19 L12 5 M6 11 L12 5 L18 11"; break;
            case "↓": path="M12 5 L12 19 M6 13 L12 19 L18 13"; break;
            case "—": path="M6 12 L18 12"; break;
            case "×": path="M6 6 L18 18 M18 6 L6 18"; break;
            case "‹": path="M15 5 L8 12 L15 19"; break;
            case "Ed": path="M4 20 L5 15 L16 4 L20 8 L9 19 Z M14 6 L18 10"; break;
            case "Rev": path="M12 3 A9 9 0 1 1 11.99 3 M12 7 L12 13 M12 17 L12.1 17"; break;
            case "▶": path="M8 5 L19 12 L8 19 Z"; break;
            case "Ⅱ": path="M9 5 L9 19 M15 5 L15 19"; break;
            case "OK": case "✓": path="M5 12 L10 17 L19 7"; break;
            case "Clr": path="M6 6 L18 18 M18 6 L6 18"; break;
            default: return Text(label,13,color);
        }
        return new System.Windows.Shapes.Path { Data=Geometry.Parse(path), Stroke=color, StrokeThickness=1.65, StrokeStartLineCap=PenLineCap.Round, StrokeEndLineCap=PenLineCap.Round, StrokeLineJoin=PenLineJoin.Round, Width=label=="Camera"?18:16, Height=label=="Camera"?18:16, Stretch=Stretch.Uniform };
    }
    Button CircleButton(string label, string tooltip, Action act, bool filled = false, double size = 34) {
        var b = new Button {
            Content = DrawIcon(label, filled ? Black : White),
            ToolTip = tooltip,
            Width = size,
            Height = size,
            Margin = new Thickness(2),
            Cursor = Cursors.Hand,
            Foreground = filled ? Black : White,
            Background = filled ? White : Solid(28,28,28),
            BorderBrush = filled ? Brushes.Transparent : Solid(62,62,62),
            BorderThickness = filled ? new Thickness(0) : new Thickness(1),
            FontSize = label.Length > 2 ? 11 : 14,
            FontWeight = FontWeights.SemiBold,
            Padding = new Thickness(0)
        };
        var template = new ControlTemplate(typeof(Button));
        if(label=="Pin") {
            // One filled vector circle, without a second border or the default focus ring.
            b.FocusVisualStyle=null;
            b.BorderThickness=new Thickness(0);
            b.BorderBrush=Brushes.Transparent;
            b.UseLayoutRounding=false;
            b.SnapsToDevicePixels=false;
            RenderOptions.SetEdgeMode(b,EdgeMode.Unspecified);
            var layer=new FrameworkElementFactory(typeof(Grid));
            var disc=new FrameworkElementFactory(typeof(System.Windows.Shapes.Ellipse));
            disc.SetBinding(System.Windows.Shapes.Shape.FillProperty,new System.Windows.Data.Binding("Background") { RelativeSource=new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent) });
            layer.AppendChild(disc);
            var glyph=new FrameworkElementFactory(typeof(ContentPresenter));
            glyph.SetValue(ContentPresenter.HorizontalAlignmentProperty,HorizontalAlignment.Center);
            glyph.SetValue(ContentPresenter.VerticalAlignmentProperty,VerticalAlignment.Center);
            layer.AppendChild(glyph);
            template.VisualTree=layer;
            b.Template=template;
            // Avoid compositing the translucent circle at different opacities during clicks.
            b.Click+=(sender,args)=>act();
            return b;
        }
        var bd = new FrameworkElementFactory(typeof(Border));
        bd.SetValue(Border.CornerRadiusProperty, new CornerRadius(size / 2));
        bd.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding("Background") { RelativeSource = new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent) });
        bd.SetBinding(Border.BorderBrushProperty, new System.Windows.Data.Binding("BorderBrush") { RelativeSource = new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent) });
        bd.SetBinding(Border.BorderThicknessProperty, new System.Windows.Data.Binding("BorderThickness") { RelativeSource = new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent) });
        var cp = new FrameworkElementFactory(typeof(ContentPresenter));
        cp.SetValue(ContentPresenter.HorizontalAlignmentProperty, HorizontalAlignment.Center);
        cp.SetValue(ContentPresenter.VerticalAlignmentProperty, VerticalAlignment.Center);
        bd.AppendChild(cp);
        template.VisualTree = bd;
        b.Template = template;
        b.Click += (s, e) => act();
        b.MouseEnter += (s, e) => { if (b.IsEnabled) b.Opacity = .82; };
        b.MouseLeave += (s, e) => b.Opacity = b.IsEnabled ? 1 : .35;
        b.IsEnabledChanged += (s, e) => b.Opacity = b.IsEnabled ? 1 : .35;
        return b;
    }
    Button FlatButton(UIElement content,string tooltip,Action act) {
        var b=new Button{Content=content,ToolTip=tooltip,Background=Brushes.Transparent,BorderThickness=new Thickness(0),Foreground=White,Padding=new Thickness(0),Cursor=Cursors.Hand,HorizontalContentAlignment=HorizontalAlignment.Stretch,VerticalContentAlignment=VerticalAlignment.Center};
        var template=new ControlTemplate(typeof(Button));
        var border=new FrameworkElementFactory(typeof(Border));
        border.SetValue(Border.BackgroundProperty,Brushes.Transparent);
        var presenter=new FrameworkElementFactory(typeof(ContentPresenter));
        presenter.SetValue(ContentPresenter.HorizontalAlignmentProperty,HorizontalAlignment.Stretch);
        presenter.SetValue(ContentPresenter.VerticalAlignmentProperty,VerticalAlignment.Center);
        border.AppendChild(presenter);template.VisualTree=border;b.Template=template;
        b.Click+=(s,e)=>act();
        b.MouseEnter+=(s,e)=>{if(b.IsEnabled)b.Opacity=.77;};b.MouseLeave+=(s,e)=>b.Opacity=b.IsEnabled?1:.4;
        b.IsEnabledChanged+=(s,e)=>b.Opacity=b.IsEnabled?1:.4;
        return b;
    }
    TextBox Editor(int minHeight = 48, int maxHeight = 130) {
        return new TextBox {
            Foreground = White, Background = Brushes.Transparent, BorderThickness = new Thickness(0), Padding = new Thickness(8, 6, 8, 6),
            FontSize = 14, TextWrapping = TextWrapping.Wrap, AcceptsReturn = true, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            CaretBrush = White, MinHeight = minHeight, MaxHeight = maxHeight
        };
    }
    // The browser sends a restricted tree, never raw HTML or XAML.
    ScrollViewer conversation;
    StackPanel messageStack;
    Border readingSpace;
    sealed class PreviewTile { public Image Image; public TextBlock Placeholder; public Border Border; public Grid Grid; }
    sealed class PreviewWidth : System.Windows.Data.IValueConverter {
        public object Convert(object value,Type targetType,object parameter,System.Globalization.CultureInfo culture){
            double width=value is double?(double)value:340;
            return Math.Max(100,Math.Min(620,width-36));
        }
        public object ConvertBack(object value,Type targetType,object parameter,System.Globalization.CultureInfo culture){return System.Windows.Data.Binding.DoNothing;}
    }
    readonly Dictionary<string,BitmapSource> previewImages=new Dictionary<string,BitmapSource>();
    readonly Dictionary<string,List<WeakReference>> previewTiles=new Dictionary<string,List<WeakReference>>();
    readonly HashSet<string> previewFailed=new HashSet<string>();
    readonly HashSet<string> previewPending=new HashSet<string>();
    HashSet<string> previewKnown=new HashSet<string>();
    int previewGeneration;
    Window imageViewer;
    string viewerImageId="";
    int imageGenerationPercent=-1;
    sealed class TurnView { public string Key, Role, Signature; public Border Frame; public RichTextBox Body; public StackPanel Host; public Dictionary<string,object> Target; public int Revealed; }
    readonly List<TurnView> displayed = new List<TurnView>();
    string lastAssistantKey = "", pendingAnchor = "";
    bool followNext = false;
    string pendingEchoKey = "", pendingEchoText = "";
    readonly HashSet<string> echoBaseline = new HashSet<string>();
    readonly Dictionary<string,string> confirmedPromptText = new Dictionary<string,string>();
    List<Dictionary<string,object>> lastServerTurns = new List<Dictionary<string,object>>();
    static Dictionary<string,object> Obj(object o) { return o as Dictionary<string,object>; }
    static IEnumerable<Dictionary<string,object>> Children(Dictionary<string,object> n) { return Arr(n,"c").OfType<Dictionary<string,object>>(); }
    static string NodeText(Dictionary<string,object> n) {
        if(n==null)return "";
        string tag=Str(n,"t"), value=Str(n,"v")+String.Concat(Children(n).Select(NodeText));
        if(tag=="br")return " ";
        return tag=="p"||tag=="div"||tag=="li"||tag=="pre"?value+" ":value;
    }
    static string NormalizeText(string s) { return String.Join(" ", String.IsNullOrWhiteSpace(s) ? new string[0] : s.Replace("\r", " ").Replace("\n", " ").Split((char[])null, StringSplitOptions.RemoveEmptyEntries)); }
    Dictionary<string,object> TextRoot(string text) {
        return new Dictionary<string,object> {
            {"t","div"},
            {"c", new object[] {
                new Dictionary<string,object> {
                    {"t","p"},
                    {"c", new object[] {
                        new Dictionary<string,object> {
                            {"t","#"},
                            {"v", text ?? ""}
                        }
                    }}
                }
            }}
        };
    }
    void SetPendingEcho(string text) {
        var t=(text ?? "").Trim(); if(t.Length==0) return;
        echoBaseline.Clear();foreach(var turn in lastServerTurns)echoBaseline.Add(Str(turn,"key"));
        pendingEchoKey="local-user-"+Guid.NewGuid().ToString("N"); pendingEchoAt=DateTime.UtcNow; pendingEchoText=t; pendingAnchor=pendingEchoKey; followNext=true;
        receivedStreamKey="";UpdateActivity("thinking","",null);
        RefreshEcho();
    }
    void ClearPendingEcho() { pendingEchoKey=""; pendingEchoText="";pendingEchoAt=DateTime.MinValue; echoBaseline.Clear(); }
    void RefreshEcho() { renderedHistory=null; if(conversation!=null)UpdateConversation(new Dictionary<string,object>{{"turns",lastServerTurns.ToArray()}},false); }
    void CancelEcho() { if(pendingEchoKey=="")return;ClearPendingEcho();RefreshEcho(); }
    ScrollViewer ReadOnlyViewer() {
        messageStack = new StackPanel { Margin = new Thickness(8,4,8,12) };
        conversation = new ScrollViewer { Content = messageStack, Background = Brushes.Transparent, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, CanContentScroll = false, Focusable = false };
        readingSpace = new Border { Height=0, IsHitTestVisible=false };
        conversation.SizeChanged += (s,e) => Dispatcher.BeginInvoke(new Action(()=>{UpdateReadingSpace();ApplyPendingAnchor();}),DispatcherPriority.Loaded);
        conversation.IsVisibleChanged += (s,e) => { if(conversation.IsVisible) Dispatcher.BeginInvoke(new Action(()=>{UpdateReadingSpace();ApplyPendingAnchor();}),DispatcherPriority.Loaded); };
        return conversation;
    }
    static Brush CssBrush(string value, Brush fallback) {
        try { if(value=="none")return Brushes.Transparent;var m=System.Text.RegularExpressions.Regex.Match(value??"",@"^rgba?\(([^)]+)\)$");if(!m.Success)return fallback;var a=m.Groups[1].Value.Split(',');if(a.Length<3)return fallback;var ci=System.Globalization.CultureInfo.InvariantCulture;return new SolidColorBrush(Color.FromArgb(a.Length==4?(byte)Math.Round(255*Math.Max(0,Math.Min(1,Double.Parse(a[3],ci)))):(byte)255,(byte)Math.Max(0,Math.Min(255,Double.Parse(a[0],ci))),(byte)Math.Max(0,Math.Min(255,Double.Parse(a[1],ci))),(byte)Math.Max(0,Math.Min(255,Double.Parse(a[2],ci))))); }catch{return fallback;}
    }
    static double SvgNum(System.Xml.XmlElement e,string k,double fallback=0){double v;return Double.TryParse(e.GetAttribute(k),System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out v)&&!Double.IsInfinity(v)&&!Double.IsNaN(v)?v:fallback;}
    static string IconPng(Dictionary<string,object> n){string p=Str(n,"png");return p.Length<100000&&System.Text.RegularExpressions.Regex.IsMatch(p,@"^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$")?p:"";}
    FrameworkElement OriginalIcon(Dictionary<string,object> n){
        try{
            string png=IconPng(n);if(png!="") {try {var bytes=Convert.FromBase64String(png.Substring(22));var bitmap=new System.Windows.Media.Imaging.BitmapImage();using(var stream=new MemoryStream(bytes)){bitmap.BeginInit();bitmap.CacheOption=System.Windows.Media.Imaging.BitmapCacheOption.OnLoad;bitmap.StreamSource=stream;bitmap.EndInit();}bitmap.Freeze();return new Image{Source=bitmap,Width=Math.Max(6,Math.Min(96,Num(n,"w",18))),Height=Math.Max(6,Math.Min(96,Num(n,"h",18))),Stretch=Stretch.Uniform};}catch{}}
            string raw=Str(n,"svg");if(raw.Length>12000)return null;
            var xml=new System.Xml.XmlDocument{XmlResolver=null};using(var reader=System.Xml.XmlReader.Create(new StringReader(raw),new System.Xml.XmlReaderSettings{DtdProcessing=System.Xml.DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=12000})){xml.Load(reader);}
            var root=xml.DocumentElement;if(root==null||root.LocalName!="svg")return null;
            double w=Math.Max(6,Math.Min(96,Num(n,"w",18))),h=Math.Max(6,Math.Min(96,Num(n,"h",18)));
            var vb=root.GetAttribute("viewBox").Split(new[]{' ',','},StringSplitOptions.RemoveEmptyEntries);double x=0,y=0,vw=w,vh=h;if(vb.Length==4){var ci=System.Globalization.CultureInfo.InvariantCulture;x=Double.Parse(vb[0],ci);y=Double.Parse(vb[1],ci);vw=Double.Parse(vb[2],ci);vh=Double.Parse(vb[3],ci);}if(vw<=0||vh<=0||vw>10000||vh>10000)return null;
            var drawing=new DrawingGroup();int count=0;foreach(System.Xml.XmlNode node in root.SelectNodes(".//*")){
                var e=node as System.Xml.XmlElement;if(e==null||++count>100)break;Geometry g=null;
                try{switch(e.LocalName){case "path":g=Geometry.Parse(e.GetAttribute("d"));break;case "circle":g=new EllipseGeometry(new Point(SvgNum(e,"cx"),SvgNum(e,"cy")),SvgNum(e,"r"),SvgNum(e,"r"));break;case "ellipse":g=new EllipseGeometry(new Point(SvgNum(e,"cx"),SvgNum(e,"cy")),SvgNum(e,"rx"),SvgNum(e,"ry"));break;case "rect":g=new RectangleGeometry(new Rect(SvgNum(e,"x"),SvgNum(e,"y"),SvgNum(e,"width"),SvgNum(e,"height")),SvgNum(e,"rx"),SvgNum(e,"ry"));break;case "line":g=new LineGeometry(new Point(SvgNum(e,"x1"),SvgNum(e,"y1")),new Point(SvgNum(e,"x2"),SvgNum(e,"y2")));break;case "polyline":case "polygon":g=Geometry.Parse("M "+e.GetAttribute("points")+(e.LocalName=="polygon"?" Z":""));break;}if(g==null)continue;
                var fill=CssBrush(e.GetAttribute("fill"),Brushes.Transparent);var stroke=CssBrush(e.GetAttribute("stroke"),Brushes.Transparent);var pen=new Pen(stroke,Math.Max(0,Math.Min(20,SvgNum(e,"stroke-width",1)))){StartLineCap=PenLineCap.Round,EndLineCap=PenLineCap.Round,LineJoin=PenLineJoin.Round};drawing.Children.Add(new GeometryDrawing(fill,pen,g));}catch{}
            }
            if(drawing.Children.Count==0)return null;
            var canvas=new Canvas{Width=vw,Height=vh,ClipToBounds=true};var img=new Image{Source=new DrawingImage(drawing),Stretch=Stretch.None};Canvas.SetLeft(img,drawing.Bounds.X-x);Canvas.SetTop(img,drawing.Bounds.Y-y);canvas.Children.Add(img);return new Viewbox{Width=w,Height=h,Child=canvas,Stretch=Stretch.Uniform};
        }catch{return null;}
    }
    static bool InlineTag(string t) { return new[]{"#","span","strong","b","em","i","u","s","del","code","a","br","badge","small","icon"}.Contains(t); }
    void AddInline(InlineCollection dest, Dictionary<string,object> n) {
        string t=Str(n,"t");
        if(t=="icon"){var icon=OriginalIcon(n);if(icon!=null)dest.Add(new InlineUIContainer(icon){BaselineAlignment=BaselineAlignment.Center});return;}
        if(t=="#") { dest.Add(new Run(Str(n,"v"))); return; }
        if(t=="br") { dest.Add(new LineBreak()); return; }
        if(t=="a") {
            string link=Str(n,"l"), label=Str(n,"v");
            if(link=="") { dest.Add(new Run(label){Foreground=Solid(180,204,244),TextDecorations=TextDecorations.Underline}); return; }
            var a=new Hyperlink(new Run(label)){Foreground=Solid(180,204,244),ToolTip=Bool(n,"download")?T("Baixar pelo Chrome"):T("Abrir link no Chrome")};
            a.Click+=(s,e)=>{OpenLink(link);e.Handled=true;};dest.Add(a);return;
        }
        var span=new Span();
        if(t=="strong"||t=="b")span.FontWeight=FontWeights.SemiBold;
        if(t=="em"||t=="i")span.FontStyle=FontStyles.Italic;
        if(t=="u")span.TextDecorations=TextDecorations.Underline;
        if(t=="s"||t=="del")span.TextDecorations=TextDecorations.Strikethrough;
        if(t=="code") {span.FontFamily=new FontFamily("Consolas");span.Background=Solid(36,36,36);span.FontSize=13;}
        if(t=="badge"){string tone=Str(n,"color");span.Foreground=tone=="success"?Solid(85,210,130):tone=="error"?Solid(245,120,120):White;span.Background=tone=="success"?Solid(20,55,35):Solid(45,45,45);span.FontSize=11;span.FontWeight=FontWeights.SemiBold;span.Inlines.Add(new Run(" "));}
        if(t=="small"){span.Foreground=Muted;span.FontSize=12;}
        if(n.ContainsKey("fg"))span.Foreground=CssBrush(Str(n,"fg"),span.Foreground);if(t=="badge"&&n.ContainsKey("bg"))span.Background=CssBrush(Str(n,"bg"),span.Background);
        foreach(var child in Children(n)) AddInline(span.Inlines,child);
        if(t=="badge")span.Inlines.Add(new Run("  "));
        if(span.Inlines.Count>0)dest.Add(span);
    }
    Paragraph Para() { return new Paragraph { Margin=new Thickness(0,0,0,8), LineHeight=21 }; }
    bool HasBlock(Dictionary<string,object> n) { return Children(n).Any(x=>!InlineTag(Str(x,"t"))||HasBlock(x)); }
    void AddNodes(BlockCollection dest, IEnumerable<Dictionary<string,object>> nodes) {
        Paragraph line=null;
        foreach(var n in nodes) {
            string t=Str(n,"t");
            if(InlineTag(t)&&!HasBlock(n)) {
                if(line==null&&t=="#"&&String.IsNullOrWhiteSpace(Str(n,"v")))continue;
                if(line==null){line=Para();dest.Add(line);}AddInline(line.Inlines,n);continue;
            }
            line=null; AddBlock(dest,n);
        }
    }
    static bool PreviewId(string id){return !String.IsNullOrEmpty(id)&&id.StartsWith("im-",StringComparison.Ordinal)&&id.Length<=15&&id.Length>3&&id.Substring(3).All(Char.IsDigit);}
    static void CollectPreviewIds(Dictionary<string,object> n,List<string> list){
        if(n==null)return;
        string id=Str(n,"i");if(Str(n,"t")=="img"&&PreviewId(id)&&!list.Contains(id))list.Add(id);
        foreach(var c in Children(n))CollectPreviewIds(c,list);
    }
    void UpdatePreviewScope(Dictionary<string,object> m,bool changedRoute){
        if(changedRoute){
            previewGeneration++;previewImages.Clear();previewTiles.Clear();previewFailed.Clear();previewPending.Clear();previewKnown.Clear();
            if(imageViewer!=null){imageViewer.Close();imageViewer=null;}
        }
        var ids=new List<string>();foreach(var t in Arr(m,"turns").OfType<Dictionary<string,object>>())if(t.ContainsKey("root"))CollectPreviewIds(Obj(t["root"]),ids);
        previewKnown=new HashSet<string>(ids.Skip(Math.Max(0,ids.Count-24)));
        foreach(string id in previewImages.Keys.ToArray())if(!previewKnown.Contains(id)){previewImages.Remove(id);RefreshPreview(id);}
        var allIds=new HashSet<string>(ids);
        if(imageViewer!=null&&!allIds.Contains(viewerImageId)){imageViewer.Close();imageViewer=null;viewerImageId="";}
        foreach(string id in previewTiles.Keys.ToArray())if(!allIds.Contains(id))previewTiles.Remove(id);
        previewFailed.RemoveWhere(id=>!previewKnown.Contains(id));
    }
    void UpdatePreviewTile(PreviewTile tile,string id){
        BitmapSource bitmap;
        if(previewImages.TryGetValue(id,out bitmap)){
            tile.Image.Source=bitmap;tile.Image.Visibility=Visibility.Visible;tile.Placeholder.Visibility=Visibility.Collapsed;tile.Grid.MinHeight=0;
            tile.Border.Cursor=Cursors.Hand;tile.Border.ToolTip=T("Clique para ampliar");
        }else{
            tile.Image.Source=null;tile.Image.Visibility=Visibility.Collapsed;tile.Placeholder.Visibility=Visibility.Visible;
            tile.Placeholder.Text=previewFailed.Contains(id)||!previewKnown.Contains(id)?T("Prévia indisponível"):T("Carregando imagem…");
            tile.Border.Cursor=Cursors.Arrow;tile.Border.ToolTip=tile.Placeholder.Text;
        }
    }
    void RefreshPreview(string id){
        List<WeakReference> list;if(!previewTiles.TryGetValue(id,out list))return;
        bool shown=conversation!=null&&conversation.IsVisible;
        var anchor=shown?displayed.FirstOrDefault(v=>TopOf(v)+v.Frame.ActualHeight>4):null;
        double oldOffset=shown?conversation.VerticalOffset:0,anchorY=anchor==null?0:TopOf(anchor);
        for(int i=list.Count-1;i>=0;i--){var tile=list[i].Target as PreviewTile;if(tile==null){list.RemoveAt(i);continue;}UpdatePreviewTile(tile,id);}
        if(shown&&anchor!=null){conversation.UpdateLayout();UpdateReadingSpace();conversation.UpdateLayout();conversation.ScrollToVerticalOffset(Math.Max(0,oldOffset+TopOf(anchor)-anchorY));}
    }
    UIElement ConversationImage(Dictionary<string,object> n){
        string id=Str(n,"i");
        if(!PreviewId(id))return Text(T("Imagem indisponível"),12,Muted);
        int width=Int(n,"w"),height=Int(n,"h");
        var tile=new PreviewTile();
        tile.Grid=new Grid{MinHeight=width>0&&height>0?Math.Max(100,Math.Min(320,320.0*height/width)):150,MaxHeight=440,ClipToBounds=true};
        tile.Image=new Image{Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,MaxHeight=440,Visibility=Visibility.Collapsed,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
        tile.Placeholder=Text(T("Carregando imagem…"),12,Muted);tile.Placeholder.HorizontalAlignment=HorizontalAlignment.Center;tile.Placeholder.TextAlignment=TextAlignment.Center;tile.Placeholder.Margin=new Thickness(12);
        tile.Grid.Children.Add(tile.Image);tile.Grid.Children.Add(tile.Placeholder);
        var saveImage=CircleButton("Download",T("Baixar imagem"),()=>DownloadImage(id),false,32);
        saveImage.HorizontalAlignment=HorizontalAlignment.Right;saveImage.VerticalAlignment=VerticalAlignment.Top;
        saveImage.Margin=new Thickness(8);saveImage.Background=Solid(24,24,24);
        System.Windows.Automation.AutomationProperties.SetName(saveImage,T("Baixar imagem"));
        tile.Grid.Children.Add(saveImage);
        tile.Border=new Border{Child=tile.Grid,CornerRadius=new CornerRadius(12),Background=Solid(24,24,24),BorderBrush=Solid(44,44,44),BorderThickness=new Thickness(1),Margin=new Thickness(0,4,0,10),HorizontalAlignment=HorizontalAlignment.Left,ClipToBounds=true};
        tile.Border.Tag=tile;
        // Clip the image to the softened card shape and adapt to the viewport.
        tile.Grid.SizeChanged+=(s,e)=>{tile.Grid.Clip=new RectangleGeometry(new Rect(0,0,Math.Max(0,tile.Grid.ActualWidth),Math.Max(0,tile.Grid.ActualHeight)),11,11);};
        if(conversation!=null)tile.Border.SetBinding(FrameworkElement.WidthProperty,new System.Windows.Data.Binding("ActualWidth"){Source=conversation,Converter=new PreviewWidth()});
        tile.Image.MouseLeftButtonUp+=(s,e)=>{BitmapSource bitmap;if(previewImages.TryGetValue(id,out bitmap)){ShowImageViewer(bitmap,id);e.Handled=true;}};
        List<WeakReference> refs;if(!previewTiles.TryGetValue(id,out refs)){refs=new List<WeakReference>();previewTiles[id]=refs;}
        refs.RemoveAll(r=>!r.IsAlive);refs.Add(new WeakReference(tile));
        UpdatePreviewTile(tile,id);return tile.Border;
    }
    void ShowImageViewer(BitmapSource bitmap,string id){
        if(bitmap==null||closing)return;
        if(imageViewer!=null)imageViewer.Close();
        var work=SystemParameters.WorkArea;
        var view=new Window{Title="Visualizar imagem",Owner=this,ShowInTaskbar=false,WindowStartupLocation=WindowStartupLocation.CenterOwner,Background=Solid(14,14,14),Foreground=White,Width=Math.Min(work.Width*0.92,Math.Max(380,bitmap.PixelWidth+36)),Height=Math.Min(work.Height*0.9,Math.Max(300,bitmap.PixelHeight+64)),MinWidth=260,MinHeight=220,ResizeMode=ResizeMode.CanResize,Topmost=pinned};
        var image=new Image{Source=bitmap,Stretch=Stretch.Uniform,Margin=new Thickness(12)};
        var layout=new Grid();layout.Children.Add(image);
        var saveImage=CircleButton("Download",T("Baixar imagem"),()=>DownloadImage(id),false,36);
        saveImage.HorizontalAlignment=HorizontalAlignment.Right;saveImage.VerticalAlignment=VerticalAlignment.Top;saveImage.Margin=new Thickness(12);
        System.Windows.Automation.AutomationProperties.SetName(saveImage,T("Baixar imagem"));
        layout.Children.Add(saveImage);view.Content=layout;view.PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Escape){view.Close();e.Handled=true;}};
        view.Closed+=(s,e)=>{if(imageViewer==view){imageViewer=null;viewerImageId="";}};imageViewer=view;viewerImageId=id;view.Show();
    }
    void ReceivePreview(Dictionary<string,object> m){
        string id=Str(m,"id");
        if(Str(m,"route")!=route||!PreviewId(id)||!previewKnown.Contains(id)||previewImages.ContainsKey(id)||previewPending.Contains(id))return;
        if(!Bool(m,"ok")){previewFailed.Add(id);RefreshPreview(id);return;}
        string mime=Str(m,"mime"),encoded=Str(m,"data");int width=Int(m,"width"),height=Int(m,"height");
        if((mime!="image/png"&&mime!="image/jpeg")||encoded.Length==0||encoded.Length>1161000||width<1||height<1||width>1280||height>1280){previewFailed.Add(id);RefreshPreview(id);return;}
        int generation=previewGeneration;previewPending.Add(id);
        ThreadPool.QueueUserWorkItem(_=>{
            BitmapSource result=null;
            try{
                byte[] bytes=Convert.FromBase64String(encoded);
                bool png=bytes.Length>8&&bytes[0]==137&&bytes[1]==80&&bytes[2]==78&&bytes[3]==71;
                bool jpeg=bytes.Length>3&&bytes[0]==255&&bytes[1]==216&&bytes[2]==255;
                if(bytes.Length>850*1024||mime=="image/png"&&!png||mime=="image/jpeg"&&!jpeg)throw new IOException(T("Imagem inválida."));
                using(var stream=new MemoryStream(bytes)){
                    var bmp=new BitmapImage();bmp.BeginInit();bmp.CacheOption=BitmapCacheOption.OnLoad;bmp.DecodePixelWidth=width;bmp.StreamSource=stream;bmp.EndInit();
                    if(bmp.PixelWidth<1||bmp.PixelHeight<1||bmp.PixelWidth>1280||bmp.PixelHeight>1280)throw new IOException(T("Dimensões inválidas."));
                    bmp.Freeze();result=bmp;
                }
            }catch{}
            Dispatcher.BeginInvoke(new Action(()=>{
                if(closing||generation!=previewGeneration)return;
                previewPending.Remove(id);if(!previewKnown.Contains(id))return;
                if(result!=null){previewImages[id]=result;previewFailed.Remove(id);}else previewFailed.Add(id);
                RefreshPreview(id);
            }));
        });
    }
    void AddBlock(BlockCollection dest, Dictionary<string,object> n) {
        string t=Str(n,"t");
        if(t=="img"){dest.Add(new BlockUIContainer(ConversationImage(n)));return;}
        if(t=="ul"||t=="ol") {
            var list=new System.Windows.Documents.List { MarkerStyle=t=="ol"?TextMarkerStyle.Decimal:TextMarkerStyle.Disc, Padding=new Thickness(24,0,0,0), Margin=new Thickness(0,2,0,9), MarkerOffset=3 };
            foreach(var child in Children(n)) {
                if(Str(child,"t")=="#"&&String.IsNullOrWhiteSpace(Str(child,"v")))continue;
                var item=new ListItem();if(Str(child,"t")=="li")AddNodes(item.Blocks,Children(child));else AddNodes(item.Blocks,new[]{child});
                if(item.Blocks.Count==0)continue;list.ListItems.Add(item);
            }
            if(list.ListItems.Count>0)dest.Add(list);return;
        }
        if(t=="hr") {dest.Add(new BlockUIContainer(new Border{Height=1,Background=Solid(55,55,55),Margin=new Thickness(0,6,0,10)}));return;}
        if(t=="pre") {var p=Para();p.Background=Solid(27,27,27);p.Padding=new Thickness(10);p.FontFamily=new FontFamily("Consolas");p.FontSize=12;p.LineHeight=18;p.Inlines.Add(new Run(RawNodeText(n)));dest.Add(p);return;}
        if(t=="row") {if(HasBlock(n)){AddNodes(dest,Children(n));return;}var p=Para();foreach(var child in Children(n)){if(p.Inlines.Count>0)p.Inlines.Add(new Run(" "));AddInline(p.Inlines,child);}if(p.Inlines.Count>0)dest.Add(p);return;}
        if(t=="table") {var table=new Table{CellSpacing=0,Margin=new Thickness(0,4,0,10)};var group=new TableRowGroup();table.RowGroups.Add(group);var rows=new List<Dictionary<string,object>>();foreach(var child in Children(n)){if(Str(child,"t")=="tr")rows.Add(child);else if(new[]{"thead","tbody","tfoot"}.Contains(Str(child,"t")))foreach(var row in Children(child))if(Str(row,"t")=="tr")rows.Add(row);}foreach(var row in rows){var tr=new TableRow();foreach(var cell in Children(row)){if(Str(cell,"t")!="td"&&Str(cell,"t")!="th")continue;var tc=new TableCell{Padding=new Thickness(6),BorderBrush=Solid(61,61,61),BorderThickness=new Thickness(0,0,0,1),FontWeight=Str(cell,"t")=="th"?FontWeights.SemiBold:FontWeights.Normal};AddNodes(tc.Blocks,Children(cell));if(tc.Blocks.Count==0)tc.Blocks.Add(new Paragraph());tr.Cells.Add(tc);}if(tr.Cells.Count>0)group.Rows.Add(tr);}if(group.Rows.Count>0)dest.Add(table);return;}
        if(t=="card"||t=="blockquote") {
            var section=new Section{Margin=new Thickness(0,4,0,10),Padding=new Thickness(10,8,10,3),BorderBrush=Solid(61,61,61),BorderThickness=t=="card"?new Thickness(1):new Thickness(2,0,0,0),Background=t=="card"?Solid(22,22,22):Brushes.Transparent};
            if(t=="card"){section.Background=CssBrush(Str(n,"bg"),section.Background);section.BorderBrush=CssBrush(Str(n,"border"),section.BorderBrush);}AddNodes(section.Blocks,Children(n));if(section.Blocks.Count>0)dest.Add(section);return;
        }
        if(t=="tr") {var p=Para();bool first=true;foreach(var cell in Children(n).Where(x=>Str(x,"t")=="td"||Str(x,"t")=="th")){if(!first)p.Inlines.Add(new Run("  |  "){Foreground=Muted});first=false;var span=new Span{FontWeight=Str(cell,"t")=="th"?FontWeights.SemiBold:FontWeights.Normal};foreach(var c in Children(cell))AddInline(span.Inlines,c);p.Inlines.Add(span);}if(!first)dest.Add(p);return;}
        if(t=="p"||t=="li"||t=="h1"||t=="h2"||t=="h3"||t=="h4"||t=="h5"||t=="h6") {
            if(HasBlock(n)){AddNodes(dest,Children(n));return;}
            var p=Para();if(t.StartsWith("h")){p.FontWeight=FontWeights.SemiBold;p.FontSize=t=="h1"?21:t=="h2"?18:16;p.LineHeight=25;p.Margin=new Thickness(0,7,0,8);}
            foreach(var c in Children(n))AddInline(p.Inlines,c);if(p.Inlines.Count>0)dest.Add(p);return;
        }
        if(InlineTag(t)&&!HasBlock(n)){var p=Para();AddInline(p.Inlines,n);dest.Add(p);return;}
        AddNodes(dest,Children(n));
    }

    static string Enc(string s){return System.Security.SecurityElement.Escape(s??"");}
    static bool HasImageNode(Dictionary<string,object> n){return n!=null&&(Str(n,"t")=="img"||Children(n).Any(HasImageNode));}
    static bool RichNode(Dictionary<string,object> n){return n!=null&&(new[]{"icon","card","badge","table","pre"}.Contains(Str(n,"t"))||Children(n).Any(RichNode));}
    string HtmlNode(Dictionary<string,object> n){
        if(n==null)return "";string t=Str(n,"t"),v=Enc(Str(n,"v"));
        if(t=="#")return v;
        if(t=="icon"){string png=IconPng(n);if(png!="")return "<img style=\"vertical-align:middle\" width=\""+((int)Math.Max(6,Math.Min(96,Num(n,"w",18))))+"\" height=\""+((int)Math.Max(6,Math.Min(96,Num(n,"h",18))))+"\" src=\""+png+"\">";string svg=Str(n,"svg");if(svg.Length<=12000&&svg.StartsWith("<svg")&&!System.Text.RegularExpressions.Regex.IsMatch(svg,@"<\s*(script|foreignObject|use|image|a)\b|\bon\w+\s*=|\bhref\s*=|url\s*\(",System.Text.RegularExpressions.RegexOptions.IgnoreCase))return svg;return "";}
        if(t=="a")return "<a href=\"https://focusflow.invalid/link/"+Uri.EscapeDataString(Str(n,"l"))+"\">"+v+"</a>";
        if(t=="br"||t=="hr")return "<"+t+">";
        string cls=t=="card"?"card":t=="badge"?"badge "+(Str(n,"color")=="success"?"success":""):"";
        if(t=="row"){t="div";cls="ffrow";}if(t=="card")t="div";if(t=="badge")t="span";
        if(!new[]{"div","p","span","strong","b","em","i","u","s","del","code","pre","h1","h2","h3","h4","h5","h6","ul","ol","li","blockquote","small","table","thead","tbody","tfoot","tr","td","th"}.Contains(t))t="div";
        var css=new StringBuilder();foreach(var pair in new[]{new[]{"fg","color"},new[]{"bg","background-color"},new[]{"border","border-color"}}){string value=Str(n,pair[0]);if(System.Text.RegularExpressions.Regex.IsMatch(value,@"^rgba?\([\d., %]+\)$"))css.Append(pair[1]+":"+value+";");}
        object raw;if(n.TryGetValue("layout",out raw)){var layout=Obj(raw);if(layout!=null)foreach(var k in new[]{"display","flex-direction","align-items","justify-content","gap","padding","border-radius","border-width","border-style","font-size","font-weight","line-height","text-align","margin-top","margin-bottom","row-gap","column-gap","flex-wrap","white-space"}){string value=Str(layout,k);if(value.Length<80&&System.Text.RegularExpressions.Regex.IsMatch(value,@"^[a-zA-Z0-9 .,%()-]+$"))css.Append(k+":"+value+";");}}
        return "<"+t+" class=\""+cls+"\" style=\""+Enc(css.ToString())+"\">"+v+String.Concat(Children(n).Select(HtmlNode))+"</"+t+">";
    }
    // Stability first: one native renderer for live and historical messages.
    // A WebView per rich message caused expensive asynchronous navigations and
    // could hide the native text while the web surface was still blank.
    void PaintTurn(TurnView view,Dictionary<string,object> n){
        view.Body.Document=MakeDocument(n);
        view.Body.Visibility=Visibility.Visible;
    }
    void PaintWeb(TurnView view,Dictionary<string,object> n){
        view.Body.Visibility=Visibility.Visible;
    }
    static string RawNodeText(Dictionary<string,object> n){
        if(n==null)return "";
        if(Str(n,"t")=="br")return "\n";
        return Str(n,"v")+String.Concat(Children(n).Select(RawNodeText));
    }
    FlowDocument MakeDocument(Dictionary<string,object> n) {
        var doc=new FlowDocument{PagePadding=new Thickness(0),FontFamily=new FontFamily("Segoe UI"),FontSize=14,Foreground=White,LineHeight=21};
        try{if(n!=null)AddBlock(doc.Blocks,n);}
        catch(Exception){doc.Blocks.Clear();doc.Blocks.Add(new Paragraph(new Run(RawNodeText(n))));}
        if(doc.Blocks.Count==0)doc.Blocks.Add(new Paragraph(new Run("…")));
        return doc;
    }
    TurnView MakeTurn(string key,string role,string sig,Dictionary<string,object> root) {
        bool user=role=="user";
        var body=new RichTextBox{Document=MakeDocument(root),IsReadOnly=true,IsDocumentEnabled=true,IsReadOnlyCaretVisible=false,Background=Brushes.Transparent,BorderThickness=new Thickness(0),Padding=new Thickness(0),Foreground=White,VerticalScrollBarVisibility=ScrollBarVisibility.Disabled,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,VerticalContentAlignment=VerticalAlignment.Stretch,AcceptsTab=false};
        // Outer scroll viewer owns the wheel, even over selectable text.
        body.PreviewMouseWheel+=(s,e)=>{conversation.ScrollToVerticalOffset(conversation.VerticalOffset-e.Delta/3.0);e.Handled=true;};
        var stack=new StackPanel();var who=Text(user?T("Você"):"ChatGPT",11,Muted);who.FontWeight=FontWeights.SemiBold;who.Margin=new Thickness(0,0,0,7);if(role!="commentary")stack.Children.Add(who);stack.Children.Add(body);
        var frame=new Border{Child=stack,CornerRadius=new CornerRadius(user?17:0),Background=user?new SolidColorBrush(Color.FromArgb(235,35,35,35)):Brushes.Transparent,Padding=user?new Thickness(12,10,12,4):new Thickness(0,4,0,0),Margin=user?new Thickness(32,5,2,14):role=="commentary"?new Thickness(2,4,6,8):new Thickness(2,2,6,20)};
        var view=new TurnView{Key=key,Role=role,Signature=sig,Frame=frame,Body=body,Host=stack,Revealed=TextLength(root)}; PaintWeb(view,root); return view;
    }
    // Reveal only text actually received from the page. Historical messages stay fully rendered.
    static int TextLength(Dictionary<string,object> n) {
        if(n==null)return 0;
        int total=Str(n,"v").Length;
        foreach(Dictionary<string,object> child in Children(n)) {
            total += TextLength(child);
        }
        return total;
    }
    static Dictionary<string,object> PrefixTree(Dictionary<string,object> node,ref int remaining) {
        if(remaining<=0)return null;
        var copy=new Dictionary<string,object>(node);object raw;
        if(node.TryGetValue("v",out raw)&&raw is string){string value=(string)raw;int count=Math.Min(value.Length,remaining);if(count>0&&count<value.Length&&Char.IsHighSurrogate(value[count-1]))count--;if(count==0&&value.Length>0){remaining=0;return null;}copy["v"]=value.Substring(0,count);remaining-=count; if(Str(node,"t")=="a"&&count<value.Length){copy["t"]="#";copy.Remove("l");} }
        if(node.ContainsKey("c")){var list=new List<object>();foreach(var child in Children(node)){if(remaining<=0)break;var part=PrefixTree(child,ref remaining);if(part!=null)list.Add(part);}copy["c"]=list.ToArray();}
        return copy;
    }
    void PaintAnimated(TurnView view,bool finish) {
        if(view.Target==null)return;
        int total=TextLength(view.Target);
        if(finish||view.Revealed>=total){PaintTurn(view,view.Target);view.Revealed=total;view.Target=null;return;}
        int step=Math.Max(4,(int)Math.Ceiling((total-view.Revealed)/3.0));view.Revealed=Math.Min(total,view.Revealed+step);
        if(view.Revealed>=total){PaintTurn(view,view.Target);view.Target=null;return;}
        int budget=view.Revealed;var prefix=PrefixTree(view.Target,ref budget);if(prefix!=null)PaintTurn(view,prefix);
    }
    void AnimateTick(){
        if(closing)return;
        if(activity!="idle"&&DateTime.Now>=linkNoticeUntil) {
            status.Foreground=Muted;
            int dots=(int)((DateTime.UtcNow.Ticks/TimeSpan.TicksPerMillisecond/350)%3)+1;
            string caption=activity=="image"?ImageGenerationStatus(dots):(activity=="thinking"?T("Pensando"):T("Escrevendo"))+new string('.',dots);
            if(status.Text!=caption)status.Text=caption;
        }
        var v=displayed.FirstOrDefault(x=>x.Key==animatedKey);
        if(v==null||v.Target==null){if(activity=="idle"&&typingTimer!=null)typingTimer.Stop();return;}
        if(v.Body.IsKeyboardFocusWithin&&!v.Body.Selection.IsEmpty)return;
        bool finish=activity=="idle"||!conversation.IsVisible;
        double offset=conversation.VerticalOffset;
        PaintAnimated(v,finish);if(conversation.IsVisible){conversation.UpdateLayout();UpdateReadingSpace();conversation.ScrollToVerticalOffset(offset);}
    }
    Brush StartShimmer(){
        if(shimmerBrush==null){
            shimmerBrush=new LinearGradientBrush();
            shimmerBrush.StartPoint=new Point(0,0.5);shimmerBrush.EndPoint=new Point(1,0.5);
            shimmerBrush.GradientStops.Add(new GradientStop(Color.FromRgb(150,150,150),0));
            shimmerBrush.GradientStops.Add(new GradientStop(Color.FromRgb(150,150,150),.36));
            shimmerBrush.GradientStops.Add(new GradientStop(Color.FromRgb(245,245,245),.5));
            shimmerBrush.GradientStops.Add(new GradientStop(Color.FromRgb(150,150,150),.64));
            shimmerBrush.GradientStops.Add(new GradientStop(Color.FromRgb(150,150,150),1));
            shimmerTransform=new TranslateTransform(-1,0);
            shimmerBrush.RelativeTransform=shimmerTransform;
            var animation=new DoubleAnimation(-1,1,TimeSpan.FromMilliseconds(1150)){RepeatBehavior=RepeatBehavior.Forever};
            shimmerTransform.BeginAnimation(TranslateTransform.XProperty,animation);
        }
        return shimmerBrush;
    }
    void StopShimmer(){
        if(shimmerTransform!=null)shimmerTransform.BeginAnimation(TranslateTransform.XProperty,null);
        shimmerTransform=null;shimmerBrush=null;
    }
    string ActivityGlyph(string kind){
        switch(kind){case "file":return "ActivityFile";case "search":return "ActivitySearch";case "code":return "ActivityCode";case "image":return "Camera";default:return "ActivityPulse";}
    }
    static bool GenericActivity(string s){
        string t=(s??"").Trim().TrimEnd('.','…',':').Trim().ToLowerInvariant();
        return t==""||t=="comando executado"||t=="a executar comando"||t=="executando comando"||t=="command executed"||t=="running command"||t=="tool called"||t=="tool running"||t=="pensando"||t=="a pensar"||t=="thinking"||t=="escrevendo"||t=="respondendo"||t=="writing"||t=="o chatgpt está a responder"||t=="chatgpt is responding"||t=="processando";
    }
    void ToggleActivitySteps(){
        activityExpanded=!activityExpanded;RenderActivitySteps(true);
    }
    void RenderActivitySteps(bool force=false){
        if(activityStepsPanel==null)return;
        string sig=String.Join("\n",currentActivitySteps.Select(v=>v.Kind+"|"+v.Text));
        if(!force&&sig==activityStepsSignature)return;
        {
            activityStepsSignature=sig;activityStepsPanel.Children.Clear();
            foreach(var item in currentActivitySteps.Take(Math.Max(0,currentActivitySteps.Count-1))){
                var row=Cols(Auto,Star);row.Margin=new Thickness(10,3,0,3);
                var icon=DrawIcon(ActivityGlyph(item.Kind),Muted);Grid.SetColumn(icon,0);row.Children.Add(icon);
                var label=Text(item.Text,11,Muted);label.Margin=new Thickness(8,0,0,0);label.MaxHeight=38;label.TextTrimming=TextTrimming.CharacterEllipsis;label.ToolTip=item.Text;Grid.SetColumn(label,1);row.Children.Add(label);
                activityStepsPanel.Children.Add(row);
            }
        }
        bool more=currentActivitySteps.Count>1;
        activityToggle.Visibility=more?Visibility.Visible:Visibility.Collapsed;
        activityToggle.Content=DrawIcon(activityExpanded?"ChevronUp":"ChevronDown",Muted);
        activityToggle.ToolTip=activityExpanded?T("Ocultar etapas"):T("Mostrar etapas");
        activityStepsScroll.Visibility=activityExpanded&&more?Visibility.Visible:Visibility.Collapsed;
    }
    UIElement BuildActivityPanel(){
        activityPanel=new StackPanel{Margin=new Thickness(3,3,6,14),Visibility=Visibility.Collapsed};
        var header=Cols(Auto,Star,Auto);activityHeading=header;header.Margin=new Thickness(0,6,0,0);
        activityIconHost=new ContentControl{Width=18,Height=18,Margin=new Thickness(0,0,7,0),VerticalAlignment=VerticalAlignment.Center};
        Grid.SetColumn(activityIconHost,0);header.Children.Add(activityIconHost);
        activityDetail=Text("",12,Muted);activityDetail.TextWrapping=TextWrapping.Wrap;
        Grid.SetColumn(activityDetail,1);header.Children.Add(activityDetail);
        activityToggle=FlatButton(DrawIcon("ChevronDown",Muted),T("Mostrar etapas"),ToggleActivitySteps);activityToggle.Width=23;activityToggle.Height=22;activityToggle.Margin=new Thickness(4,0,0,0);
        Grid.SetColumn(activityToggle,2);header.Children.Add(activityToggle);
        activityPanel.Children.Add(header);
        activityStepsPanel=new StackPanel{Margin=new Thickness(6,2,0,0)};
        activityStepsScroll=new ScrollViewer{Content=activityStepsPanel,MaxHeight=135,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,Visibility=Visibility.Collapsed};
        activityPanel.Children.Add(activityStepsScroll);return activityPanel;
    }
    string ImageGenerationStatus(int dots=0){
        return imageGenerationPercent>=0?T("Gerando imagem · ")+imageGenerationPercent+"%":T("Gerando imagem")+(dots>0?new string('.',dots):"…");
    }
    void UpdateActivity(string mode,string detail,IEnumerable<Dictionary<string,object>> steps){
        if(mode!="thinking"&&mode!="writing"&&mode!="image")mode="idle";
        activity=mode;bool thinking=mode=="thinking",writing=mode=="writing",generating=mode=="image",activeMode=mode!="idle";
        Brush shine=activeMode?StartShimmer():Muted;
        if(!activeMode)StopShimmer();
        if(activeMode&&DateTime.Now>=linkNoticeUntil){status.Text=generating?ImageGenerationStatus():thinking?T("Pensando…"):T("Escrevendo…");status.Foreground=Muted;}
        if(activityDot!=null){bool active=activeMode;activityDot.Visibility=active?Visibility.Visible:Visibility.Collapsed;
            if(active&&activityDot.Tag==null){var pulse=new DoubleAnimation(.32,1,TimeSpan.FromMilliseconds(650)){AutoReverse=true,RepeatBehavior=RepeatBehavior.Forever};activityDot.BeginAnimation(OpacityProperty,pulse);activityDot.Tag=true;}
            else if(!active&&activityDot.Tag!=null){activityDot.BeginAnimation(OpacityProperty,null);activityDot.Opacity=1;activityDot.Tag=null;}}
        if(activityDetail!=null){
            var items=new List<ActivityItem>();
            if(steps!=null)foreach(var item in steps){string t=Str(item,"text");if(!GenericActivity(t)&&!items.Any(x=>x.Text==t))items.Add(new ActivityItem{Text=t,Kind=Str(item,"kind")});}
            string d=generating?ImageGenerationStatus():(detail??"").Trim();
            if(!GenericActivity(d)){
                var existing=items.FirstOrDefault(x=>x.Text==d);
                if(existing!=null){items.Remove(existing);items.Add(existing);}
                else items.Add(new ActivityItem{Text=d,Kind=generating?"image":"activity"});
            }
            currentActivitySteps=items.Skip(Math.Max(0,items.Count-10)).ToList();
            var newest=GenericActivity(d)?null:currentActivitySteps.LastOrDefault(x=>x.Text==d);
            // Old completed steps are never shown as a false current caption.
            bool showCurrent=newest!=null&&activeMode;
            activityPanel.Visibility=showCurrent?Visibility.Visible:Visibility.Collapsed;
            activityHeading.Visibility=showCurrent?Visibility.Visible:Visibility.Collapsed;
            if(showCurrent){activityDetail.Text=newest.Text;activityDetail.ToolTip=newest.Text;activityDetail.Foreground=shine;
                string iconSig=newest.Kind+"|"+mode;
                if(activityIconSignature!=iconSig){activityIconSignature=iconSig;activityIconHost.Content=DrawIcon(ActivityGlyph(newest.Kind),shine);}
                RenderActivitySteps();
            }else{
                activityExpanded=false;activityIconSignature="";activityStepsSignature="";
                activityDetail.Foreground=Muted;activityIconHost.Content=null;activityStepsPanel.Children.Clear();activityStepsScroll.Visibility=Visibility.Collapsed;
            }
        }
        if(mode=="idle")AnimateTick();else if(typingTimer!=null&&!typingTimer.IsEnabled)typingTimer.Start();
    }
    void PlaceActivityPanel(){
        if(messageStack==null||activityPanel==null)return;
        if(activity=="idle"||activityPanel.Visibility!=Visibility.Visible){if(messageStack.Children.Contains(activityPanel))messageStack.Children.Remove(activityPanel);return;}
        int lastUser=displayed.FindLastIndex(v=>v.Role=="user");
        int lastComment=displayed.FindLastIndex(v=>v.Role=="commentary");
        int pos=Math.Max(lastUser,lastComment)+1;
        // Insert after the current prompt and its public progress messages,
        // before the answer, as part of the scrolling conversation itself.
        int old=messageStack.Children.IndexOf(activityPanel);
        if(old==pos)return;
        if(old>=0)messageStack.Children.RemoveAt(old);
        messageStack.Children.Insert(Math.Min(pos,messageStack.Children.Count),activityPanel);
    }
    double TopOf(TurnView t) { try{return t.Frame.TranslatePoint(new Point(0,0),conversation).Y;}catch{return 0;} }
    void UpdateReadingSpace() {
        // Do not create a viewport-sized empty area after the last message.
        // It can become the scroll anchor when the DOM temporarily changes.
        if(readingSpace!=null&&readingSpace.Height!=0)readingSpace.Height=0;
    }
    void EnsureConversationVisible(){
        if(conversation==null||!conversation.IsVisible||conversation.ViewportHeight<=0||displayed.Count==0)return;
        var measured=displayed.Where(t=>t.Frame.ActualHeight>2).ToList();
        if(measured.Count==0)return;
        if(measured.Any(t=>TopOf(t)+t.Frame.ActualHeight>3&&TopOf(t)<conversation.ViewportHeight-3))return;
        var last=measured.Last();
        conversation.ScrollToVerticalOffset(Math.Max(0,conversation.VerticalOffset+TopOf(last)-3));
    }
    void ApplyPendingAnchor() {
        if(pendingAnchor==""||!conversation.IsVisible||conversation.ViewportHeight<=0)return;
        var t=displayed.FirstOrDefault(x=>x.Key==pendingAnchor);if(t==null){pendingAnchor="";return;}
        conversation.UpdateLayout();
        double top=TopOf(t);
        if(t.Role=="assistant"&&activityPanel!=null&&activityPanel.Visibility==Visibility.Visible&&messageStack.Children.IndexOf(activityPanel)==messageStack.Children.IndexOf(t.Frame)-1){
            try{top=activityPanel.TranslatePoint(new Point(0,0),conversation).Y;}catch{}
        }
        conversation.ScrollToVerticalOffset(Math.Max(0,conversation.VerticalOffset+top-3));pendingAnchor="";
    }
    static int CountIcons(Dictionary<string,object> n){if(n==null)return 0;int count=Str(n,"t")=="icon"?1:0;foreach(var child in Children(n))count+=CountIcons(child);return count;}
    string lastIconReport="";
    void UpdateConversation(Dictionary<string,object> m,bool changedRoute) {
        object history; m.TryGetValue("turns",out history);
        if(!changedRoute&&history!=null&&Object.ReferenceEquals(history,renderedHistory)&&pendingEchoText==""){
            if(activity=="idle")foreach(var v in displayed.Where(x=>x.Target!=null))PaintAnimated(v,true);
            PlaceActivityPanel();if(conversation.IsVisible){UpdateReadingSpace();EnsureConversationVisible();}return;
        }
        var turns=Arr(m,"turns").OfType<Dictionary<string,object>>().Where(t=>Str(t,"key")!=""&&Obj(t.ContainsKey("root")?t["root"]:null)!=null).GroupBy(t=>Str(t,"key")).Select(g=>g.Last()).ToList();
        try{object stats; m.TryGetValue("iconStats",out stats);string report="Chrome: "+Serializer().Serialize(stats)+Environment.NewLine+"Windows recebeu: "+turns.Sum(t=>(int)CountIcons(Obj(t["root"])));if(report!=lastIconReport){lastIconReport=report;File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"icon-status.txt"),report);}}catch{}
        // Keep the latest browser snapshot separate from the provisional local bubble.
        if(changedRoute){animatedKey="";displayed.Clear();messageStack.Children.Clear();lastAssistantKey="";pendingAnchor="";followNext=false;lastAnswers="";ClearPendingEcho();lastServerTurns.Clear();confirmedPromptText.Clear();}
        // Empty captures on the same route are transient; preserve the last displayed history.
        if(!changedRoute&&turns.Count==0&&lastServerTurns.Count>0)turns=lastServerTurns.ToList();
        // Keep one accepted user bubble, even if a fallback DOM wrapper temporarily includes progress text.
        if(pendingEchoText!="") {
            string normalized=NormalizeText(pendingEchoText);
            var confirmed=turns.FirstOrDefault(t=>Str(t,"role")=="user"&&!echoBaseline.Contains(Str(t,"key"))&&(NormalizeText(NodeText(Obj(t["root"])))==normalized || (Bool(t,"provisional")&&NormalizeText(NodeText(Obj(t["root"]))).StartsWith(normalized+" ",StringComparison.Ordinal))));
            if(confirmed!=null){if(Bool(confirmed,"provisional"))confirmedPromptText[Str(confirmed,"key")]=pendingEchoText;if(pendingAnchor==pendingEchoKey)pendingAnchor=Str(confirmed,"key");ClearPendingEcho();}
            else {
                var echo=new Dictionary<string,object>{{"key",pendingEchoKey},{"role","user"},{"root",TextRoot(pendingEchoText)}};
                int pos=turns.FindIndex(t=>(Str(t,"role")=="assistant"||Str(t,"role")=="commentary")&&!echoBaseline.Contains(Str(t,"key")));
                if(pos<0)turns.Add(echo);else turns.Insert(pos,echo);
            }
        }
        for(int j=0;j<turns.Count;j++) {
            var turn=turns[j];string key=Str(turn,"key"),original;
            if(!confirmedPromptText.TryGetValue(key,out original))continue;
            if(!Bool(turn,"provisional")){confirmedPromptText.Remove(key);continue;}
            var clean=new Dictionary<string,object>(turn);clean["root"]=TextRoot(original);turns[j]=clean;
        }
        lastServerTurns=turns.Where(t=>Str(t,"key")!=pendingEchoKey&& !Str(t,"key").StartsWith("local-user-",StringComparison.Ordinal)).ToList();
        var currentKeys=new HashSet<string>(lastServerTurns.Select(t=>Str(t,"key")));
        foreach(string key in confirmedPromptText.Keys.ToArray())if(!currentKeys.Contains(key))confirmedPromptText.Remove(key);
        string sig=Serializer().Serialize(turns);if(sig==lastAnswers){
            if(activity=="idle")foreach(var v in displayed.Where(x=>x.Target!=null))PaintAnimated(v,true);
            PlaceActivityPanel();return;
        }lastAnswers=sig;
        bool initial=displayed.Count==0;
        double oldOffset=conversation.VerticalOffset;
        var anchor=displayed.FirstOrDefault(x=>TopOf(x)+x.Frame.ActualHeight>4);double anchorY=anchor==null?0:TopOf(anchor);
        bool atEnd=conversation.ScrollableHeight-oldOffset<60 || (displayed.Count>0 && TopOf(displayed.Last())+displayed.Last().Frame.ActualHeight<=conversation.ViewportHeight+60);
        var old=displayed.ToDictionary(x=>x.Key);var next=new List<TurnView>();
        var current=turns.LastOrDefault();string streamKey=activity!="idle"?receivedStreamKey:"";
        if(streamKey==""&&activity=="writing"&&current!=null&&(Str(current,"role")=="assistant"||Str(current,"role")=="commentary"))streamKey=Str(current,"key");
        animatedKey=streamKey;
        foreach(var t in turns){
            string key=Str(t,"key"),role=Str(t,"role");var node=Obj(t["root"]);string content=Serializer().Serialize(node);TurnView v;
            // Browser snapshots are already streaming. Paint received text now;
            // do not replay it through another artificial reveal animation.
            bool animate=false;
            if(old.TryGetValue(key,out v)&&v.Role==role){
                if(v.Signature!=content){v.Signature=content;if(animate&&TextLength(node)>v.Revealed){v.Target=node;PaintAnimated(v,false);}else{v.Target=null;v.Revealed=TextLength(node);PaintTurn(v,node);}}
                else if(!animate&&v.Target!=null)PaintAnimated(v,true);
            }else{
                if(animate){v=MakeTurn(key,role,content,TextRoot(""));v.Target=node;v.Revealed=0;PaintAnimated(v,false);}else v=MakeTurn(key,role,content,node);
            }
            next.Add(v);
        }
        // Keep unchanged controls (including text selection) rather than rebuilding all messages each tick.
        for(int i=messageStack.Children.Count-1;i>=0;i--)if(!next.Any(v=>v.Frame==messageStack.Children[i]))messageStack.Children.RemoveAt(i);
        for(int i=0;i<next.Count;i++){var frame=next[i].Frame;if(i<messageStack.Children.Count&&messageStack.Children[i]==frame)continue;if(messageStack.Children.Contains(frame))messageStack.Children.Remove(frame);messageStack.Children.Insert(i,frame);}
        displayed.Clear();displayed.AddRange(next);
        if(next.Count==0){if(activity=="idle")messageStack.Children.Add(Text(T("As mensagens aparecem aqui."),13,Muted));PlaceActivityPanel();lastAssistantKey="";return;}
        if(!messageStack.Children.Contains(readingSpace))messageStack.Children.Add(readingSpace);
        PlaceActivityPanel();
        var newest=next.LastOrDefault(x=>x.Role=="assistant");bool newAnswer=newest!=null&&newest.Key!=lastAssistantKey;bool lastUser=next.Last().Role=="user";
        if(initial){
            var latestPrompt=next.LastOrDefault(v=>v.Role=="user");
            pendingAnchor=(activity!="idle"&&latestPrompt!=null?latestPrompt:(lastUser?next.Last():(newest??next.Last()))).Key;followNext=lastUser||activity!="idle"&&latestPrompt!=null;
        }
        else if(newAnswer&&(followNext||atEnd)){pendingAnchor=newest.Key;followNext=false;}
        else if(lastUser&&atEnd){pendingAnchor=next.Last().Key;followNext=true;}
        if(newest!=null)lastAssistantKey=newest.Key;
        if(conversation.IsVisible){conversation.UpdateLayout();UpdateReadingSpace();conversation.UpdateLayout();if(pendingAnchor!="")ApplyPendingAnchor();else if(anchor!=null&&next.Any(v=>v.Key==anchor.Key)){var same=next.First(v=>v.Key==anchor.Key);conversation.ScrollToVerticalOffset(Math.Max(0,conversation.VerticalOffset+TopOf(same)-anchorY));}else conversation.ScrollToVerticalOffset(oldOffset);EnsureConversationVisible();}
    }

    string GeometryFile(){return Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"window-layout.json");}
    static bool Finite(double n){return !Double.IsNaN(n)&&!Double.IsInfinity(n);}
    static double Num(Dictionary<string,object> d,string k,double fallback){object v;try{return d.TryGetValue(k,out v)?Convert.ToDouble(v,System.Globalization.CultureInfo.InvariantCulture):fallback;}catch{return fallback;}}
    static Rect VisibleBounds(Rect r){
        var area=new Rect(SystemParameters.VirtualScreenLeft,SystemParameters.VirtualScreenTop,SystemParameters.VirtualScreenWidth,SystemParameters.VirtualScreenHeight);
        var intersection=Rect.Intersect(r,area);
        if(intersection.IsEmpty||intersection.Width<Math.Min(r.Width,area.Width)*0.8||intersection.Height<Math.Min(r.Height,area.Height)*0.8){var w=SystemParameters.WorkArea;return new Rect(w.Left+Math.Max(0,(w.Width-r.Width)/2),w.Top+Math.Max(0,(w.Height-r.Height)/2),Math.Min(r.Width,w.Width),Math.Min(r.Height,w.Height));}
        return r;
    }
    void LoadGeometry(){
        try{var d=Serializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(GeometryFile()));double x=Num(d,"left",Double.NaN),y=Num(d,"top",Double.NaN),w=Num(d,"width",440),h=Num(d,"height",670);
            if(Finite(x)&&Finite(y)&&Finite(w)&&Finite(h)&&w>=MinWidth&&h>=MinHeight&&w<10000&&h<10000){var r=VisibleBounds(new Rect(x,y,w,h));savedBounds=r;WindowStartupLocation=WindowStartupLocation.Manual;Left=r.Left;Top=r.Top;Width=Math.Max(MinWidth,r.Width);Height=Math.Max(MinHeight,r.Height);}
            double bx=Num(d,"bubbleLeft",Double.NaN),by=Num(d,"bubbleTop",Double.NaN);if(Finite(bx)&&Finite(by)){var b=VisibleBounds(new Rect(bx,by,62,62));bubblePosition=new Point(b.Left,b.Top);}
        }catch{}
    }
    void CaptureGeometry(){if(!geometryReady||closing||switchingWindow||WindowState!=WindowState.Normal||!IsVisible||!Finite(Left)||!Finite(Top)||!Finite(Width)||!Finite(Height))return;savedBounds=new Rect(Left,Top,Width,Height);ScheduleGeometrySave();}
    void ScheduleGeometrySave(){if(positionTimer==null||closing)return;positionTimer.Stop();positionTimer.Start();}
    void SaveGeometry(){
        try{var d=new Dictionary<string,object>();if(savedBounds.HasValue){var r=savedBounds.Value;d["left"]=r.Left;d["top"]=r.Top;d["width"]=r.Width;d["height"]=r.Height;}if(bubblePosition.HasValue){d["bubbleLeft"]=bubblePosition.Value.X;d["bubbleTop"]=bubblePosition.Value.Y;}
            if(d.Count==0)return;string path=GeometryFile();Directory.CreateDirectory(Path.GetDirectoryName(path));string tmp=path+".tmp";File.WriteAllText(tmp,Serializer().Serialize(d));if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
        }catch{}
    }
    public FloatingChat() {
        Title = "FloatingChat 0.4.53";
        Width = 440; Height = 670; MinWidth = 320; MinHeight = 370; UseLayoutRounding=true;
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowInTaskbar = false; WindowState = WindowState.Normal; WindowStartupLocation = WindowStartupLocation.CenterScreen;
        FontFamily = new FontFamily("Segoe UI");
        LoadGeometry();
        chatIcon=LoadChatIcon(); if(chatIcon!=null)base.Icon=chatIcon;

        Resources.Add(typeof(ScrollBar), XamlReader.Parse(@"<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='{x:Type ScrollBar}'><Setter Property='Width' Value='8'/><Setter Property='Background' Value='Transparent'/><Setter Property='Template'><Setter.Value><ControlTemplate TargetType='{x:Type ScrollBar}'><Grid Background='Transparent'><Track x:Name='PART_Track' IsDirectionReversed='True' Minimum='{TemplateBinding Minimum}' Maximum='{TemplateBinding Maximum}' Value='{Binding Value, RelativeSource={RelativeSource TemplatedParent}, Mode=TwoWay}' ViewportSize='{TemplateBinding ViewportSize}' Orientation='{TemplateBinding Orientation}'><Track.DecreaseRepeatButton><RepeatButton Command='{x:Static ScrollBar.PageUpCommand}' Opacity='0' Focusable='False'/></Track.DecreaseRepeatButton><Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType='{x:Type Thumb}'><Border Background='#555555' CornerRadius='3' Margin='1,0'/></ControlTemplate></Thumb.Template></Thumb></Track.Thumb><Track.IncreaseRepeatButton><RepeatButton Command='{x:Static ScrollBar.PageDownCommand}' Opacity='0' Focusable='False'/></Track.IncreaseRepeatButton></Track></Grid></ControlTemplate></Setter.Value></Setter></Style>"));
        var root = Rows(Star);
        Content = root;
        var shell = new Border {
            CornerRadius = new CornerRadius(28), BorderBrush = BorderSoft, BorderThickness = new Thickness(1),
            Padding = new Thickness(10, 8, 10, 10), Background = new SolidColorBrush(Color.FromArgb(242, 10, 10, 10)), SnapsToDevicePixels = true
        };
        Row(root, shell, 0);
        BuildResizeHandles(root);
        var layout = Rows(Auto, Star);
        shell.Child = layout;

        var top = Cols(Star, Auto);
        top.Margin = new Thickness(2, 0, 0, 8);
        var handle = new StackPanel { Orientation = Orientation.Horizontal, Background = Brushes.Transparent, VerticalAlignment = VerticalAlignment.Center };
        var menuTrigger=Text("⋯", 20, Muted);menuTrigger.Cursor=Cursors.Hand;menuTrigger.ToolTip=T("Configurações / Settings");handle.Children.Add(menuTrigger);
        status = Text(T("Conectando…"), 12, Muted);
        status.Margin = new Thickness(8, 0, 0, 0);
        status.TextWrapping=TextWrapping.NoWrap;status.TextTrimming=TextTrimming.CharacterEllipsis;
        status.MaxWidth=Math.Max(80,Width-155);
        SizeChanged+=(s,e)=>status.MaxWidth=Math.Max(80,ActualWidth-155);
        activityDot=new System.Windows.Shapes.Ellipse{Width=8,Height=8,Fill=Solid(85,157,255),Margin=new Thickness(8,0,0,0),VerticalAlignment=VerticalAlignment.Center,Visibility=Visibility.Collapsed};
        handle.Children.Add(activityDot);handle.Children.Add(status);
        var syncMenu=new ContextMenu{Background=Solid(29,29,29),Foreground=White};
        var syncItem=new MenuItem{Header=T("Copiar diagnóstico da sincronização"),Foreground=White};
        syncItem.Click+=(s,e)=>RequestLiveDiagnostics();syncMenu.Items.Add(syncItem);handle.ContextMenu=syncMenu;
        menuTrigger.MouseLeftButtonDown+=(s,e)=>{e.Handled=true;syncMenu.PlacementTarget=menuTrigger;syncMenu.Placement=PlacementMode.Bottom;syncMenu.IsOpen=true;};

        dragHandle=handle;
        handle.MouseLeftButtonDown += (s, e) => { if (!pinned && e.ButtonState == MouseButtonState.Pressed) try { DragMove(); } catch {} };
        Grid.SetColumn(handle, 0); top.Children.Add(handle);
        var actions = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        pinButton = CircleButton("Pin", T("Sempre no topo"), () => { pinned=!pinned; UpdatePin(); }, false, 32);
        actions.Children.Add(pinButton); UpdatePin();
        SourceInitialized += (a,b) => UpdatePin();
        Loaded += (a,b) => { UpdatePin(); ReassertPin(); };
        Activated += (a,b) => ReassertPin();
        Deactivated += (a,b) => Dispatcher.BeginInvoke(new Action(ReassertPin));
        pinTimer=new DispatcherTimer(DispatcherPriority.Normal) {Interval=TimeSpan.FromMilliseconds(300)};pinTimer.Tick+=(a,b)=>ReassertPin();pinTimer.Start();
        actions.Children.Add(CircleButton("—", T("Minimizar"), () => MinimizeChat(), false, 32));
        actions.Children.Add(CircleButton("×", T("Fechar"), () => Close(), false, 32));
        Grid.SetColumn(actions, 1); top.Children.Add(actions);
        Row(layout, top, 0);
        BuildActivityPanel();

        var middle = new Grid(); Row(layout, middle, 1);

        chat = Rows(Star, Auto, Auto);
        middle.Children.Add(chat);
        Row(chat, ReadOnlyViewer(), 0);
        Row(chat, BuildDownloadPanel(), 1);

        var composer = RoundPanel(26, Composer, Solid(58,58,58), new Thickness(8, 8, 8, 7));
        composer.Margin = new Thickness(0, 8, 0, 0);
        var composerGrid = Rows(Auto, Auto, Auto);
        previews = new WrapPanel { Margin=new Thickness(4,0,4,4), Visibility=Visibility.Collapsed };
        Row(composerGrid, previews, 0);
        composer.Child = composerGrid;
        var inputGrid = new Grid();
        draft = Editor(46, 128);
        draft.ToolTip = T("Pergunte alguma coisa");
        inputGrid.Children.Add(draft);
        var hint = Text(T("Pergunte alguma coisa"), 13, Muted);
        hint.IsHitTestVisible = false;
        hint.Margin = new Thickness(12, 8, 0, 0);
        hint.VerticalAlignment = VerticalAlignment.Top;
        inputGrid.Children.Add(hint);
        draft.TextChanged += (s, e) => { hint.Visibility = String.IsNullOrWhiteSpace(draft.Text) ? Visibility.Visible : Visibility.Collapsed; Buttons(); };
        draft.PreviewKeyDown += (s, e) => { if (e.Key == Key.Enter && (Keyboard.Modifiers & ModifierKeys.Shift) == 0) { e.Handled = true; if (send.IsEnabled) Issue("send", draft, null); } };
        draft.PreviewKeyDown += (a,e) => { if(e.Key==Key.V && (Keyboard.Modifiers & ModifierKeys.Control)!=0 && String.IsNullOrEmpty(pendingId) && !canReviewImages && PasteImages()) e.Handled=true; };
        Row(composerGrid, inputGrid, 1);
        var actionBar = Cols(Star, Auto);
        imageState = Text("", 11, Muted); imageState.Margin = new Thickness(6, 0, 0, 0);
        Grid.SetColumn(imageState, 0); actionBar.Children.Add(imageState);
        var buttonsBar = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        attach = CircleButton("Camera", T("Capturar tela e anexar · botão direito para escolher imagens"), () => CaptureScreen(), false, 34);
        var attachMenu=new ContextMenu();
        var chooseImages=new MenuItem{Header=T("Selecionar imagens do computador…")};
        chooseImages.Click+=(s,e)=>PickImages();attachMenu.Items.Add(chooseImages);attach.ContextMenu=attachMenu;
        plus = CircleButton("+", T("Guardar para depois"), () => { if (staged.Count==0 && !String.IsNullOrWhiteSpace(draft.Text)) Issue("add", draft, null); ShowTasks(true); }, false, 34);
        send = CircleButton("↑", T("Enviar"), () => Issue("send", draft, null), true, 34);
        buttonsBar.Children.Add(attach); buttonsBar.Children.Add(plus); buttonsBar.Children.Add(send);
        Grid.SetColumn(buttonsBar, 1); actionBar.Children.Add(buttonsBar);
        Row(composerGrid, actionBar, 2);
        Row(chat, composer, 2);

        tasks = Rows(Auto, Star, Auto, Auto, Auto); tasks.Visibility = Visibility.Collapsed; middle.Children.Add(tasks);
        var qh = Cols(Auto, Star); qh.Margin = new Thickness(0, 4, 0, 6);
        var back = CircleButton("‹", T("Voltar ao chat"), () => ShowTasks(false), false, 32); Grid.SetColumn(back, 0); qh.Children.Add(back);
        qstatus = Text(T("Tarefas"), 16, White, FontWeights.SemiBold); qstatus.Margin = new Thickness(8, 0, 0, 0); Grid.SetColumn(qstatus, 1); qh.Children.Add(qstatus); Row(tasks, qh, 0);
        jobs = new ListBox { Background = Brushes.Transparent, Foreground = White, BorderThickness = new Thickness(0), Margin = new Thickness(0, 0, 0, 6) };
        ScrollViewer.SetHorizontalScrollBarVisibility(jobs, ScrollBarVisibility.Disabled);
        jobs.SelectionChanged += (s, e) => { if (!updating) { var item = jobs.SelectedItem as ListBoxItem; selected = item == null ? "" : (string)item.Tag; } };
        Row(tasks, jobs, 1);
        var editBar = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 0, 0, 8) };
        editBar.Children.Add(CircleButton("Ed", T("Editar"), () => { var q = Selected(); if (q == null || Str(q, "status") != "pending") return; qdraft.Text = Str(q, "text"); qdraft.Tag = Str(q, "id"); qdraft.Focus(); }, false, 34));
        editBar.Children.Add(CircleButton("↑", T("Subir"), () => Issue("up", null, selected), false, 34));
        editBar.Children.Add(CircleButton("↓", T("Descer"), () => Issue("down", null, selected), false, 34));
        editBar.Children.Add(CircleButton("×", T("Excluir"), () => Issue("delete", null, selected), false, 34));
        editBar.Children.Add(CircleButton("Rev", T("Revisar"), () => { var q = Selected(); if (q == null || Str(q, "status") != "review") return; var r = MessageBox.Show(this, T("Confira a mensagem na aba original. Sim: já enviada. Não: recolocar na fila. Cancelar: não alterar."), T("Revisar envio"), MessageBoxButton.YesNoCancel); if (r != MessageBoxResult.Cancel) Issue(r == MessageBoxResult.Yes ? "reviewDone" : "reviewRetry", null, selected); }, false, 34));
        Row(tasks, editBar, 2);
        var qbox = RoundPanel(18, Composer, Solid(58,58,58), new Thickness(6));
        qdraft = Editor(72, 160); qdraft.ToolTip = T("Próxima tarefa"); qbox.Child = qdraft; Row(tasks, qbox, 3);
        qdraft.PreviewKeyDown += (s, e) => { if (e.Key == Key.Enter && (Keyboard.Modifiers & ModifierKeys.Shift) == 0) { e.Handled = true; string id = qdraft.Tag as string; Issue(String.IsNullOrEmpty(id) ? "add" : "edit", qdraft, id); } };

        var footer = new StackPanel { Margin = new Thickness(0, 8, 0, 0) };
        var taskActions = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Right };
        start = CircleButton("▶", T("Iniciar fila"), () => Issue("start", null, null), false, 34);
        pause = CircleButton("Ⅱ", T("Pausar fila"), () => Issue("pause", null, null), false, 34);
        taskActions.Children.Add(start); taskActions.Children.Add(pause);
        taskActions.Children.Add(CircleButton("OK", T("Adicionar ou salvar edição"), () => { string id = qdraft.Tag as string; Issue(String.IsNullOrEmpty(id) ? "add" : "edit", qdraft, id); }, false, 34));
        taskActions.Children.Add(CircleButton("Clr", T("Cancelar edição"), () => { qdraft.Clear(); qdraft.Tag = null; }, false, 34));
        footer.Children.Add(taskActions);
        var settings = RoundPanel(16, new SolidColorBrush(Color.FromArgb(140, 18, 18, 18)), Solid(45,45,45), new Thickness(10, 8, 10, 8)); settings.Margin = new Thickness(0, 8, 0, 0);
        var sgrid = Cols(Star, Auto, Auto);
        var stackL = new StackPanel { Orientation = Orientation.Vertical };
        stackL.Children.Add(Text(T("Intervalo"), 12, Muted));
        delayBox = new TextBox { Text = "30", Width = 52, Background = Black, Foreground = White, BorderBrush = Solid(58,58,58), Margin = new Thickness(0, 4, 0, 0), Padding = new Thickness(6, 3, 6, 3) };
        stackL.Children.Add(delayBox); Grid.SetColumn(stackL, 0); sgrid.Children.Add(stackL);
        files = new CheckBox { Content = new TextBlock{Text=T("Pausar se vier anexo"),TextWrapping=TextWrapping.Wrap}, MaxWidth=145, Foreground = Muted, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(14, 0, 10, 0) };
        Grid.SetColumn(files, 1); sgrid.Children.Add(files);
        var apply = CircleButton("✓", T("Aplicar opções"), () => Issue("settings", null, null), false, 34); Grid.SetColumn(apply, 2); sgrid.Children.Add(apply);
        settings.Child = sgrid; footer.Children.Add(settings);
        Row(tasks, footer, 4);

        Buttons();
        typingTimer=new DispatcherTimer(DispatcherPriority.Background){Interval=TimeSpan.FromMilliseconds(100)};typingTimer.Tick+=(a,b)=>AnimateTick();
        positionTimer=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(450)};positionTimer.Tick+=(a,b)=>{positionTimer.Stop();SaveGeometry();};
        LocationChanged+=(a,b)=>CaptureGeometry();SizeChanged+=(a,b)=>CaptureGeometry();geometryReady=true;
        InitTray();
        Loaded += (a,b) => { if(startHandled)return;startHandled=true; Dispatcher.BeginInvoke(new Action(MinimizeChat),DispatcherPriority.Normal); InitTaskbar(); try{Write(new Dictionary<string,object>{{"type","nativeReady"},{"language",FFText.Language},{"version","0.4.53"}});}catch{} };
        StateChanged += (a,b) => { if(closing||switchingWindow||!startHandled||!overlayEnabled)return; if(WindowState==WindowState.Minimized)MinimizeChat(); else if(bubble!=null&&bubble.IsVisible)RestoreChat(); };
        Closing += (a,b) => { CaptureGeometry();SaveGeometry();closing=true;if(imageViewer!=null){imageViewer.Close();imageViewer=null;}StopShimmer();if(typingTimer!=null)typingTimer.Stop();if(positionTimer!=null)positionTimer.Stop(); if(pinTimer!=null)pinTimer.Stop(); if(!connectionEnded)try{Write(new Dictionary<string,object>{{"type","closed"},{"reason",closeReason}});}catch{} if(bubble!=null){bubble.Close();bubble=null;} if(taskbarWindow!=null){taskbarWindow.Close();taskbarWindow=null;} };
        Closed += (s, e) => { if(tray!=null){tray.Visible=false;tray.Dispose();} Environment.Exit(0); };
        var thread = new Thread(ReadLoop) { IsBackground = true };
        thread.Start();
    }

    void RequestLanguage(string choice) {
        if(choice!="en"&&choice!="pt-BR")return;
        if(choice==FFText.Language)return;
        try{FFText.Save(choice);}catch{}
        // Do not discard unsent drafts, screenshots, active generation or queued work.
        bool safe=ready&&!busy&&!running&&!capturingScreen&&pendingId==""&&pendingEchoKey==""&&
            String.IsNullOrWhiteSpace(draft.Text)&&String.IsNullOrWhiteSpace(qdraft.Text)&&staged.Count==0&&
            !canReviewImages&&linkRequests.Count==0&&deleteRequests.Count==0;
        if(!safe)return; // preference will apply on next opening
        closeReason="language";Close();
    }
    void ApplyOverlayEnabled(bool enabled) {
        if(closing||overlayEnabled==enabled)return;
        if(!enabled){CaptureGeometry();SaveGeometry();}
        overlayEnabled=enabled;
        if(!enabled){
            switchingWindow=true;
            try{
                if(imageViewer!=null){imageViewer.Close();imageViewer=null;}
                if(bubble!=null)bubble.Hide();
                Hide();
                if(taskbarWindow!=null)taskbarWindow.Hide();
                if(tray!=null)tray.Visible=false;
            }finally{switchingWindow=false;}
        }else{
            if(tray!=null)tray.Visible=true;
            if(taskbarWindow!=null&&!taskbarWindow.IsVisible){taskbarWindow.WindowState=WindowState.Minimized;taskbarWindow.Show();}
            RestoreChat();
        }
    }

    void InitTray() {
        try {
            tray=new System.Windows.Forms.NotifyIcon { Icon=System.Drawing.Icon.ExtractAssociatedIcon(System.Reflection.Assembly.GetExecutingAssembly().Location), Text="FloatingChat", Visible=true };
            var menu=new System.Windows.Forms.ContextMenuStrip();
            menu.Items.Add(T("Mostrar / recolher chat"),null,(s,e)=>Dispatcher.BeginInvoke(new Action(ToggleChat)));
            menu.Items.Add(T("Fechar chat"),null,(s,e)=>Dispatcher.BeginInvoke(new Action(Close)));
            tray.ContextMenuStrip=menu; tray.MouseClick+=(s,e)=>{if(e.Button==System.Windows.Forms.MouseButtons.Left)Dispatcher.BeginInvoke(new Action(ToggleChat));};
        }catch{if(tray!=null){tray.Dispose();tray=null;}}
    }
    // A small separate top-level window, not owned by the hidden chat window.
    static ImageSource LoadChatIcon() {
        try { using(var icon=System.Drawing.Icon.ExtractAssociatedIcon(System.Reflection.Assembly.GetExecutingAssembly().Location)) {
            var image=Imaging.CreateBitmapSourceFromHIcon(icon.Handle,Int32Rect.Empty,BitmapSizeOptions.FromEmptyOptions());image.Freeze();return image;
        }} catch {return null;}
    }
    void InitTaskbar() {
        if(taskbarWindow!=null||closing)return;
        // A separate minimized taskbar window turns each restore into a toggle, even when the chat is topmost but not focused.
        var proxy=new Window {Title="FloatingChat",Width=220,Height=100,ShowInTaskbar=true,ShowActivated=false,WindowState=WindowState.Minimized,WindowStyle=WindowStyle.SingleBorderWindow,ResizeMode=ResizeMode.CanMinimize,Background=Black,Icon=chatIcon};
        proxy.Content=new TextBlock{Text="FloatingChat",Foreground=White,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
        taskbarWindow=proxy;
        proxy.StateChanged+=(a,e)=>{
            if(closing||taskbarSwitching||!overlayEnabled||proxy.WindowState==WindowState.Minimized)return;
            taskbarSwitching=true;
            Dispatcher.BeginInvoke(new Action(()=>{
                try{if(closing)return;proxy.WindowState=WindowState.Minimized;ToggleChat();}
                finally{taskbarSwitching=false;}
            }),DispatcherPriority.Normal);
        };
        proxy.Closing+=(a,e)=>{if(!closing){e.Cancel=true;Dispatcher.BeginInvoke(new Action(Close));}};
        proxy.Show();
    }
    void ToggleChat(){
        if(closing||switchingWindow||capturingScreen||!overlayEnabled)return;
        if(IsVisible&&WindowState==WindowState.Normal&&(bubble==null||!bubble.IsVisible))MinimizeChat();else RestoreChat();
    }
    UIElement ChatMark() {
        var canvas=new Canvas{Width=44,Height=44,IsHitTestVisible=false};
        var shape=new System.Windows.Shapes.Path{Data=Geometry.Parse("M12 3 L32 3 Q41 3 41 12 L41 25 Q41 34 32 34 L20 34 L9 42 L9 33 Q3 30 3 24 L3 12 Q3 3 12 3 Z"),Fill=new LinearGradientBrush(Color.FromRgb(117,183,255),Color.FromRgb(49,89,221),45)};canvas.Children.Add(shape);
        for(int i=0;i<3;i++){var dot=new System.Windows.Shapes.Ellipse{Width=5,Height=5,Fill=White};Canvas.SetLeft(dot,10.5+i*9);Canvas.SetTop(dot,15.5);canvas.Children.Add(dot);}return canvas;
    }
    void CreateBubble() {
        if(bubble!=null)return;
        var w=new Window { Title="FloatingChat",Width=62,Height=62,WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,AllowsTransparency=true,Background=Brushes.Transparent,ShowInTaskbar=false,ShowActivated=false,Topmost=true,WindowStartupLocation=WindowStartupLocation.Manual };
        var face=new Border { CornerRadius=new CornerRadius(31),Background=Solid(18,18,18),BorderBrush=Solid(80,80,80),BorderThickness=new Thickness(1),Cursor=Cursors.Hand,ToolTip=T("Abrir chat · arraste para mover") };
        var center=new Grid();center.Children.Add(ChatMark());center.HorizontalAlignment=HorizontalAlignment.Center;center.VerticalAlignment=VerticalAlignment.Center;face.Child=center;w.Content=face;
        if(!bubblePosition.HasValue){var wa=SystemParameters.WorkArea; bubblePosition=new Point(wa.Right-82,wa.Bottom-82);}
        w.Left=bubblePosition.Value.X;w.Top=bubblePosition.Value.Y;
        CursorPoint origin=new CursorPoint(); double x=0,y=0; bool dragging=false; Matrix transform=Matrix.Identity;
        face.MouseLeftButtonDown += (a,e)=>{if(!GetCursorPos(out origin))return;x=w.Left;y=w.Top;dragging=false;var ps=PresentationSource.FromVisual(w);if(ps!=null)transform=ps.CompositionTarget.TransformFromDevice;face.CaptureMouse();e.Handled=true;};
        face.MouseMove += (a,e)=>{if(!face.IsMouseCaptured||e.LeftButton!=MouseButtonState.Pressed)return;CursorPoint cp;if(!GetCursorPos(out cp))return;var d=transform.Transform(new Vector(cp.X-origin.X,cp.Y-origin.Y));if(!dragging && Math.Abs(d.X)+Math.Abs(d.Y)<5)return;dragging=true;w.Left=x+d.X;w.Top=y+d.Y;};
        face.MouseLeftButtonUp += (a,e)=>{if(!face.IsMouseCaptured)return;face.ReleaseMouseCapture();if(dragging){bubblePosition=new Point(w.Left,w.Top);ScheduleGeometrySave();}else RestoreChat();e.Handled=true;};
        w.Closing += (a,e)=>{if(!closing){e.Cancel=true;RestoreChat();}};
        w.SourceInitialized += (a,b)=>ApplyTopmost(w,true);
        bubble=w;
    }
    void RestoreChat(){
        if(closing||switchingWindow||capturingScreen||!overlayEnabled)return;
        switchingWindow=true;
        try{
            if(bubble!=null){bubblePosition=new Point(bubble.Left,bubble.Top);bubble.Hide();}
            WindowState=WindowState.Normal;var r=VisibleBounds(savedBounds ?? new Rect(SystemParameters.WorkArea.Left+40,SystemParameters.WorkArea.Top+40,440,670));Left=r.Left;Top=r.Top;Width=Math.Max(MinWidth,r.Width);Height=Math.Max(MinHeight,r.Height);if(!IsVisible)Show();UpdateLayout();UpdatePin();Activate();
        }finally{switchingWindow=false;CaptureGeometry();}
    }
    void MinimizeChat(){
        if(closing||switchingWindow||capturingScreen||!overlayEnabled)return;
        CaptureGeometry();SaveGeometry();switchingWindow=true;
        try{CreateBubble();Hide();bubble.Show();ApplyTopmost(bubble,true);}
        catch{if(bubble!=null)bubble.Hide();WindowState=WindowState.Minimized;}
        finally{switchingWindow=false;}
    }
    void BuildResizeHandles(Grid root) {
        AddResizeThumb(root, HorizontalAlignment.Stretch, VerticalAlignment.Top, Cursors.SizeNS, 0, 7, false, true);
        AddResizeThumb(root, HorizontalAlignment.Stretch, VerticalAlignment.Bottom, Cursors.SizeNS, 0, 7, false, true);
        AddResizeThumb(root, HorizontalAlignment.Left, VerticalAlignment.Stretch, Cursors.SizeWE, 7, 0, true, false);
        AddResizeThumb(root, HorizontalAlignment.Right, VerticalAlignment.Stretch, Cursors.SizeWE, 7, 0, true, false);
        AddResizeThumb(root, HorizontalAlignment.Left, VerticalAlignment.Top, Cursors.SizeNWSE, 14, 14, true, true);
        AddResizeThumb(root, HorizontalAlignment.Right, VerticalAlignment.Top, Cursors.SizeNESW, 14, 14, true, true);
        AddResizeThumb(root, HorizontalAlignment.Left, VerticalAlignment.Bottom, Cursors.SizeNESW, 14, 14, true, true);
        AddResizeThumb(root, HorizontalAlignment.Right, VerticalAlignment.Bottom, Cursors.SizeNWSE, 14, 14, true, true);
    }
    void AddResizeThumb(Grid parent, HorizontalAlignment h, VerticalAlignment v, Cursor cursor, double width, double height, bool x, bool y) {
        var thumb = new Thumb { HorizontalAlignment=h, VerticalAlignment=v, Cursor=cursor, Width=width==0?Double.NaN:width, Height=height==0?Double.NaN:height, Focusable=false };
        var tpl=new ControlTemplate(typeof(Thumb)); var bd=new FrameworkElementFactory(typeof(Border)); bd.SetValue(Border.BackgroundProperty,new SolidColorBrush(Color.FromArgb(1,0,0,0))); tpl.VisualTree=bd; thumb.Template=tpl;
        // Capture screen coordinates from drag start; moving the window must not alter delta.
        CursorPoint origin=new CursorPoint(); double left=0,top=0,w=0,ht=0; Matrix scale=Matrix.Identity;
        thumb.DragStarted += (a,e) => { if(pinned){thumb.CancelDrag();return;} GetCursorPos(out origin); left=Left; top=Top; w=ActualWidth; ht=ActualHeight; var src=PresentationSource.FromVisual(this); if(src!=null)scale=src.CompositionTarget.TransformFromDevice; };
        thumb.DragDelta += (a,e) => { if(pinned)return; CursorPoint cur; if(!GetCursorPos(out cur))return; Vector d=scale.Transform(new Vector(cur.X-origin.X,cur.Y-origin.Y)); if(x){double nw=Math.Max(MinWidth,w+(h==HorizontalAlignment.Left?-d.X:d.X)); if(h==HorizontalAlignment.Left)Left=left+w-nw; Width=nw;} if(y){double nh=Math.Max(MinHeight,ht+(v==VerticalAlignment.Top?-d.Y:d.Y)); if(v==VerticalAlignment.Top)Top=top+ht-nh; Height=nh;} };
        if(h==HorizontalAlignment.Stretch)thumb.Margin=new Thickness(14,0,14,0); if(v==VerticalAlignment.Stretch)thumb.Margin=new Thickness(0,14,0,14);
        thumb.IsHitTestVisible=!pinned; resizeHandles.Add(thumb);
        parent.Children.Add(thumb);
    }
    void ResizeWindow(HorizontalAlignment h, VerticalAlignment v, bool resizeX, bool resizeY, double dx, double dy) {
        if(pinned)return;
        if (resizeX) {
            if (h == HorizontalAlignment.Right) Width = Math.Max(MinWidth, Width + dx);
            else if (h == HorizontalAlignment.Left) {
                double newWidth = Math.Max(MinWidth, Width - dx); Left += Width - newWidth; Width = newWidth;
            }
        }
        if (resizeY) {
            if (v == VerticalAlignment.Bottom) Height = Math.Max(MinHeight, Height + dy);
            else if (v == VerticalAlignment.Top) {
                double newHeight = Math.Max(MinHeight, Height - dy); Top += Height - newHeight; Height = newHeight;
            }
        }
    }

    void ShowTasks(bool show) { chat.Visibility = show ? Visibility.Collapsed : Visibility.Visible; tasks.Visibility = show ? Visibility.Visible : Visibility.Collapsed; }
    void Buttons() {
        if (send == null) return;
        send.IsEnabled = !capturingScreen && ready && (canSend||(canReviewImages&&staged.Count>0)) && String.IsNullOrEmpty(pendingId) && (!String.IsNullOrWhiteSpace(draft.Text)||staged.Count>0);
        send.ToolTip=canReviewImages&&staged.Count>0?T("Revisar e enviar os anexos que já estão na aba"):T("Enviar");
        plus.IsEnabled = !capturingScreen && ready && String.IsNullOrEmpty(pendingId);
        if(attach!=null) attach.IsEnabled = !capturingScreen&&String.IsNullOrEmpty(pendingId)&&!canReviewImages&&staged.Count<MaxImages;
        if (start != null) { start.IsEnabled = ready && !running && String.IsNullOrEmpty(pendingId); pause.IsEnabled = ready && running && String.IsNullOrEmpty(pendingId); }
    }
    Dictionary<string, object> Selected() { return taskList.FirstOrDefault(q => Str(q, "id") == selected); }
    static string Str(Dictionary<string, object> d, string key) { object v; return d.TryGetValue(key, out v) && v != null ? Convert.ToString(v) : ""; }
    static bool Bool(Dictionary<string, object> d, string key) { object v; return d.TryGetValue(key, out v) && v is bool && (bool)v; }
    static int Int(Dictionary<string, object> d, string key) { object v; if (d.TryGetValue(key, out v) && v != null) { int n; if (Int32.TryParse(Convert.ToString(v), out n)) return n; } return 0; }
    static IEnumerable<object> Arr(Dictionary<string, object> d, string key) { object v; return d.TryGetValue(key, out v) && v is System.Collections.IEnumerable && !(v is string) ? ((System.Collections.IEnumerable)v).Cast<object>() : Enumerable.Empty<object>(); }

    UIElement BuildDownloadPanel(){
        downloadPanel=RoundPanel(12,Solid(23,23,23),Solid(47,47,47),new Thickness(8,5,5,5));
        downloadPanel.Margin=new Thickness(3,3,3,1);downloadPanel.Visibility=Visibility.Collapsed;
        var panel=Rows(Auto,Auto);
        var line=Cols(Auto,Star,Auto,Auto,Auto);
        var fileIcon=DrawIcon("Download",Solid(155,184,225));Grid.SetColumn(fileIcon,0);line.Children.Add(fileIcon);
        var labels=new StackPanel{Margin=new Thickness(9,0,3,0)};
        downloadName=Text("",12,White,FontWeights.SemiBold);downloadName.TextWrapping=TextWrapping.NoWrap;downloadName.TextTrimming=TextTrimming.CharacterEllipsis;labels.Children.Add(downloadName);
        downloadSub=Text("",10,Muted);downloadSub.TextWrapping=TextWrapping.NoWrap;downloadSub.TextTrimming=TextTrimming.CharacterEllipsis;labels.Children.Add(downloadSub);
        downloadNameButton=FlatButton(labels,T("Abrir arquivo ou opções"),()=>{
            if(currentDownload==null)return;
            if(CanOpenDownload(currentDownload))OpenDownloaded(currentDownload);else OpenDownloadMenu();
        });
        Grid.SetColumn(downloadNameButton,1);line.Children.Add(downloadNameButton);
        downloadFolderButton=CircleButton("Folder",T("Mostrar na pasta"),()=>ShowDownloadFolder(currentDownload),false,28);
        Grid.SetColumn(downloadFolderButton,2);line.Children.Add(downloadFolderButton);
        downloadDeleteButton=CircleButton("Trash",T("Excluir arquivo baixado"),()=>DeleteDownloaded(currentDownload),false,28);
        Grid.SetColumn(downloadDeleteButton,3);line.Children.Add(downloadDeleteButton);
        var dismiss=FlatButton(DrawIcon("×",Muted),T("Ocultar download"),()=>{
            if(currentDownload!=null)dismissedDownloadSequence=Math.Max(dismissedDownloadSequence,currentDownload.Sequence);
            downloadPanel.Visibility=Visibility.Collapsed;
        });dismiss.Width=23;dismiss.Height=28;Grid.SetColumn(dismiss,4);line.Children.Add(dismiss);
        Row(panel,line,0);
        downloadProgress=new ProgressBar{Minimum=0,Maximum=100,Height=2,Margin=new Thickness(22,4,7,0),Foreground=Solid(85,157,255),Background=Solid(54,54,54),BorderThickness=new Thickness(0),Visibility=Visibility.Collapsed};
        Row(panel,downloadProgress,1);downloadPanel.Child=panel;
        downloadPanel.ContextMenu=new ContextMenu{Background=Solid(29,29,29),Foreground=White};
        downloadPanel.ContextMenuOpening+=(s,e)=>FillDownloadMenu();
        return downloadPanel;
    }
    static long LongValue(Dictionary<string,object> m,string key){long result;return Int64.TryParse(Str(m,key),out result)?Math.Max(0,result):0;}
    void ReceiveDownload(Dictionary<string,object> m){
        if(downloadPanel==null||!m.ContainsKey("downloadId"))return;
        int id=Int(m,"downloadId"),seq=Int(m,"sequence");
        DownloadEntry d;
        if(!downloads.TryGetValue(id,out d)){d=new DownloadEntry{Id=id,Sequence=seq};downloads[id]=d;}
        if(d.Sequence<=0)d.Sequence=seq;
        d.Name=Str(m,"name");d.Path=Str(m,"path");d.State=Str(m,"state");d.Danger=Str(m,"danger");d.Error=Str(m,"error");d.Bytes=LongValue(m,"bytesReceived");d.Total=LongValue(m,"totalBytes");d.Exists=Bool(m,"exists");
        if(currentDownload==null||d.Sequence>=currentDownload.Sequence)currentDownload=d;
        if(downloads.Count>12){var old=downloads.Values.Where(x=>x!=currentDownload&&x.State!="in_progress").OrderBy(x=>x.Sequence).FirstOrDefault();if(old!=null)downloads.Remove(old.Id);}
        if(currentDownload.Id==d.Id)RenderDownload();
        if(linkNotice=="Processando link…"||linkNotice=="Baixando imagem…"||linkNotice.StartsWith("Download iniciado",StringComparison.OrdinalIgnoreCase)||linkNotice.StartsWith("Download concluído",StringComparison.OrdinalIgnoreCase))ClearDownloadNotice();
    }
    static bool SafeDownload(DownloadEntry d){
        if(d==null||d.State!="complete"||!d.Exists||String.IsNullOrWhiteSpace(d.Path))return false;
        return d.Danger==""||d.Danger=="safe"||d.Danger=="accepted"||d.Danger=="allowlistedByPolicy"||d.Danger=="deepScannedSafe";
    }
    static bool CanOpenDownload(DownloadEntry d){return SafeDownload(d);}
    static string DownloadSize(long size){
        if(size>=1024L*1024L*1024L)return (size/(1024.0*1024*1024)).ToString("0.0")+" GB";
        if(size>=1024L*1024L)return (size/(1024.0*1024)).ToString("0.0")+" MB";
        if(size>=1024)return (size/1024.0).ToString("0")+" KB";
        return size+" B";
    }
    void RenderDownload(){
        var d=currentDownload;
        if(d==null||d.Sequence<=dismissedDownloadSequence){downloadPanel.Visibility=Visibility.Collapsed;return;}
        downloadPanel.Visibility=Visibility.Visible;downloadName.Text=String.IsNullOrWhiteSpace(d.Name)?T("Arquivo"):d.Name;downloadName.ToolTip=d.Name;
        bool downloading=d.State=="in_progress",complete=d.State=="complete";
        int percent=d.Total>0?(int)Math.Min(100,100.0*d.Bytes/d.Total):0;
        if(downloading)downloadSub.Text=T("Baixando…")+(d.Total>0?" "+percent+"%":d.Bytes>0?" "+DownloadSize(d.Bytes):"");
        else if(complete)downloadSub.Text=SafeDownload(d)?T("Baixado")+(d.Total>0?" · "+DownloadSize(d.Total):"")+T(" · Abrir"):d.Exists?T("Verifique no Chrome"):T("Arquivo não está mais na pasta");
        else downloadSub.Text=d.State=="deleted"?T("Arquivo excluído"):d.State=="removed"?T("Removido do histórico"):d.State=="invalid"?T("O endereço não retornou o arquivo"):T("Download interrompido");
        downloadSub.ToolTip=d.Error==""?downloadSub.Text:TM(d.Error);
        downloadProgress.Visibility=downloading?Visibility.Visible:Visibility.Collapsed;
        downloadProgress.IsIndeterminate=downloading&&d.Total<=0;if(d.Total>0)downloadProgress.Value=percent;
        downloadNameButton.ToolTip=SafeDownload(d)?T("Abrir ")+d.Name:T("Opções do download");
        downloadFolderButton.IsEnabled=d.State!="removed"&&!String.IsNullOrWhiteSpace(d.Path);
        downloadDeleteButton.IsEnabled=CanDeleteDownload(d);
    }
    static string LocalDownloadPath(DownloadEntry d){
        if(d==null||String.IsNullOrWhiteSpace(d.Path)||!Path.IsPathRooted(d.Path)||d.Path.IndexOfAny(new[]{'\r','\n','"','\0'})>=0)throw new IOException(T("O Chrome ainda não informou um caminho de arquivo válido."));
        string full=Path.GetFullPath(d.Path);
        if(full.Length<3||!Char.IsLetter(full[0])||full[1]!=':'||full[2]!='\\')throw new IOException(T("O arquivo não está em uma unidade local do Windows."));
        return full;
    }
    void OpenDownloaded(DownloadEntry d){
        if(!SafeDownload(d)){LinkNotice(T("Aguarde a conclusão ou confira a segurança do arquivo no Chrome."));return;}
        try{
            string path=LocalDownloadPath(d);if(!File.Exists(path))throw new FileNotFoundException(T("Arquivo não encontrado. Ele pode ter sido movido."));
            string ext=Path.GetExtension(path).ToLowerInvariant();
            if(new[]{".exe",".msi",".bat",".cmd",".ps1",".scr",".com",".vbs",".vbe",".js",".jse",".jar",".lnk",".url",".reg",".hta",".wsf",".cpl",".msix",".appx",".pif",".psm1"}.Contains(ext)){
                if(MessageBox.Show(this,T("Abrir este arquivo pode executar um programa no computador. Deseja continuar?\n")+Path.GetFileName(path),T("Abrir arquivo"),MessageBoxButton.YesNo,MessageBoxImage.Warning)!=MessageBoxResult.Yes)return;
            }
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(path){UseShellExecute=true});
        }catch(Exception e){LinkNotice(T("Não foi possível abrir: ")+e.Message);}
    }
    void ShowDownloadFolder(DownloadEntry d){
        try{
            string path=LocalDownloadPath(d);
            string dir=Path.GetDirectoryName(path);if(!Directory.Exists(dir))throw new DirectoryNotFoundException(T("Pasta de download não encontrada."));
            if(File.Exists(path)){
                string explorer=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(explorer,"/select,\""+path+"\""){UseShellExecute=true});
            }else System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(dir){UseShellExecute=true});
        }catch(Exception e){LinkNotice(T("Não foi possível abrir a pasta: ")+e.Message);}
    }
    bool CanDeleteDownload(DownloadEntry d){
        return d!=null&&d.State=="complete"&&d.Exists&&!String.IsNullOrWhiteSpace(d.Path)&&!deleteRequests.ContainsValue(d.Id);
    }
    void DeleteDownloaded(DownloadEntry d){
        if(!CanDeleteDownload(d))return;
        try{
            string path=LocalDownloadPath(d);
            if(MessageBox.Show(this,T("Excluir permanentemente este arquivo do computador?\n\n")+path,T("Excluir arquivo"),MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            if(!CanDeleteDownload(d))return;
            string id=Guid.NewGuid().ToString();
            deleteRequests[id]=d.Id;
            RenderDownload();
            try{Write(new Dictionary<string,object>{{"type","command"},{"action","deleteDownloadedFile"},{"id",id},{"downloadId",d.Id}});}
            catch{deleteRequests.Remove(id);RenderDownload();throw;}
            var timeout=new DispatcherTimer{Interval=TimeSpan.FromSeconds(12)};
            timeout.Tick+=(s,e)=>{timeout.Stop();if(deleteRequests.Remove(id)){RenderDownload();LinkNotice(T("Não foi possível confirmar a exclusão. Confira a pasta."));}};timeout.Start();
        }catch(Exception e){LinkNotice(T("Não foi possível excluir: ")+e.Message);}
    }
    MenuItem DownloadMenuAction(string title,bool enabled,Action action){
        var item=new MenuItem{Header=title,Foreground=White,IsEnabled=enabled};item.Click+=(s,e)=>action();return item;
    }
    void FillDownloadMenu(){
        var menu=downloadPanel.ContextMenu;menu.Items.Clear();var d=currentDownload;if(d==null)return;
        menu.Items.Add(DownloadMenuAction(T("Abrir arquivo"),CanOpenDownload(d),()=>OpenDownloaded(d)));
        menu.Items.Add(DownloadMenuAction(T("Mostrar na pasta"),!String.IsNullOrWhiteSpace(d.Path)&&d.State!="removed",()=>ShowDownloadFolder(d)));
        menu.Items.Add(DownloadMenuAction(T("Excluir arquivo"),CanDeleteDownload(d),()=>DeleteDownloaded(d)));
        var recent=downloads.Values.Where(x=>x.Id!=d.Id).OrderByDescending(x=>x.Sequence).Take(6).ToList();
        if(recent.Count>0){menu.Items.Add(new Separator());foreach(var old in recent){
            DownloadEntry entry=old;
            var item=new MenuItem{Header=entry.Name,Foreground=White};
            item.Items.Add(DownloadMenuAction(T("Abrir arquivo"),CanOpenDownload(entry),()=>OpenDownloaded(entry)));
            item.Items.Add(DownloadMenuAction(T("Mostrar na pasta"),!String.IsNullOrWhiteSpace(entry.Path)&&entry.State!="removed",()=>ShowDownloadFolder(entry)));
            item.Items.Add(DownloadMenuAction(T("Excluir arquivo"),CanDeleteDownload(entry),()=>DeleteDownloaded(entry)));
            menu.Items.Add(item);
        }}
    }
    void OpenDownloadMenu(){if(downloadPanel==null)return;FillDownloadMenu();downloadPanel.ContextMenu.PlacementTarget=downloadNameButton;downloadPanel.ContextMenu.Placement=PlacementMode.Top;downloadPanel.ContextMenu.IsOpen=true;}

    void ClearDownloadNotice(){
        linkNotice="";linkNoticeUntil=DateTime.MinValue;
        status.Foreground=Muted;
        status.Text=activity=="image"?ImageGenerationStatus():activity=="thinking"?T("Pensando…"):activity=="writing"?T("Escrevendo…"):busy?T("Respondendo…"):running?T("Fila ativa"):ready?T("Pronto"):T("Conectando…");
        status.ToolTip="";
    }
    void LinkNotice(string text) {
        linkNotice=text;linkNoticeUntil=DateTime.Now.AddSeconds(12);status.Foreground=Muted;status.Text=TM(text);status.ToolTip=TM(text);
    }
    void RequestLiveDiagnostics(){
        if(!ready){LinkNotice(T("Chat não conectado"));return;}
        diagnosticRequest=Guid.NewGuid().ToString();
        try{Write(new Dictionary<string,object>{{"type","command"},{"action","liveDiagnostics"},{"id",diagnosticRequest},{"route",route}});}
        catch{diagnosticRequest="";LinkNotice(T("Falha no diagnóstico."));}
    }
    void DownloadImage(string imageId){
        if(!PreviewId(imageId))return;
        RequestDownload("downloadImage",imageId,"Baixando imagem…",95);
    }
    void OpenLink(string link) {
        RequestDownload("openContentLink",link,"Processando link…",45);
    }
    void RequestDownload(string action,string link,string notice,int timeoutSeconds) {
        if(!ready||String.IsNullOrEmpty(link)){LinkNotice(T("Chat não conectado"));return;}
        if(linkRequests.Count>0){LinkNotice(T("Aguarde o download anterior…"));return;}
        string id=Guid.NewGuid().ToString();linkRequests.Add(id);
        try {
            Write(new Dictionary<string,object>{{"type","command"},{"id",id},{"route",route},{"action",action},{"taskId",link}});
            LinkNotice(notice);
            var timer=new DispatcherTimer{Interval=TimeSpan.FromSeconds(timeoutSeconds)};
            timer.Tick+=(s,e)=>{timer.Stop();if(linkRequests.Remove(id))LinkNotice(T("Tempo limite do download. Confira Ctrl+J."));};timer.Start();
        } catch {linkRequests.Remove(id);LinkNotice(T("Falha ao abrir link"));}
    }

    void Issue(string action, TextBox field, string taskId) {
        if (!ready || !String.IsNullOrEmpty(pendingId)) return;
        if ((action == "up" || action == "down" || action == "delete") && String.IsNullOrEmpty(taskId)) return;
        string text = field == null ? "" : field.Text.Trim();
        if (field != null && (action == "send" || action == "add" || action == "edit") && text.Length == 0 && !(action=="send"&&staged.Count>0)) return;
        if(action=="send"&&staged.Count>0){
            if(canReviewImages){
                var review=MessageBox.Show(this,T("Confira a aba original. Sim: todas as imagens estão no rascunho e ainda não foram enviadas; enviar sem reanexar. Não: já limpei o rascunho e os anexos e quero reiniciar a tentativa. Cancelar: manter como está."),T("Revisar imagens"),MessageBoxButton.YesNoCancel,MessageBoxImage.Question);
                if(review==MessageBoxResult.Cancel)return;
                if(review==MessageBoxResult.No){Issue("resetImages",null,null);return;}
                action="resumeImages";pendingImages=true;
            }else { SendImages(text); return; }
        }
        if (action == "send" && !canSend) return;
        if((action=="send"||action=="resumeImages") && text.Length>0) SetPendingEcho(text);
        if(action=="send"||action=="resumeImages")followNext=true;
        int delay = 30; Int32.TryParse(delayBox.Text, out delay);
        var id = Guid.NewGuid().ToString();
        var m = new Dictionary<string, object> {
            {"type","command"}, {"id",id}, {"route",route}, {"action",action}, {"text",text}, {"taskId", taskId ?? ""}, {"delay", delay}, {"pauseFiles", files.IsChecked == true}
        };
        pendingId = id; pendingField = field; pendingText = field == null ? "" : field.Text; Buttons();
        try {
            Write(m);
            var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(action=="resumeImages"?110:15) };
            timer.Tick += (s, e) => {
                timer.Stop();
                if (pendingId == id) {
                    CancelEcho(); pendingId = ""; pendingField = null; pendingImages=false; ready = false; status.Text = T("Envio incerto"); Buttons();
                    MessageBox.Show(this, T("Não houve confirmação. Confira a aba do ChatGPT antes de tentar de novo."), "FloatingChat");
                }
            };
            timer.Start();
        } catch {
            CancelEcho(); pendingId = ""; pendingField = null; pendingImages=false; status.Text = T("Conexão perdida"); ready = false; Buttons();
        }
    }

    // One screenshot per explicit button click. Capture only the monitor that
    // contains the chat window, excluding this window and its floating bubble.
    void CaptureScreen() {
        if(capturingScreen||closing||!String.IsNullOrEmpty(pendingId)||canReviewImages)return;
        long available=MaxBytes-staged.Sum(i=>(long)i.Bytes.Length);
        if(available<=0||staged.Count>=MaxImages){LinkNotice(T("Limite de imagens atingido"));return;}
        var screen=System.Windows.Forms.Screen.FromHandle(new WindowInteropHelper(this).Handle);
        var bounds=screen.Bounds;string targetRoute=route;
        if(bounds.Width<1||bounds.Height<1||(long)bounds.Width*bounds.Height>100000000L){LinkNotice(T("Resolução de captura não suportada"));return;}
        CaptureGeometry();capturingScreen=true;Buttons();
        try{if(bubble!=null&&bubble.IsVisible)bubble.Hide();Hide();}
        catch(Exception e){capturingScreen=false;RestoreChat();Buttons();LinkNotice(T("Falha ao ocultar o chat: ")+e.Message);return;}
        // Allow Windows to redraw what was behind the floating window.
        var timer=new DispatcherTimer(DispatcherPriority.Background){Interval=TimeSpan.FromMilliseconds(240)};
        timer.Tick+=(s,e)=>{
            timer.Stop();if(closing){capturingScreen=false;return;}
            new Thread(()=>{
                byte[] bytes=null;string mime="image/png",ext="png",error="";
                try{
                    using(var bitmap=new System.Drawing.Bitmap(bounds.Width,bounds.Height,System.Drawing.Imaging.PixelFormat.Format24bppRgb)){
                        using(var graphics=System.Drawing.Graphics.FromImage(bitmap)){
                            graphics.CopyFromScreen(bounds.Left,bounds.Top,0,0,bounds.Size,System.Drawing.CopyPixelOperation.SourceCopy);
                        }
                        using(var ms=new MemoryStream()){bitmap.Save(ms,System.Drawing.Imaging.ImageFormat.Png);bytes=ms.ToArray();}
                        // Keep clear, lossless PNG when possible; use high-quality
                        // JPEG only for unusually large captures that exceed the limit.
                        if(bytes.LongLength>available){
                            using(var ms=new MemoryStream()){
                                var codec=System.Drawing.Imaging.ImageCodecInfo.GetImageEncoders().FirstOrDefault(c=>c.MimeType=="image/jpeg");
                                if(codec!=null){using(var options=new System.Drawing.Imaging.EncoderParameters(1)){
                                    options.Param[0]=new System.Drawing.Imaging.EncoderParameter(System.Drawing.Imaging.Encoder.Quality,90L);
                                    bitmap.Save(ms,codec,options);
                                }}else bitmap.Save(ms,System.Drawing.Imaging.ImageFormat.Jpeg);
                                bytes=ms.ToArray();
                            }mime="image/jpeg";ext="jpg";
                        }
                        if(bytes.Length==0||bytes.LongLength>available)throw new IOException(T("O print ultrapassa o espaço disponível nos anexos."));
                    }
                }catch(Exception ex){error=ex.Message;}
                Dispatcher.BeginInvoke(new Action(()=>{
                    capturingScreen=false;if(closing)return;
                    try{RestoreChat();
                        if(error!=""){LinkNotice(T("Falha na captura: ")+error);return;}
                        if(route!=targetRoute||!String.IsNullOrEmpty(pendingId)||canReviewImages){LinkNotice(T("Conversa alterada; captura descartada."));return;}
                        AddImage("print-"+DateTime.Now.ToString("yyyyMMdd-HHmmssfff")+"."+ext,mime,bytes);
                        RefreshImages();draft.Focus();
                    }finally{Buttons();}
                }));
            }){IsBackground=true}.Start();
        };timer.Start();
    }
    void PickImages() {
        if(capturingScreen||closing||!String.IsNullOrEmpty(pendingId)||canReviewImages)return;
        var dlg=new Microsoft.Win32.OpenFileDialog { Filter=T("Imagens|*.png;*.jpg;*.jpeg;*.gif;*.webp;*.bmp"), Multiselect=true }; if(dlg.ShowDialog(this)!=true)return;
        foreach(string file in dlg.FileNames) AddFile(file); RefreshImages();
    }
    void AddFile(string file) {
        try { string ext=Path.GetExtension(file).ToLowerInvariant(); string mime=ext==".png"?"image/png":ext==".jpg"||ext==".jpeg"?"image/jpeg":ext==".gif"?"image/gif":ext==".webp"?"image/webp":ext==".bmp"?"image/bmp":null; if(mime==null)return; if(new FileInfo(file).Length>MaxBytes)throw new IOException(T("Imagem acima de 20 MB.")); AddImage(Path.GetFileName(file),mime,File.ReadAllBytes(file)); } catch(Exception e){status.Text=TM(e.Message);}
    }
    void AddImage(string name,string mime,byte[] bytes) {
        if(bytes.Length==0 || staged.Count>=MaxImages || staged.Sum(i=>(long)i.Bytes.Length)+bytes.Length>MaxBytes) { status.Text=T("Limite: 10 imagens / 20 MB no total"); return; }
        staged.Add(new LocalImage {Name=name,Mime=mime,Bytes=bytes});
    }
    bool PasteImages() {
        try {
            if(Clipboard.ContainsFileDropList()) { bool any=false; foreach(string f in Clipboard.GetFileDropList()) { if(new[]{".png",".jpg",".jpeg",".gif",".webp",".bmp"}.Contains(Path.GetExtension(f).ToLowerInvariant())){ AddFile(f); any=true; } } if(any){RefreshImages();return true;} }
            if(!Clipboard.ContainsImage())return false; var bitmap=Clipboard.GetImage(); if(bitmap==null)return false;
            var enc=new PngBitmapEncoder(); enc.Frames.Add(BitmapFrame.Create(bitmap)); using(var ms=new MemoryStream()){enc.Save(ms);AddImage("print-"+DateTime.Now.ToString("HHmmssfff")+".png","image/png",ms.ToArray());} RefreshImages();return true;
        }catch(Exception e){status.Text=T("Não foi possível colar: ")+e.Message;return true;}
    }
    void RefreshImages() {
        if(previews==null)return; previews.Children.Clear(); previews.Visibility=staged.Count==0?Visibility.Collapsed:Visibility.Visible;
        foreach(var img in staged) {
            var tile=new Grid { Width=54,Height=54,Margin=new Thickness(2), ClipToBounds=true }; var bg=new Border { Background=Solid(32,32,32), CornerRadius=new CornerRadius(9), BorderBrush=Solid(60,60,60),BorderThickness=new Thickness(1) };tile.Children.Add(bg);
            try { var bmp=new BitmapImage(); bmp.BeginInit();bmp.CacheOption=BitmapCacheOption.OnLoad;bmp.DecodePixelWidth=100;bmp.StreamSource=new MemoryStream(img.Bytes);bmp.EndInit();bmp.Freeze();bg.Child=new Image{Source=bmp,Stretch=Stretch.Uniform,Margin=new Thickness(2)}; }catch{bg.Child=DrawIcon("Img",Muted);}
            var remove=CircleButton("×",T("Remover ")+img.Name,()=>{if(String.IsNullOrEmpty(pendingId)&&!canReviewImages){staged.Remove(img);RefreshImages();}},false,20);remove.HorizontalAlignment=HorizontalAlignment.Right;remove.VerticalAlignment=VerticalAlignment.Top;tile.Children.Add(remove);tile.ToolTip=img.Name;previews.Children.Add(tile);
        }
        imageState.Text=staged.Count==0?"":staged.Count+T(" imagem(ns)");Buttons();
    }
    void SendImages(string text) {
        if(!canSend||!String.IsNullOrEmpty(pendingId))return; followNext=true; string id=Guid.NewGuid().ToString(), target=route; var batch=staged.ToArray(); pendingId=id;pendingField=draft;pendingText=draft.Text;pendingImages=true;Buttons();status.Text=T("Preparando imagens…");
        var timer=new DispatcherTimer {Interval=TimeSpan.FromSeconds(150)}; timer.Tick+=(a,e)=>{timer.Stop();if(pendingId==id){pendingId="";pendingImages=false;pendingField=null;ready=false;Buttons();status.Text=T("Confira o envio no ChatGPT");}};timer.Start();
        new Thread(()=>{try{
            Write(new Dictionary<string,object>{{"type","command"},{"action","imageBegin"},{"id",id},{"route",target},{"count",batch.Length}});
            for(int i=0;i<batch.Length;i++){var img=batch[i]; for(int offset=0;offset<img.Bytes.Length;offset+=192*1024){int len=Math.Min(192*1024,img.Bytes.Length-offset);Write(new Dictionary<string,object>{{"type","command"},{"action","imageChunk"},{"id",id},{"route",target},{"index",i},{"name",img.Name},{"mime",img.Mime},{"offset",offset},{"length",img.Bytes.Length},{"data",Convert.ToBase64String(img.Bytes,offset,len)}});}}
            Write(new Dictionary<string,object>{{"type","command"},{"action","sendImages"},{"id",id},{"route",target},{"text",text}});
        }catch{Dispatcher.BeginInvoke(new Action(()=>{if(pendingId==id){pendingId="";pendingImages=false;pendingField=null;ready=false;status.Text=T("Falha na transferência");Buttons();}}));}}){IsBackground=true}.Start();
    }
    static void Write(Dictionary<string, object> m) {
        byte[] bytes = Encoding.UTF8.GetBytes(Serializer().Serialize(m));
        if (bytes.Length > 1000000) throw new IOException(T("Mensagem longa"));
        lock (WriteLock) {
            var head = BitConverter.GetBytes(bytes.Length);
            Output.Write(head, 0, 4); Output.Write(bytes, 0, bytes.Length); Output.Flush();
        }
    }
    static bool ReadExact(Stream s, byte[] b) { int n = 0; while (n < b.Length) { int r = s.Read(b, n, b.Length - n); if (r == 0) return false; n += r; } return true; }
    static void LogReadFailure(string reason) {
        try {
            string path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"connection-status.txt");
            File.WriteAllText(path,DateTime.UtcNow.ToString("o")+" "+reason);
        } catch { }
    }
    void EnqueueReceive(Dictionary<string,object> m) {
        lock(receiveLock){
            if(Str(m,"type")=="state"&&receiveQueue.Count>0){
                var last=receiveQueue.Last();
                if(Str(last,"type")=="state"&&Str(last,"route")==Str(m,"route")){
                    var pending=receiveQueue.ToArray();receiveQueue.Clear();
                    for(int i=0;i<pending.Length-1;i++)receiveQueue.Enqueue(pending[i]);
                }
            }
            receiveQueue.Enqueue(m);if(receiveScheduled)return;receiveScheduled=true;
        }
        Dispatcher.BeginInvoke(new Action(DrainReceive),DispatcherPriority.Background);
    }
    void DrainReceive(){
        try {
            var watch=System.Diagnostics.Stopwatch.StartNew();
            for(int i=0;i<8&&watch.ElapsedMilliseconds<12;i++){
                Dictionary<string,object> m;
                lock(receiveLock){if(receiveQueue.Count==0)break;m=receiveQueue.Dequeue();}
                if(!closing)try{Receive(m);}catch(Exception ex){LogReadFailure("UI_RECEIVE_"+ex.GetType().Name);}
            }
        } finally {
            lock(receiveLock){if(receiveQueue.Count==0){receiveScheduled=false;}else Dispatcher.BeginInvoke(new Action(DrainReceive),DispatcherPriority.Background);}
        }
    }
    static Dictionary<string,object> ReadInitialFrame(){
        var h=new byte[4];if(!ReadExact(Input,h))return null;
        int n=BitConverter.ToInt32(h,0);if(n<=0||n>4000000)throw new IOException("INVALID_FRAME_LENGTH");
        var b=new byte[n];if(!ReadExact(Input,b))throw new IOException("TRUNCATED_FRAME");
        return Serializer().Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(b));
    }
    void ReadLoop() {
        string reason="EOF";
        object history=null; string historyRoute=""; int historyRevision=0, lastRevision=0;
        try {
            var head = new byte[4];
            bool first=true;
            while (true) {
                Dictionary<string,object> m;
                if(first&&firstFrame!=null){first=false;m=firstFrame.Result;if(m==null)break;}
                else {
                    first=false;if(!ReadExact(Input,head))break;
                    int n=BitConverter.ToInt32(head,0);
                    if(n<=0||n>4000000){reason="INVALID_FRAME_LENGTH";break;}
                    var b=new byte[n];if(!ReadExact(Input,b)){reason="TRUNCATED_FRAME";break;}
                    m=Serializer().Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(b));
                }
                if(Str(m,"type")=="initialize")continue;
                if(Str(m,"type")=="heartbeatPing") { Write(new Dictionary<string,object>{{"type","heartbeatPong"},{"seq",Int(m,"seq")}}); continue; }
                if(Str(m,"type")=="state" && Int(m,"revision")>0) {
                    int rev=Int(m,"revision"), hrev=Int(m,"historyRevision"); string r=Str(m,"route"); object incoming;
                    if(rev<=lastRevision) continue;
                    if(m.TryGetValue("turns",out incoming)){history=incoming;historyRoute=r;historyRevision=hrev;}
                    else if(history==null||historyRoute!=r||historyRevision!=hrev||rev!=lastRevision+1){Write(new Dictionary<string,object>{{"type","resync"}});continue;}
                    else m["turns"]=history;
                    lastRevision=rev;
                }
                EnqueueReceive(m);
            }
        } catch(Exception ex) {reason=ex.GetType().Name;} finally { LogReadFailure(reason); Dispatcher.BeginInvoke(new Action(() => { if(!closing){connectionEnded=true;Close();} })); }
    }
    void Receive(Dictionary<string, object> m) {
        if(Str(m,"type")=="closeWindow"){closeReason="user";Close();return;}
        if(Str(m,"type")=="overlayEnabled"){ApplyOverlayEnabled(Bool(m,"enabled"));return;}
        if(Str(m,"type")=="uiLanguage"){RequestLanguage(Str(m,"language"));return;}
        if (Str(m,"type")=="imagePreview") { ReceivePreview(m); return; }
        if (Str(m,"type")=="downloadState") { ReceiveDownload(m); return; }
        if (Str(m,"type")=="show") { RestoreChat(); return; }
        if (Str(m,"type")=="toggle") { ToggleChat(); return; }
        if (Str(m, "type") == "ack") {
            if(diagnosticRequest!=""&&Str(m,"id")==diagnosticRequest){
                diagnosticRequest="";
                if(Bool(m,"ok"))try{Clipboard.SetText(Str(m,"message"));LinkNotice(T("Diagnóstico copiado."));}catch{LinkNotice(T("Não foi possível copiar."));}
                else LinkNotice(T("Diagnóstico indisponível."));
                return;
            }
            string deleteId=Str(m,"id");
            if(deleteRequests.Remove(deleteId)){
                RenderDownload();
                LinkNotice(Bool(m,"ok")?T("Arquivo excluído."):Str(m,"error"));
                return;
            }
            if(linkRequests.Remove(Str(m,"id"))) {
                if(Bool(m,"ok")){
                    string msg=Str(m,"message");
                    if(currentDownload!=null&&msg.StartsWith("Download",StringComparison.OrdinalIgnoreCase))ClearDownloadNotice();
                    else LinkNotice(msg==""?T("Link acionado"):msg);
                }
                else {string err=Str(m,"error");LinkNotice(err==""?T("Não foi possível abrir o link"):err);}
                return;
            }
            if (Str(m, "id") != pendingId) return;
            if (Bool(m, "ok")) { if(pendingImages){staged.Clear();RefreshImages();} if (pendingField != null && pendingField.Text == pendingText) { pendingField.Clear(); pendingField.Tag = null; } }
            else { CancelEcho(); MessageBox.Show(this, TM(Str(m, "error")), "FloatingChat", MessageBoxButton.OK, MessageBoxImage.Information); }
            pendingId = ""; pendingField = null; pendingImages=false; Buttons(); return;
        }
        if (Str(m, "type") != "state") return;

        string newRoute = Str(m, "route");
        bool changedRoute=route!=""&&route!=newRoute;
        if (route != "" && route != newRoute) { ClearPendingEcho(); staged.Clear();RefreshImages(); draft.Clear(); qdraft.Clear(); qdraft.Tag = null; selected = ""; }
        if(!changedRoute&&route==newRoute&&lastServerTurns.Count>0&&!Arr(m,"turns").Any())m["turns"]=lastServerTurns.ToArray();
        route = newRoute; UpdatePreviewScope(m,changedRoute); ready = Bool(m, "ready"); canSend = Bool(m, "canSend"); canReviewImages=Bool(m,"canReviewImages"); running = Bool(m, "running"); busy = Bool(m, "busy"); imageCount = Int(m, "images");
        status.Text = busy ? T("Respondendo…") : running ? T("Fila ativa") : ready ? T("Pronto") : T("Conectando…");
        status.ToolTip = TM(Str(m, "note"));
        if(pendingImages)status.Text=T("Enviando imagens…"); else if(canReviewImages&&staged.Count>0)status.Text=T("Revisar imagens");

        string mode=Str(m,"activity");
        if(mode=="idle"&&pendingEchoKey!=""&&(DateTime.UtcNow-pendingEchoAt).TotalSeconds<20)mode="thinking";
        if((mode==""||mode=="idle")&&busy)mode="thinking";
        receivedStreamKey=Str(m,"streamKey");
        object rawPercent;
        imageGenerationPercent=mode=="image"&&m.TryGetValue("imagePercent",out rawPercent)&&rawPercent!=null?Math.Max(0,Math.Min(100,Int(m,"imagePercent"))):-1;
        UpdateActivity(mode,Str(m,"activityDetail"),Arr(m,"activitySteps").OfType<Dictionary<string,object>>());
        if(DateTime.Now<linkNoticeUntil&&!pendingImages){status.Foreground=Muted;status.Text=TM(linkNotice);status.ToolTip=TM(linkNotice);}
        try { UpdateConversation(m,changedRoute); renderedHistory=m.ContainsKey("turns")?m["turns"]:null; } catch(Exception ex) { status.ToolTip=T("Visualização: ")+ex.Message; }

        var list = Arr(m, "tasks").OfType<Dictionary<string, object>>().ToList();
        string sig = String.Join("\n", list.Select(q => Str(q, "id") + Str(q, "status") + Str(q, "text")));
        if (sig != lastTasks) {
            lastTasks = sig; taskList = list; updating = true; jobs.Items.Clear();
            foreach (var q in list) {
                string st = Str(q, "status");
                var content = new StackPanel();
                content.Children.Add(Text(st == "pending" ? T("Aguardando") : st == "review" ? T("Revisar envio") : st == "waiting" ? T("Respondendo") : T("Enviando"), 11, Muted));
                content.Children.Add(Text(Str(q, "text"), 13, White));
                var item = new ListBoxItem { Tag = Str(q, "id"), Content = content, Padding = new Thickness(8), HorizontalContentAlignment = HorizontalAlignment.Stretch };
                jobs.Items.Add(item); if ((string)item.Tag == selected) jobs.SelectedItem = item;
            }
            updating = false;
        }
        qstatus.Text = T("Tarefas · ") + list.Count; qstatus.ToolTip = TM(Str(m, "note"));
        string ss = Str(m, "delay") + "|" + Str(m, "pauseFiles");
        if (ss != settingsSig) { settingsSig = ss; delayBox.Text = Str(m, "delay"); files.IsChecked = Bool(m, "pauseFiles"); }
        Buttons();
    }
}
