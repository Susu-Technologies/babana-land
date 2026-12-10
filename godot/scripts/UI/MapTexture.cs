using System.Linq;
using Godot;
using BananaLand.World;

namespace BananaLand.UI;

/// <summary>
/// Dessine une seule fois la carte du quartier (relief ombré, zones, bâtiments, vraies routes OSM) dans une
/// texture 2048 px avec mipmaps, partagée par la minicarte et la grande carte. Les noms de lieux sont dessinés
/// à part, en direct, pour rester nets.
/// </summary>
public partial class MapTexture : SubViewport
{
    public const int Px = 2048;
    public static Texture2D Texture { get; private set; }
    private int _frames;

    public static void Ensure(Node host)
    {
        if (Texture != null || CityBuilder.Instance?.Map == null) return;
        if (host.GetTree().Root.HasNode("MapTextureVP")) return;
        if (DisplayServer.GetName() == "headless") return;
        var vp = new MapTexture { Name = "MapTextureVP" };
        host.GetTree().Root.CallDeferred(Node.MethodName.AddChild, vp);
    }

    public override void _Ready()
    {
        Size = new Vector2I(Px, Px);
        RenderTargetUpdateMode = UpdateMode.Once;
        TransparentBg = false;
        Disable3D = true;
        AddChild(new Painter { Map = CityBuilder.Instance.Map });
    }

    public override void _Process(double delta)
    {
        if (++_frames < 3) return;
        var img = GetTexture().GetImage();
        if (img != null && !img.IsEmpty())
        {
            img.Convert(Image.Format.Rgb8);
            img.GenerateMipmaps();
            Texture = ImageTexture.CreateFromImage(img);
        }
        QueueFree();
    }

    private partial class Painter : Node2D
    {
        public MapData Map;

        public override void _Draw()
        {
            float k = Px / Map.Size;
            Vector2 W(Vector2 p) => (p + new Vector2(Map.Half, Map.Half)) * k;

            // relief ombré (lumière du nord-ouest) teinté terre / verdure
            int n = Map.N;
            var img = Image.CreateEmpty(n, n, false, Image.Format.Rgb8);
            Vector3 light = new Vector3(-1, 1.6f, -1).Normalized();
            for (int z = 0; z < n; z++)
                for (int x = 0; x < n; x++)
                {
                    float wx = x * Map.Res - Map.Half, wz = z * Map.Res - Map.Half;
                    float shade = Mathf.Clamp(Map.Normal(wx, wz, 3f).Dot(light) * 1.25f - 0.25f, 0f, 1f);
                    float h = (Map.GridH(x, z)) / Mathf.Max(Map.HMax - Map.HMin, 1f);
                    var baseC = new Color(0.80f, 0.74f, 0.60f).Lerp(new Color(0.88f, 0.84f, 0.72f), h);
                    img.SetPixel(x, z, baseC * (0.62f + 0.42f * shade));
                }
            DrawTextureRect(ImageTexture.CreateFromImage(img), new Rect2(0, 0, Px, Px), false);

            foreach (var a in Map.Areas)
            {
                Color c = a.Kind switch
                {
                    "water" => new Color(0.55f, 0.72f, 0.85f),
                    "market" => new Color(0.96f, 0.72f, 0.45f),
                    "parking" => new Color(0.82f, 0.8f, 0.78f),
                    "cemetery" => new Color(0.68f, 0.76f, 0.62f),
                    _ => new Color(0.62f, 0.76f, 0.5f),
                };
                Poly(a.Pts.Select(W).ToArray(), c);
            }
            if (Map.Landmarks.TryGetValue("Marché Mvog-Mbi", out var lm) && lm.Poly != null) Poly(lm.Poly.Select(W).ToArray(), new Color(0.96f, 0.7f, 0.42f));
            foreach (var b in Map.Buildings) Poly(b.Pts.Select(W).ToArray(), new Color(0.74f, 0.6f, 0.52f));

            // routes : bordure foncée puis remplissage, des plus petites aux plus grandes
            foreach (var pass in new[] { 0, 1 })
                foreach (var e in Map.Edges.OrderBy(e => e.Rank))
                {
                    var pts = e.Pts.Select(W).ToArray();
                    float w = Mathf.Max(e.Width * k, 3f);
                    Color fill = RoadFill(e);
                    Color edge = !e.Paved ? new Color(0.55f, 0.27f, 0.13f) : new Color(0.45f, 0.42f, 0.4f);
                    if (pass == 0) DrawPolyline(pts, edge, w + 3f, true);
                    else DrawPolyline(pts, fill, w, true);
                }
            for (int node = 0; node < Map.Nodes.Length; node++)
            {
                if (Map.NodeEdges[node].Count < 2) continue;
                var top = Map.NodeEdges[node].Select(i => Map.Edges[i]).OrderByDescending(x => x.Rank).First();
                DrawCircle(W(Map.Nodes[node]), Mathf.Max(top.Width * k, 3f) / 2f, RoadFill(top));
            }
        }

        public static Color RoadFill(MapData.RoadEdge e) =>
            !e.Paved ? new Color(0.86f, 0.5f, 0.28f) : e.Rank >= 5 ? new Color(0.99f, 0.84f, 0.42f) : new Color(0.98f, 0.98f, 0.96f);

        private void Poly(Vector2[] pts, Color c)
        {
            if (pts.Length < 3) return;
            if (Geometry2D.TriangulatePolygon(pts).Length < 3) return;
            DrawColoredPolygon(pts, c);
        }
    }
}
