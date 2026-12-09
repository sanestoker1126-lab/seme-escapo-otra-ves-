using System;
using System.Collections.Generic;

namespace SeMeFueElCamion.GuadalajaraRuta6;

/// <summary>
/// Puerta mínima que debe implementar el juego principal.
/// El adaptador no depende de Unity, MonoGame ni de un sistema concreto de UI.
/// </summary>
public interface IRoute6MainSystem
{
    bool IsGameplayActive { get; }
    int CurrentSceneIndex { get; }
    float PlayerWorldX { get; }
    float PlayerLane { get; }
    int PlayerHealth { get; }

    void SetPlayerHealth(int health);
    void AddScore(int points);
    void SetMissionObjective(string objective);
    void ShowSubtitle(string title, string text, float seconds);
    void PlayAudioCue(string cueId);
    void ActivateRouteSign(int signalIndex);
    void OpenRouteShortcut(string shortcutId);
    void FocusCamera(float worldX, float seconds);
    void SetFiestaMode(bool enabled, float remainingSeconds);
    void OnRoute6Completed(Route6MissionSummary summary);
}

/// <summary>
/// Adaptador de alto nivel para el bucle principal del juego.
/// Se instancia una vez al iniciar la misión Guadalajara y se actualiza cada frame.
/// </summary>
public sealed class Route6MainIntegration : IRoute6EventSink
{
    private readonly IRoute6MainSystem _main;
    private readonly Dictionary<string, Combatant> _enemies = new(StringComparer.Ordinal);

    public Route6MainIntegration(IRoute6MainSystem main, int playerHealth = 6, int seed = 62)
    {
        _main = main ?? throw new ArgumentNullException(nameof(main));
        Mission = new Route6MissionState();
        Combat = new Route6CombatSystem(playerHealth, seed);
        Events = new Route6ScriptedEvents(Mission, Combat, this);
    }

    public Route6MissionState Mission { get; }
    public Route6CombatSystem Combat { get; }
    public Route6ScriptedEvents Events { get; }

    public void Start()
    {
        Combat.PlayerX = _main.PlayerWorldX;
        Combat.PlayerLane = _main.PlayerLane;
        Events.OnSceneEntered(_main.CurrentSceneIndex, _main.PlayerWorldX);
        SyncMainState();
    }

    public void Update(float deltaTime)
    {
        if (!_main.IsGameplayActive || deltaTime <= 0) return;

        Combat.PlayerX = _main.PlayerWorldX;
        Combat.PlayerLane = _main.PlayerLane;
        Events.Tick(deltaTime);
        SyncMainState();
    }

    public void OnSceneChanged(int sceneIndex, float worldX)
    {
        Events.OnSceneEntered(sceneIndex, worldX);
        SyncMainState();
    }

    public void OnBlueSignalActivated(int signalIndex, float worldX)
    {
        Events.OnSignalActivated(signalIndex, worldX);
        SyncMainState();
    }

    public void OnTejuinoOrStallCollected(string stallType, float worldX)
    {
        Mission.CollectStall(stallType, worldX);
        SyncMainState();
    }

    public void OnMariachiPlayed(float worldX, int stunnedEnemies)
    {
        Mission.PlayMariachi(worldX, stunnedEnemies);
        SyncMainState();
    }

    public void OnOrangeCrateSmashed(float worldX, int affectedEnemies)
    {
        Mission.SmashOrangeCrate(worldX, affectedEnemies);
        SyncMainState();
    }

    public Combatant RegisterEnemy(string id, CombatantKind kind, float worldX, float lane, int health)
    {
        var enemy = Combat.Spawn(id, kind, worldX, lane, health);
        _enemies[id] = enemy;
        return enemy;
    }

    public bool OnPlayerAttack(string enemyId, int baseDamage, bool boosted)
    {
        var accepted = Combat.TryPlayerAttack(enemyId, baseDamage, boosted);
        SyncMainState();
        return accepted;
    }

    public bool OnPlayerKick(float maxDistance, float maxLaneDistance, bool boosted)
    {
        var accepted = Combat.TryPlayerKickClosest(maxDistance, maxLaneDistance, boosted);
        SyncMainState();
        return accepted;
    }

    public bool OnEnemyAttackResolved(string enemyId, float hitDistance, float hitLaneDistance, int damage = 1)
    {
        var hitPlayer = Combat.TryResolveEnemyAttack(enemyId, hitDistance, hitLaneDistance, damage);
        SyncMainState();
        return hitPlayer;
    }

    public bool OnFinalGuardianDefeated(float worldX)
    {
        Events.OnFinalGuardianDefeated(worldX);
        var summary = Mission.GetSummary();
        if (!summary.RouteReactivated) return false;
        _main.OnRoute6Completed(summary);
        return true;
    }

    public IReadOnlyList<Route6Event> DrainMissionEvents() => Mission.DrainEvents();
    public IReadOnlyList<CombatEvent> DrainCombatEvents() => Combat.DrainEvents();

    private void SyncMainState()
    {
        _main.SetPlayerHealth(Combat.PlayerHealth);
        _main.SetMissionObjective(Mission.Objective);
        _main.SetFiestaMode(Mission.FiestaTimeRemaining > 0, Mission.FiestaTimeRemaining);
    }

    void IRoute6EventSink.ShowSubtitle(string title, string text, float seconds) => _main.ShowSubtitle(title, text, seconds);
    void IRoute6EventSink.PlayCue(string cueId) => _main.PlayAudioCue(cueId);
    void IRoute6EventSink.SetRouteSign(int sceneIndex, bool active)
    {
        if (active) _main.ActivateRouteSign(sceneIndex);
    }
    void IRoute6EventSink.OpenShortcut(string shortcutId) => _main.OpenRouteShortcut(shortcutId);
    void IRoute6EventSink.SetCameraFocus(float worldX, float seconds) => _main.FocusCamera(worldX, seconds);
}
