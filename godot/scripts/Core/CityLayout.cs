namespace BananaLand.Core;

/// <summary>
/// Constantes communes de la ville. Depuis le 2026-12-10, la ville n'est plus un quadrillage : c'est la vraie
/// carte de Mvog-Mbi (OpenStreetMap + Copernicus DEM), voir <see cref="BananaLand.World.MapData"/> et
/// <c>tools/map/build_map.py</c>. Les positions viennent de <see cref="BananaLand.World.CityBuilder"/>.
/// </summary>
public static class CityLayout
{
    public const float CurbHeight = 0.15f;  // trottoir surélevé de 15 cm (axes principaux)
    public const float LaneOffset = 2.2f;   // axe de la voie de droite sur une route de 9 m
}
