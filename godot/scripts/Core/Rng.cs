using System;
using System.Collections.Generic;

namespace MotoYaounde.Core;

public static class Rng
{
    private static readonly Random R = new();
    public static float F() => (float)R.NextDouble();
    public static float Range(float a, float b) => a + (b - a) * F();
    public static int Int(int maxExclusive) => R.Next(maxExclusive);
    public static bool Chance(float p) => F() < p;
    public static T Pick<T>(IReadOnlyList<T> list) => list[R.Next(list.Count)];
}
