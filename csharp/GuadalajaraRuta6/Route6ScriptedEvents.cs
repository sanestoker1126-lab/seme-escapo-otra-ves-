using System;
using System.Collections.Generic;

namespace SeMeFueElCamion.GuadalajaraRuta6;

public sealed record Route6TriggerContext(
    int SceneIndex,
    float WorldX,
    bool IsCheckpoint,
    bool IsPlayerAlive,
    Route6MissionState Mission,
    Route6CombatSystem Combat);

public interface IRoute6EventSink
{
    void ShowSubtitle(string title, string text, float seconds);
    void PlayCue(string cueId);
    void SetRouteSign(int sceneIndex, bool active);
    void OpenShortcut(string shortcutId);
    void SetCameraFocus(float worldX, float seconds);
}

public sealed class Route6ScriptedEvents
{
    private readonly Route6MissionState _mission;
    private readonly Route6CombatSystem _combat;
    private readonly IRoute6EventSink _sink;
    private readonly HashSet<int> _firedScenes = new();
    private readonly HashSet<string> _openedShortcuts = new(StringComparer.Ordinal);

    public Route6ScriptedEvents(Route6MissionState mission, Route6CombatSystem combat, IRoute6EventSink sink)
    {
        _mission = mission ?? throw new ArgumentNullException(nameof(mission));
        _combat = combat ?? throw new ArgumentNullException(nameof(combat));
        _sink = sink ?? throw new ArgumentNullException(nameof(sink));
    }

    public void OnSceneEntered(int sceneIndex, float worldX)
    {
        _mission.EnterScene(sceneIndex, worldX);
        if (!_firedScenes.Add(sceneIndex)) return;

        switch (sceneIndex)
        {
            case 0:
                Act("ACTO I · LA SALIDA", "La Ruta 6 se está yendo. Activa la primera señal y sigue el rastro del camión.", "route6_horn");
                break;
            case 4:
                Act("ACTO II · EL CENTRO SE CIERRA", "Los Zopilotes bloquearon los portales. El mariachi puede abrir el corredor.", "city_bells");
                OpenShortcut("portales-superior");
                break;
            case 8:
                Act("ACTO III · LA RUTA FANTASMA", "La señal desapareció bajo tierra. Cruza la terminal y encuentra la salida de la Línea 3.", "train_warning");
                OpenShortcut("linea-3-refugio");
                break;
            case 12:
                Act("ACTO IV · FIESTA DE EMERGENCIA", "El mercado es la última ayuda de la ciudad. Encadena acciones para llenar la Fiesta Tapatía.", "fiesta_start");
                OpenShortcut("mercado-cadena");
                break;
            case 16:
                Act("ACTO V · ÚLTIMA PARADA", "Todas las señales apuntan a la Plaza de las Jacarandas. El guardián protege el desvío.", "jacaranda_wind");
                OpenShortcut("plaza-arena");
                break;
        }
    }

    public void OnSignalActivated(int signalIndex, float worldX)
    {
        if (!_mission.ActivateSignal(signalIndex, worldX)) return;
        _sink.SetRouteSign(signalIndex, true);
        _sink.PlayCue("route_signal");

        if (signalIndex == 3) OpenShortcut("centro-balcones");
        if (signalIndex == 7) OpenShortcut("portales-kiosco");
        if (signalIndex == 11) OpenShortcut("linea-3-salida");
        if (signalIndex == 15) OpenShortcut("barranca-descenso");
    }

    public void OnFinalGuardianDefeated(float worldX)
    {
        _sink.PlayCue("route6_reactivated");
        _sink.SetCameraFocus(worldX, 2.5f);
        _sink.ShowSubtitle("¡RUTA 6 REACTIVADA!", "Las señales se encienden en cadena. El camión vuelve a su recorrido y la salida hacia La Calzada queda abierta.", 4.5f);
        _mission.TryReactivateRoute6(worldX);
    }

    public void Tick(float deltaTime)
    {
        _mission.Tick(deltaTime);
        _combat.Tick(deltaTime);
        FlushCombatEvents();
    }

    private void FlushCombatEvents()
    {
        foreach (var combatEvent in _combat.DrainEvents())
        {
            switch (combatEvent.Type)
            {
                case CombatEventType.BossPhaseChanged:
                    _sink.PlayCue("boss_phase");
                    _sink.ShowSubtitle("EL GUARDIÁN CAMBIA DE FASE", "Ya no protege la plaza: ahora intenta cerrar todas las salidas.", 2.6f);
                    break;
                case CombatEventType.Defeated:
                    _sink.PlayCue("enemy_defeated");
                    break;
                case CombatEventType.PlayerHurt:
                    _sink.PlayCue("player_hurt");
                    break;
                case CombatEventType.ParrySuccess:
                    _sink.PlayCue("parry");
                    break;
            }
        }
    }

    private void Act(string title, string text, string cue)
    {
        _sink.PlayCue(cue);
        _sink.ShowSubtitle(title, text, 4.2f);
    }

    private void OpenShortcut(string shortcutId)
    {
        if (!_openedShortcuts.Add(shortcutId)) return;
        _sink.OpenShortcut(shortcutId);
    }
}
