using Godot;

namespace MotoYaounde.Core;

/// <summary>
/// Dimensions de la ville test (quadrillage comme le prototype web : 5 x 5 blocs).
/// Routes le long de X en z = k*C et le long de Z en x = k*C.
/// </summary>
public static class CityLayout
{
    public const int N = 5;                 // blocs par côté
    public const float C = 52f;             // pas entre deux axes de route (m)
    public const float W = N * C;           // taille de la ville
    public const float RoadHalf = 4.5f;     // demi-largeur de la chaussée (9 m)
    public const float SidewalkWidth = 2.5f;
    public const float CurbHeight = 0.15f;  // trottoir surélevé de 15 cm
    public const float LaneOffset = 2.2f;   // axe de la voie de droite

    /// <summary>Plus proche axe de route (multiple de C).</summary>
    public static float Snap(float v) => Mathf.Round(v / C) * C;
}
