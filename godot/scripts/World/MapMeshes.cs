using System.Collections.Generic;
using Godot;

namespace BananaLand.World;

/// <summary>Tampon de géométrie (positions, normales, UV, UV2, couleurs) pour fusionner des milliers de faces en un seul maillage.</summary>
public sealed class MeshBuf
{
    public readonly List<Vector3> V = new();
    public readonly List<Vector3> N = new();
    public readonly List<Vector2> UV = new();
    public readonly List<Vector2> UV2 = new();
    public readonly List<Color> C = new();
    public readonly List<int> I = new();
    public bool HasUV2, HasColor;
    public int Triangles => I.Count / 3;

    public int Add(Vector3 p, Vector3 n, Vector2 uv, Vector2 uv2 = default, Color c = default)
    {
        V.Add(p); N.Add(n); UV.Add(uv); UV2.Add(uv2); C.Add(c);
        return V.Count - 1;
    }

    /// <summary>
    /// Triangle orienté pour que sa face avant regarde du côté de <paramref name="facing"/>
    /// (Godot : face avant = sommets dans le sens horaire vus de face).
    /// </summary>
    public void Tri(int a, int b, int c, Vector3 facing)
    {
        Vector3 n = (V[b] - V[a]).Cross(V[c] - V[a]);
        if (n.Dot(facing) > 0) { I.Add(a); I.Add(c); I.Add(b); }
        else { I.Add(a); I.Add(b); I.Add(c); }
    }

    public void Quad(int a, int b, int c, int d, Vector3 facing)
    {
        Tri(a, b, c, facing);
        Tri(a, c, d, facing);
    }

    public ArrayMesh ToMesh(Material mat, ArrayMesh into = null)
    {
        into ??= new ArrayMesh();
        if (I.Count == 0) return into;
        var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = V.ToArray();
        arrays[(int)Mesh.ArrayType.Normal] = N.ToArray();
        arrays[(int)Mesh.ArrayType.TexUV] = UV.ToArray();
        if (HasUV2) arrays[(int)Mesh.ArrayType.TexUV2] = UV2.ToArray();
        if (HasColor) arrays[(int)Mesh.ArrayType.Color] = C.ToArray();
        arrays[(int)Mesh.ArrayType.Index] = I.ToArray();
        into.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays);
        into.SurfaceSetMaterial(into.GetSurfaceCount() - 1, mat);
        return into;
    }

    /// <summary>Faces pour une ConcavePolygonShape3D (triangles à plat).</summary>
    public Vector3[] Faces()
    {
        var f = new Vector3[I.Count];
        for (int i = 0; i < I.Count; i++) f[i] = V[I[i]];
        return f;
    }
}

/// <summary>Shaders de la carte (en code pour éviter tout import) : terrain, routes, murs crépis, toits en tôle.</summary>
public static class MapShaders
{
    private const string Noise = @"
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
";

    public const string Terrain = @"
shader_type spatial;
render_mode cull_back;
uniform sampler2D cover : filter_linear, repeat_disable;
uniform float map_size = 1200.0;
uniform vec3 soil_a : source_color = vec3(0.58, 0.29, 0.15);
uniform vec3 soil_b : source_color = vec3(0.44, 0.21, 0.11);
uniform vec3 grass_a : source_color = vec3(0.33, 0.45, 0.17);
uniform vec3 grass_b : source_color = vec3(0.17, 0.31, 0.10);
uniform vec3 water : source_color = vec3(0.22, 0.27, 0.22);
varying vec3 wpos;
" + Noise + @"
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
    vec3 c = texture(cover, wpos.xz / map_size + 0.5).rgb;
    float n = vnoise(wpos.xz * 0.31) * 0.55 + vnoise(wpos.xz * 1.9) * 0.3 + vnoise(wpos.xz * 0.04) * 0.15;
    float veg = smoothstep(0.3, 0.7, c.r + (n - 0.5) * 0.6);
    vec3 soil = mix(soil_b, soil_a, n);
    vec3 g = mix(grass_b, grass_a, vnoise(wpos.xz * 0.45) * 0.7 + c.g * 0.3);
    vec3 col = mix(soil, g, veg);
    col = mix(col, water, c.b);
    ALBEDO = col;
    ROUGHNESS = 0.95;
}
";

    public const string Road = @"
shader_type spatial;
render_mode cull_back;
uniform vec3 base : source_color = vec3(0.25, 0.25, 0.25);
uniform vec3 alt : source_color = vec3(0.18, 0.18, 0.18);
uniform float kind = 0.0; // 0 goudron, 1 latérite, 2 béton, 3 trottoir, 4 bordure (bandes noires et blanches)
varying vec3 wpos;
" + Noise + @"
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
    float n = vnoise(wpos.xz * 0.9) * 0.45 + vnoise(wpos.xz * 3.7) * 0.3 + vnoise(wpos.xz * 0.11) * 0.25;
    vec3 col = mix(alt, base, n);
    float lat = abs(UV.x);
    float rough = 0.9;
    if (kind < 0.5) {
        float nearJunction = smoothstep(5.0, 11.0, UV2.x);                                          // pas de bord dans les carrefours
        col = mix(col, vec3(0.47, 0.26, 0.15), smoothstep(0.78, 1.0, lat) * (0.5 + 0.4 * n) * nearJunction);   // poussière rouge sur les bords
        col *= 0.88 + 0.12 * step(0.45, vnoise(wpos.xz * 0.07 + 3.0));                             // rapiéçages
        rough = 0.82;
    } else if (kind < 1.5) {
        float rut = smoothstep(0.16, 0.0, abs(lat - 0.45)) * smoothstep(4.0, 9.0, UV2.x);          // ornières
        col *= 1.0 - rut * 0.22 * (0.5 + vnoise(wpos.xz * 0.6));
        col = mix(col, vec3(0.62, 0.36, 0.2), smoothstep(0.75, 1.0, lat) * 0.35 * smoothstep(4.0, 9.0, UV2.x));
        rough = 1.0;
    } else if (kind < 2.5) {
        col *= 0.92 + 0.08 * step(0.04, fract(UV.y / 4.0));                                        // joints de dalles
    } else if (kind < 3.5) {
        vec2 t = fract(wpos.xz / 0.4);
        col *= 0.9 + 0.1 * step(0.06, min(t.x, t.y));                                              // pavés
        col = mix(col, vec3(0.52, 0.28, 0.16), 0.25 * vnoise(wpos.xz * 0.3));
    } else {
        col = mix(vec3(0.1), vec3(0.88), step(0.5, fract(UV.y / 2.0)));
        col = mix(col, vec3(0.5, 0.28, 0.17), 0.3 * n);
    }
    ALBEDO = col;
    ROUGHNESS = rough;
}
";

    public const string Wall = @"
shader_type spatial;
render_mode cull_back;
varying float seed;
" + Noise + @"
void vertex() { seed = UV2.x; }
void fragment() {
    vec3 paint = COLOR.rgb;
    float h = UV.y, u = UV.x, levels = UV2.y;
    float n = vnoise(vec2(u * 1.1, h * 1.1) + seed * 17.0);
    vec3 col = paint * (0.85 + 0.15 * n);
    col *= 1.0 - 0.13 * vnoise(vec2(u * 2.3 + seed * 5.0, h * 0.22));                      // coulures
    float skirt = 1.0 - smoothstep(0.25, 0.95 + 0.35 * n, h);
    col = mix(col, vec3(0.50, 0.24, 0.13), skirt * 0.8);                                   // éclaboussures de latérite
    float fl = floor(h / 3.0), fh = h - fl * 3.0;
    float bay = 3.3;
    float bi = floor((u + seed * 7.0) / bay), bu = mod(u + seed * 7.0, bay);
    bool inFloor = fl >= 0.0 && fl < levels;
    float doorPick = fract(sin(bi * 12.9898 + seed * 78.233) * 43758.5);
    if (inFloor && fl < 0.5 && doorPick < 0.28 && bu > 1.05 && bu < 2.15 && fh > 0.05 && fh < 2.15) {
        vec3 door = doorPick < 0.12 ? vec3(0.16, 0.25, 0.42) : vec3(0.36, 0.22, 0.12);         // porte métallique / bois
        col = mix(door, door * 0.75, step(0.5, fract(fh * 2.5)));
    } else if (inFloor && fh > 1.0 && fh < 2.2 && bu > 0.95 && bu < 2.25) {
        bool frame = fh < 1.08 || fh > 2.12 || bu < 1.03 || bu > 2.17;
        vec3 glass = mix(vec3(0.1, 0.12, 0.14), vec3(0.4, 0.43, 0.45), step(0.55, fract(fh * 7.0)));   // naco
        col = frame ? vec3(0.82, 0.8, 0.74) : glass;
        if (!frame && fract(bu * 5.0) < 0.12) col = vec3(0.08);                               // barreaux
    }
    ALBEDO = col;
    ROUGHNESS = 0.92;
}
";

    public const string Roof = @"
shader_type spatial;
render_mode cull_disabled;
" + Noise + @"
void fragment() {
    float tin = COLOR.a;
    vec3 base = COLOR.rgb;
    float rust = UV2.x, seed = UV2.y;
    float n = vnoise(UV * 0.9 + seed * 13.0);
    vec3 col;
    if (tin > 0.5) {
        float d = length(VERTEX);
        float corr = 0.5 + 0.5 * sin(UV.x * 6.2831 / 0.16);
        float fade = clamp(1.0 - d / 45.0, 0.0, 1.0);
        col = base * mix(1.0, 0.82 + 0.18 * corr, fade);
        float r = smoothstep(0.35, 0.85, vnoise(UV * 0.6 + seed * 3.0) * 0.6 + n * 0.4) * rust;
        col = mix(col, vec3(0.45, 0.2, 0.09) * (0.8 + 0.4 * n), r);
        col *= 0.92 + 0.08 * step(0.03, fract(UV.y / 0.9));                                   // recouvrements des tôles
    } else {
        col = vec3(0.42, 0.41, 0.39) * (0.9 + 0.12 * n);
        col = mix(col, vec3(0.36, 0.34, 0.31), smoothstep(0.6, 0.9, vnoise(UV * 0.25 + seed * 7.0)) * 0.35);  // traces d'eau
    }
    if (!FRONT_FACING) col *= 0.55;
    ALBEDO = col;
    ROUGHNESS = tin > 0.5 ? 0.55 : 0.95;
    METALLIC = tin > 0.5 ? 0.25 : 0.0;
}
";

    public static ShaderMaterial Make(string code, params (string, Variant)[] parms)
    {
        var m = new ShaderMaterial { Shader = new Shader { Code = code } };
        foreach (var (k, v) in parms) m.SetShaderParameter(k, v);
        return m;
    }
}
