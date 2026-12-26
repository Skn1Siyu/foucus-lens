using DemoFile.Sdk;

namespace DemoFile.Game.Deadlock;

// Only the concrete classes confirmed in the holiday send tables are aliases.
// The generated decoder still reads each concrete class's own field layout.
internal static class HolidayEntities
{
    private static readonly Dictionary<string, string> BaseClasses = new(StringComparer.Ordinal)
    {
        {"CCitadel_BreakableProp_NoPeekingPresent", nameof(CCitadel_BreakableProp)},
        {"CCitadel_BreakableProp_NotASnowman", nameof(CCitadel_BreakableProp)},
        {"CCitadel_Item_AdventCalendar", nameof(CCitadel_Item)},
        {"CCitadel_Item_BoxingDay", nameof(CCitadel_Item)},
        {"CCitadel_Item_CandyCaneHook", nameof(CCitadel_Item)},
        {"CCitadel_Item_CharityKettle", nameof(CCitadel_Item)},
        {"CCitadel_Item_ChristmasMiracle", nameof(CCitadel_Item)},
        {"CCitadel_Item_ChristmasSnare", nameof(CCitadel_Item)},
        {"CCitadel_Item_ChristmasTruce", nameof(CCitadel_Item)},
        {"CCitadel_Item_DashAwayAll", nameof(CCitadel_Item)},
        {"CCitadel_Item_GhostOfChristmasPast", nameof(CCitadel_Item)},
        {"CCitadel_Item_GhostOfChristmasYetToCome", nameof(CCitadel_Item)},
        {"CCitadel_Item_GiftExchange", nameof(CCitadel_Item)},
        {"CCitadel_Item_GiftOfTheMagi", nameof(CCitadel_Item)},
        {"CCitadel_Item_GingerbreadMan", nameof(CCitadel_Item)},
        {"CCitadel_Item_HandWarmers", nameof(CCitadel_Item)},
        {"CCitadel_Item_HomeForChristmas", nameof(CCitadel_Item)},
        {"CCitadel_Item_IcicleDrop", nameof(CCitadel_Item)},
        {"CCitadel_Item_JackInTheBox", nameof(CCitadel_Item)},
        {"CCitadel_Item_Krampusnacht", nameof(CCitadel_Item)},
        {"CCitadel_Item_LetterToSanta", nameof(CCitadel_Item)},
        {"CCitadel_Item_LongWintersNap", nameof(CCitadel_Item)},
        {"CCitadel_Item_LumpOfCoal", nameof(CCitadel_Item)},
        {"CCitadel_Item_Mistletoe", nameof(CCitadel_Item)},
        {"CCitadel_Item_NaughtyList", nameof(CCitadel_Item)},
        {"CCitadel_Item_NewYearsCountdown", nameof(CCitadel_Item)},
        {"CCitadel_Item_NorthWind", nameof(CCitadel_Item)},
        {"CCitadel_Item_NotASnowman", nameof(CCitadel_Item)},
        {"CCitadel_Item_Popgun", nameof(CCitadel_Item)},
        {"CCitadel_Item_RollingSnowball", nameof(CCitadel_Item)},
        {"CCitadel_Item_SantasSleigh", nameof(CCitadel_Item)},
        {"CCitadel_Item_SantasSuit", nameof(CCitadel_Item)},
        {"CCitadel_Item_ScroogesLedger", nameof(CCitadel_Item)},
        {"CCitadel_Item_SecondHelpings", nameof(CCitadel_Item)},
        {"CCitadel_Item_SecretSanta", nameof(CCitadel_Item)},
        {"CCitadel_Item_ShakeTheGlobe", nameof(CCitadel_Item)},
        {"CCitadel_Item_SixGeeseALaying", nameof(CCitadel_Item)},
        {"CCitadel_Item_Snowblind", nameof(CCitadel_Item)},
        {"CCitadel_Item_SnowDay", nameof(CCitadel_Item)},
        {"CCitadel_Item_SpikedEggnog", nameof(CCitadel_Item)},
        {"CCitadel_Item_StarOfWonder", nameof(CCitadel_Item)},
        {"CCitadel_Item_StaticSweater", nameof(CCitadel_Item)},
        {"CCitadel_Item_SugarCookie", nameof(CCitadel_Item)},
        {"CCitadel_Item_ToAllAGoodNight", nameof(CCitadel_Item)},
        {"CCitadel_Item_TwoTurtleDoves", nameof(CCitadel_Item)},
        {"CCitadel_Item_UglySweater", nameof(CCitadel_Item)},
        {"CCitadel_Item_WhiteElephant", nameof(CCitadel_Item)},
        {"CCitadel_Item_WhiteElephantGift", nameof(CCitadel_Item)},
        {"CCitadel_Item_WishYouWereHere", nameof(CCitadel_Item)},
        {"CCitadel_Item_YuleLog", nameof(CCitadel_Item)},
        {"CCitadel_Projectile_JackInTheBox", nameof(CCitadelProjectile)},
        {"CCitadel_Projectile_RollingSnowball", nameof(CCitadelProjectile)},
        {"CCitadel_Projectile_SantasSleigh", nameof(CCitadelProjectile)},
    };

    internal static string BaseClass(string name) => BaseClasses.GetValueOrDefault(name, name);

    internal static IReadOnlyDictionary<string, EntityFactory<DeadlockDemoParser>> Register(
        Dictionary<string, EntityFactory<DeadlockDemoParser>> factories)
    {
        foreach (var (name, baseClass) in BaseClasses)
            factories.Add(name, factories[baseClass]);
        return factories;
    }
}
