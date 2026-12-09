using System;
using System.Collections.Generic;

namespace SeMeFueElCamion.GuadalajaraRuta6;

public enum Route6Act
{
    LaSalida = 0,
    ElCentroSeCierra = 1,
    LaRutaFantasma = 2,
    FiestaDeEmergencia = 3,
    UltimaParada = 4
}

public enum Route6EventType
{
    ActStarted,
    SignalActivated,
    RouteRedirected,
    MariachiPlayed,
    StallCollected,
    OrangeCrateSmashed,
    FiestaStarted,
    BossPhaseChanged,
    BossDefeated,
    RouteReactivated,
    ObjectiveUpdated
}

public sealed record Route6Event(
    Route6EventType Type,
    string Id,
    string Title,
    string Text,
    int SceneIndex,
    float WorldX,
    IReadOnlyDictionary<string, object?> Data);

public sealed class Route6MissionState
{
    public const int TotalActs = 5;
    public const int TotalSignals = 17;
    public const float FiestaMaximum = 100f;
    public const float FiestaDurationSeconds = 9f;

    private readonly bool[] _actsCompleted = new bool[TotalActs];
    private readonly bool[] _signalsActivated = new bool[TotalSignals];
    private readonly Queue<Route6Event> _events = new();

    public Route6Act CurrentAct { get; private set; } = Route6Act.LaSalida;
    public int CurrentScene { get; private set; } = -1;
    public int SignalsActivated { get; private set; }
    public int StallsCollected { get; private set; }
    public int MariachisPlayed { get; private set; }
    public int OrangeCratesSmashed { get; private set; }
    public int FiestaActivations { get; private set; }
    public float FiestaCharge { get; private set; }
    public float FiestaTimeRemaining { get; private set; }
    public int Score { get; private set; }
    public int MaxStreak { get; private set; }
    public int CurrentStreak { get; private set; }
    public float StreakTimeRemaining { get; private set; }
    public bool RouteReactivated { get; private set; }

    public string Objective => RouteReactivated
        ? "RUTA 6 REACTIVADA · ALCANZA LA TERMINAL"
        : CurrentAct switch
        {
            Route6Act.LaSalida => "ACTIVA LA PRIMERA SEÑAL AZUL",
            Route6Act.ElCentroSeCierra => "ABRE EL CORREDOR DE LOS PORTALES",
            Route6Act.LaRutaFantasma => "SIGUE LAS PARADAS AZULES HASTA LA LÍNEA 3",
            Route6Act.FiestaDeEmergencia => "LLENA LA FIESTA TAPATÍA Y CRUZA EL MERCADO",
            Route6Act.UltimaParada => "DERROTA AL GUARDIÁN DE LAS JACARANDAS",
            _ => "SIGUE LA RUTA 6"
        };

    public float FiestaNormalized => FiestaTimeRemaining > 0
        ? FiestaTimeRemaining / FiestaDurationSeconds
        : FiestaCharge / FiestaMaximum;

    public void EnterScene(int sceneIndex, float worldX = 0f)
    {
        if (sceneIndex < 0 || sceneIndex >= TotalSignals) return;
        CurrentScene = sceneIndex;

        var nextAct = sceneIndex switch
        {
            >= 16 => Route6Act.UltimaParada,
            >= 12 => Route6Act.FiestaDeEmergencia,
            >= 8 => Route6Act.LaRutaFantasma,
            >= 4 => Route6Act.ElCentroSeCierra,
            _ => Route6Act.LaSalida
        };

        if (nextAct != CurrentAct || !_actsCompleted[(int)nextAct])
        {
            CurrentAct = nextAct;
            _actsCompleted[(int)nextAct] = true;
            Publish(
                Route6EventType.ActStarted,
                $"act-{(int)nextAct + 1}",
                ActTitle(nextAct),
                ActText(nextAct),
                sceneIndex,
                worldX);
        }
    }

    public bool ActivateSignal(int signalIndex, float worldX = 0f)
    {
        if (signalIndex < 0 || signalIndex >= TotalSignals || _signalsActivated[signalIndex]) return false;
        _signalsActivated[signalIndex] = true;
        SignalsActivated++;
        AddStreak(1);
        AddScore(180);
        AddFiesta(20, sceneIndex: CurrentScene, worldX);
        Publish(Route6EventType.SignalActivated, $"signal-{signalIndex + 1}", "SEÑAL DE RUTA 6 ACTIVADA", $"Parada {SignalsActivated}/{TotalSignals} registrada.", CurrentScene, worldX);
        Publish(Route6EventType.ObjectiveUpdated, "route-objective", "SIGUIENTE PARADA", Objective, CurrentScene, worldX);
        return true;
    }

    public void CollectStall(string stallType, float worldX = 0f)
    {
        StallsCollected++;
        AddStreak(1);
        AddScore(250);
        AddFiesta(28, CurrentScene, worldX);
        Publish(Route6EventType.StallCollected, $"stall-{StallsCollected}", stallType, "+1 vida o recuperación de emergencia.", CurrentScene, worldX);
    }

    public void PlayMariachi(float worldX = 0f, int stunnedEnemies = 0)
    {
        MariachisPlayed++;
        AddStreak(1);
        AddScore(280);
        AddFiesta(30, CurrentScene, worldX);
        Publish(Route6EventType.MariachiPlayed, $"mariachi-{MariachisPlayed}", "¡SON DE MARIACHI!", $"Enemigos aturdidos: {stunnedEnemies}.", CurrentScene, worldX);
    }

    public void SmashOrangeCrate(float worldX = 0f, int affectedEnemies = 0)
    {
        OrangeCratesSmashed++;
        AddStreak(1);
        AddScore(200 + affectedEnemies * 80);
        AddFiesta(22, CurrentScene, worldX);
        Publish(Route6EventType.OrangeCrateSmashed, $"crate-{OrangeCratesSmashed}", "¡LLUVIA DE NARANJAS!", $"Enemigos afectados: {affectedEnemies}.", CurrentScene, worldX);
    }

    public void Tick(float deltaTime)
    {
        if (deltaTime <= 0) return;
        if (FiestaTimeRemaining > 0) FiestaTimeRemaining = Math.Max(0, FiestaTimeRemaining - deltaTime);
        if (StreakTimeRemaining > 0)
        {
            StreakTimeRemaining = Math.Max(0, StreakTimeRemaining - deltaTime);
            if (StreakTimeRemaining == 0) CurrentStreak = 0;
        }
    }

    public bool TryReactivateRoute6(float worldX = 0f)
    {
        if (RouteReactivated || SignalsActivated < TotalSignals || (int)CurrentAct < (int)Route6Act.UltimaParada) return false;
        RouteReactivated = true;
        AddScore(3000);
        Publish(Route6EventType.RouteReactivated, "route6-complete", "¡RUTA 6 REACTIVADA!", "El camión vuelve a su recorrido y la salida hacia La Calzada queda abierta.", CurrentScene, worldX);
        return true;
    }

    public IReadOnlyList<Route6Event> DrainEvents()
    {
        var result = new List<Route6Event>(_events.Count);
        while (_events.Count > 0) result.Add(_events.Dequeue());
        return result;
    }

    public Route6MissionSummary GetSummary() => new(
        CurrentAct,
        SignalsActivated,
        TotalSignals,
        StallsCollected,
        MariachisPlayed,
        OrangeCratesSmashed,
        FiestaActivations,
        MaxStreak,
        Score,
        RouteReactivated,
        _actsCompleted[0] && _actsCompleted[1] && _actsCompleted[2] && _actsCompleted[3] && _actsCompleted[4]);

    private void AddFiesta(float amount, int sceneIndex, float worldX)
    {
        if (FiestaTimeRemaining > 0)
        {
            FiestaTimeRemaining = Math.Min(FiestaDurationSeconds + 2.5f, FiestaTimeRemaining + amount * 0.03f);
            return;
        }

        FiestaCharge = Math.Min(FiestaMaximum, FiestaCharge + amount);
        if (FiestaCharge < FiestaMaximum) return;

        FiestaCharge = 0;
        FiestaTimeRemaining = FiestaDurationSeconds;
        FiestaActivations++;
        Publish(Route6EventType.FiestaStarted, $"fiesta-{FiestaActivations}", "¡FIESTA TAPATÍA!", "Imán de cristales y golpe doble durante nueve segundos.", sceneIndex, worldX);
    }

    private void AddStreak(int amount)
    {
        CurrentStreak = Math.Min(5, CurrentStreak + amount);
        MaxStreak = Math.Max(MaxStreak, CurrentStreak);
        StreakTimeRemaining = 7.5f;
    }

    private void AddScore(int amount) => Score += (int)Math.Round(amount * Math.Max(1, CurrentStreak) * (FiestaTimeRemaining > 0 ? 2f : 1f));

    private void Publish(Route6EventType type, string id, string title, string text, int sceneIndex, float worldX)
    {
        _events.Enqueue(new Route6Event(type, id, title, text, sceneIndex, worldX, new Dictionary<string, object?>
        {
            ["act"] = (int)CurrentAct,
            ["signals"] = SignalsActivated,
            ["objective"] = Objective,
            ["fiesta"] = FiestaNormalized
        }));
    }

    private static string ActTitle(Route6Act act) => act switch
    {
        Route6Act.LaSalida => "ACTO I · LA SALIDA",
        Route6Act.ElCentroSeCierra => "ACTO II · EL CENTRO SE CIERRA",
        Route6Act.LaRutaFantasma => "ACTO III · LA RUTA FANTASMA",
        Route6Act.FiestaDeEmergencia => "ACTO IV · FIESTA DE EMERGENCIA",
        Route6Act.UltimaParada => "ACTO V · ÚLTIMA PARADA",
        _ => "RUTA 6"
    };

    private static string ActText(Route6Act act) => act switch
    {
        Route6Act.LaSalida => "La Ruta 6 se está yendo. Activa la primera señal y consigue que el camión vuelva a verte.",
        Route6Act.ElCentroSeCierra => "Los Zopilotes bloquearon los portales. Usa el mariachi y los huacales para abrir el corredor.",
        Route6Act.LaRutaFantasma => "El camión cambió de recorrido. Sigue las paradas azules hasta la Línea 3.",
        Route6Act.FiestaDeEmergencia => "Llena la Fiesta Tapatía para cruzar el mercado y el parque a toda velocidad.",
        Route6Act.UltimaParada => "La Plaza de las Jacarandas está delante. Derrota al guardián y alcanza la Ruta 6.",
        _ => "Sigue la Ruta 6."
    };
}

public sealed record Route6MissionSummary(
    Route6Act Act,
    int SignalsActivated,
    int SignalsTotal,
    int StallsCollected,
    int MariachisPlayed,
    int OrangeCratesSmashed,
    int FiestaActivations,
    int MaxStreak,
    int Score,
    bool RouteReactivated,
    bool AllActsCompleted);
