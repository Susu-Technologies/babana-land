using System.Collections.Generic;

namespace BananaLand.Core;

/// <summary>
/// Toutes les répliques des PNJ, en argot de Yaoundé (camfranglais) et en pidgin mélangés.
/// L'interface reste en français ; seuls les personnages parlent comme dans la rue.
/// Les marqueurs {dest}, {offer} et {ask} sont remplacés par <see cref="Say"/>.
///
/// Petit lexique : mbom / ma tara = mon pote ; ndo = l'argent ; ndem = la honte, l'échec ;
/// ma reme = ma mère (exclamation) ; mbenguiste = celui qui vit en Europe (donc « riche ») ;
/// commot = sors ; small small = doucement ; sabi = savoir ; light don go = le courant est parti.
/// </summary>
public static class Lines
{
    private static readonly Dictionary<string, string[]> Db = new()
    {
        // ---------- passager sur la moto
        ["passenger_soft"] = new[]
        {
            "Doucement oh chauffeur !", "Driver, take am small small !", "Eh mbom, regarde la route !",
            "Na so you di drive ?", "Chauffeur, on n'est pas au rallye !", "Ma tara, doucement !", "Na wa oh !",
        },
        ["passenger_hard"] = new[]
        {
            "Eh ma reme ! Mon dos !", "My back don break oh !", "Aïe ! Ma colonne !", "You wan kill me ?",
            "Tu veux me tuer avant mon mariage ?", "Eh Jésus ! Mes reins !",
        },
        ["passenger_brake"] = new[]
        {
            "Tu freines comme ça ? J'ai failli tomber !", "Eh ! Na how you di brake so ?", "Doucement avec le frein, mbom !",
            "Mon panier va tomber oh !",
        },
        ["passenger_lean"] = new[]
        {
            "On va tomber oh !", "Pas si penché, ce n'est pas le MotoGP !", "Hold am well, we go fall !", "Tu te prends pour Valentino ?",
        },
        ["passenger_fast"] = new[]
        {
            "Ralentis, on n'est pas pressés à ce point !", "Small small, driver !", "Tu veux qu'on arrive au ciel ?",
            "Driver, I no wan die today !",
        },
        ["passenger_rain"] = new[]
        {
            "Driver, the rain di beat me oh !", "Va doucement, la latérite glisse !", "Mon pagne est mouillé, tu paies le pressing ?",
            "Cherche un abri, mbom !",
        },
        ["passenger_dark"] = new[]
        {
            "Le courant est encore parti ?", "Light don go again !", "Allume ton phare, on ne voit rien !", "Fais attention aux trous dans le noir !",
        },

        // ---------- piétons
        ["ped_hit"] = new[]
        {
            "Ndem ! Tu m'as cogné !", "You no get eye ?", "Benskineur sans permis !", "Commot for my road !", "Tu es aveugle ou quoi ?",
        },
        ["ped_close"] = new[]
        {
            "Doucement !", "Tu es fou ou quoi ?", "Eh ! Na mad man !", "Ndem !", "You wan kill person ?", "Va doucement, mbom !",
        },
        ["ped_cut"] = new[] { "Light don go !", "Ils ont encore coupé !", "Allumez les groupes !", "Eh ma reme, mon match !" },
        ["ped_back"] = new[] { "Light don come !", "Le courant est revenu !", "Eeeeh ! Light don come !" },
        ["ped_rain"] = new[] { "Rain don start !", "Cours, cours, la pluie !", "Mes habits au séchoir !" },

        // ---------- marchandage
        ["haggle_open"] = new[]
        {
            "{dest}, c'est combien ?", "{dest}, how much ?", "Mbom, tu déposes à {dest} ?", "Chauffeur ! {dest}, on fait comment ?",
            "Driver, {dest} na how much ?",
        },
        ["haggle_counter"] = new[]
        {
            "Ah non, c'est trop ! On fait {offer}.", "Tu veux me tuer avec ton prix ? {offer} et c'est fini.",
            "Na too much oh ! {offer}, last price.", "Je ne suis pas un mbenguiste hein ! {offer}.",
        },
        ["haggle_accept"] = new[] { "Bon… d'accord, {ask}, on go !", "Okay, {ask}. Make we go !", "Tu as gagné, {ask}. On part." },
        ["haggle_refuse"] = new[] { "Voleur ! Je prends un autre !", "Na thief you be ! I go take another one.", "Garde ta moto, je marche !" },

        // ---------- le benskineur
        ["passenger_wants_off"] = new[] { "Arrête-moi ici, je descends !", "Stop am, I go waka !", "Gars, pose-moi là, j'en ai marre !" },
        ["passenger_here"] = new[] { "C'est ici, arrête-toi !", "Na here, stop !", "Doucement, c'est là devant !" },
        ["passenger_crash"] = new[] { "Tu veux me tuer ? Je ne paie rien !", "Massa, you don wound me !", "Ma robe est gâtée ! Je m'en vais." },
        ["rider_mount"] = new[] { "Monte, mbom !", "Monte derrière, tiens-toi bien.", "Climb, make we go !" },
        ["rider_go"] = new[] { "On go !", "Monte, on part !", "Make we go !" },
        ["rider_horn"] = new[] { "Pim pim !", "Pim pim ! Commot for road !", "Pim pim, mbom !" },
        ["rider_crash"] = new[] { "Wèèè ma moto…", "Eh ma reme ! Ma moto !", "Na wa for dis road !" },
        ["rider_bump"] = new[] { "Ces trous là ! La mairie dort ?", "Wèè, ce nid-de-poule !", "Dis road don spoil finish !" },

        // ---------- paiement
        ["pay_tip"] = new[] { "Merci chauffeur, Dieu te garde !", "Garde la monnaie pour ton jus.", "Thank you driver, you sabi drive !" },
        ["pay_ok"] = new[] { "Tiens ton ndo.", "Na your money dis.", "Voilà, on est quittes." },
        ["pay_bad"] = new[] { "Tiens… et apprends à conduire.", "Take your money, but you no sabi drive !", "Prochaine fois je marche à pied." },
        ["drop_angry"] = new[] { "Arrête ! Je descends ici !", "Stop am ! I di commot here !", "Laisse-moi ici, mbom !" },

        // ---------- messages de l'interface (français)
        ["toast_cut"] = new[] { "Coupure de courant ! Le quartier est dans le noir.", "Le courant est parti… encore." },
        ["toast_back"] = new[] { "Le courant est revenu.", "Light don come : le quartier se rallume." },
        ["toast_rain"] = new[] { "Il pleut ! La latérite glisse, freine plus tôt.", "La pluie tombe : la route devient glissante." },
        ["toast_dry"] = new[] { "La pluie s'arrête. La route reste mouillée un moment." },
    };

    public static string Pick(string key) => Db.TryGetValue(key, out var a) ? Rng.Pick(a) : key;

    public static string Say(string key, string dest = null, int offer = 0, int ask = 0) =>
        Pick(key).Replace("{dest}", dest ?? "").Replace("{offer}", offer.ToString()).Replace("{ask}", ask.ToString());

    public static IReadOnlyList<string> All(string key) => Db.TryGetValue(key, out var a) ? a : System.Array.Empty<string>();
}
