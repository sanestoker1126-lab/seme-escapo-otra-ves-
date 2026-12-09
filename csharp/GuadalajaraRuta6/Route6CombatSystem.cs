using System;
using System.Collections.Generic;
using System.Linq;

namespace SeMeFueElCamion.GuadalajaraRuta6;

public enum CombatantKind
{
    Sofia,
    Zopilote,
    DogOwner,
    RouteGuardian,
    Civilian
}

public enum CombatState
{
    Idle,
    Chasing,
    Telegraphing,
    Attacking,
    Stunned,
    Defeated,
    Invulnerable
}

public enum AttackKind
{
    None,
    Ram,
    Throw,
    Sweep,
    Charge
}

public sealed class Combatant
{
    public Combatant(string id, CombatantKind kind, float x, float lane, int maxHealth)
    {
        Id = id;
        Kind = kind;
        X = x;
        Lane = lane;
        MaxHealth = maxHealth;
        Health = maxHealth;
        State = CombatState.Idle;
    }

    public string Id { get; }
    public CombatantKind Kind { get; }
    public float X { get; set; }
    public float Lane { get; set; }
    public int MaxHealth { get; }
    public int Health { get; private set; }
    public CombatState State { get; private set; }
    public AttackKind CurrentAttack { get; private set; }
    public float TelegraphRemaining { get; private set; }
    public float StunRemaining { get; private set; }
    public float InvulnerabilityRemaining { get; private set; }
    public float AttackCooldown { get; private set; }
    public int Phase { get; private set; } = 1;

    public bool IsAlive => Health > 0 && State != CombatState.Defeated;
    public bool IsBoss => Kind == CombatantKind.RouteGuardian || Kind == CombatantKind.DogOwner;

    public void BeginTelegraph(AttackKind attack, float duration)
    {
        if (!IsAlive || StunRemaining > 0 || InvulnerabilityRemaining > 0) return;
        CurrentAttack = attack;
        TelegraphRemaining = Math.Max(0.05f, duration);
        State = CombatState.Telegraphing;
    }

    public void SetAttackCooldown(float seconds) => AttackCooldown = Math.Max(0, seconds);

    public void Tick(float deltaTime)
    {
        if (deltaTime <= 0) return;
        AttackCooldown = Math.Max(0, AttackCooldown - deltaTime);
        InvulnerabilityRemaining = Math.Max(0, InvulnerabilityRemaining - deltaTime);

        if (StunRemaining > 0)
        {
            StunRemaining = Math.Max(0, StunRemaining - deltaTime);
            if (StunRemaining == 0 && IsAlive) State = CombatState.Chasing;
            return;
        }

        if (TelegraphRemaining > 0)
        {
            TelegraphRemaining = Math.Max(0, TelegraphRemaining - deltaTime);
            if (TelegraphRemaining == 0 && IsAlive) State = CombatState.Attacking;
        }
    }

    public void ResolveAttack()
    {
        if (State != CombatState.Attacking || !IsAlive) return;
        State = CombatState.Chasing;
        CurrentAttack = AttackKind.None;
        SetAttackCooldown(IsBoss ? 1.25f : 1.8f);
    }

    public bool TryDamage(int amount, string source, out CombatEvent? combatEvent)
    {
        combatEvent = null;
        if (!IsAlive || amount <= 0 || InvulnerabilityRemaining > 0) return false;

        Health = Math.Max(0, Health - amount);
        InvulnerabilityRemaining = IsBoss ? 0.28f : 0.16f;
        State = Health == 0 ? CombatState.Defeated : CombatState.Stunned;
        StunRemaining = Health == 0 ? 0 : 0.45f;

        if (IsBoss && Health > 0 && Health <= MaxHealth / 2 && Phase == 1)
        {
            Phase = 2;
            combatEvent = new CombatEvent("boss-phase-2", Id, CombatEventType.BossPhaseChanged, source, Health);
        }
        else
        {
            combatEvent = new CombatEvent(
                Health == 0 ? "enemy-defeated" : "enemy-hit",
                Id,
                Health == 0 ? CombatEventType.Defeated : CombatEventType.Damaged,
                source,
                Health);
        }

        return true;
    }

    public bool TryStun(float duration, string source, out CombatEvent? combatEvent)
    {
        combatEvent = null;
        if (!IsAlive || IsBoss && InvulnerabilityRemaining > 0) return false;
        StunRemaining = Math.Max(StunRemaining, duration);
        TelegraphRemaining = 0;
        State = CombatState.Stunned;
        combatEvent = new CombatEvent("enemy-stunned", Id, CombatEventType.Stunned, source, Health);
        return true;
    }
}

public enum CombatEventType
{
    Damaged,
    Stunned,
    Defeated,
    BossPhaseChanged,
    PlayerHurt,
    ParrySuccess,
    AttackMissed
}

public sealed record CombatEvent(string Id, string CombatantId, CombatEventType Type, string Source, int RemainingHealth);

public sealed class Route6CombatSystem
{
    private readonly Dictionary<string, Combatant> _combatants = new(StringComparer.Ordinal);
    private readonly Queue<CombatEvent> _events = new();
    private readonly Random _random;

    public Route6CombatSystem(int seed = 6) : this(6, seed) { }

    public int PlayerHealth { get; private set; } = 6;
    public int PlayerMaxHealth { get; }
    public float PlayerInvulnerabilityRemaining { get; private set; }
    public float PlayerX { get; set; }
    public float PlayerLane { get; set; } = 1;
    public float PlayerStunTime { get; private set; }

    public Route6CombatSystem(int playerHealth, int seed = 6)
    {
        PlayerMaxHealth = Math.Max(1, playerHealth);
        PlayerHealth = PlayerMaxHealth;
        _random = new Random(seed);
    }

    public IReadOnlyCollection<Combatant> Combatants => _combatants.Values;
    public bool IsPlayerDefeated => PlayerHealth <= 0;

    public Combatant Spawn(string id, CombatantKind kind, float x, float lane, int health)
    {
        var combatant = new Combatant(id, kind, x, lane, health);
        _combatants[id] = combatant;
        return combatant;
    }

    public void Tick(float deltaTime)
    {
        PlayerInvulnerabilityRemaining = Math.Max(0, PlayerInvulnerabilityRemaining - deltaTime);
        PlayerStunTime = Math.Max(0, PlayerStunTime - deltaTime);
        foreach (var combatant in _combatants.Values) combatant.Tick(deltaTime);
    }

    public bool TryPlayerAttack(string targetId, int baseDamage, bool boosted, string source = "sofia-attack")
    {
        if (!_combatants.TryGetValue(targetId, out var target) || !target.IsAlive) return false;
        var damage = boosted ? Math.Max(2, baseDamage * 2) : Math.Max(1, baseDamage);
        return target.TryDamage(damage, source, out var combatEvent) && Enqueue(combatEvent);
    }

    public bool TryPlayerKickClosest(float maxDistance, float maxLaneDistance, bool boosted)
    {
        var target = _combatants.Values
            .Where(c => c.IsAlive && Math.Abs(c.X - PlayerX) <= maxDistance && Math.Abs(c.Lane - PlayerLane) <= maxLaneDistance)
            .OrderBy(c => Math.Abs(c.X - PlayerX))
            .FirstOrDefault();
        return target != null && TryPlayerAttack(target.Id, 1, boosted, "sofia-kick");
    }

    public bool TryMariachiStun(float x, float radius, float duration = 2.6f)
    {
        var affected = false;
        foreach (var target in _combatants.Values.Where(c => c.IsAlive && Math.Abs(c.X - x) <= radius))
        {
            affected |= target.TryStun(duration, "mariachi", out var combatEvent);
            Enqueue(combatEvent);
        }
        return affected;
    }

    public bool TryOrangeCrateBurst(float x, float radius, int damage = 1)
    {
        var affected = false;
        foreach (var target in _combatants.Values.Where(c => c.IsAlive && Math.Abs(c.X - x) <= radius))
        {
            affected |= target.TryDamage(Math.Max(1, damage), "orange-crate", out var combatEvent);
            Enqueue(combatEvent);
        }
        return affected;
    }

    public bool TryResolveEnemyAttack(string attackerId, float hitDistance, float hitLaneDistance, int damage = 1)
    {
        if (!_combatants.TryGetValue(attackerId, out var attacker) || !attacker.IsAlive || attacker.State != CombatState.Attacking)
            return false;

        attacker.ResolveAttack();
        var hit = Math.Abs(attacker.X - PlayerX) <= hitDistance && Math.Abs(attacker.Lane - PlayerLane) <= hitLaneDistance;
        if (!hit)
        {
            Enqueue(new CombatEvent("attack-missed", attackerId, CombatEventType.AttackMissed, "enemy-attack", attacker.Health));
            return false;
        }

        if (PlayerInvulnerabilityRemaining > 0 || PlayerStunTime > 0)
        {
            Enqueue(new CombatEvent("parry-success", attackerId, CombatEventType.ParrySuccess, "sofia-invulnerable", attacker.Health));
            return false;
        }

        PlayerHealth = Math.Max(0, PlayerHealth - Math.Max(1, damage));
        PlayerInvulnerabilityRemaining = 1.2f;
        PlayerStunTime = 0.35f;
        Enqueue(new CombatEvent("player-hurt", attackerId, CombatEventType.PlayerHurt, "enemy-attack", PlayerHealth));
        return true;
    }

    public bool TryStartBossAttack(string bossId)
    {
        if (!_combatants.TryGetValue(bossId, out var boss) || !boss.IsBoss || !boss.IsAlive) return false;
        if (boss.AttackCooldown > 0 || boss.TelegraphRemaining > 0 || boss.StunRemaining > 0) return false;
        var attack = boss.Phase == 2 && _random.NextDouble() > 0.5 ? AttackKind.Sweep : AttackKind.Charge;
        boss.BeginTelegraph(attack, boss.Phase == 2 ? 0.65f : 0.9f);
        return true;
    }

    public IReadOnlyList<CombatEvent> DrainEvents()
    {
        var result = new List<CombatEvent>(_events.Count);
        while (_events.Count > 0) result.Add(_events.Dequeue());
        return result;
    }

    private bool Enqueue(CombatEvent? combatEvent)
    {
        if (combatEvent == null) return false;
        _events.Enqueue(combatEvent);
        return true;
    }
}
