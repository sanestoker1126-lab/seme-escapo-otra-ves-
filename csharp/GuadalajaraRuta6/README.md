# Base C# de Guadalajara: Ruta 6

Este módulo contiene la lógica de dominio para portar las mecánicas de Guadalajara a un runtime C# o Unity. El juego actual de este repositorio es JavaScript/Canvas, por lo que estos archivos no sustituyen todavía los sistemas JavaScript existentes.

## Archivos

- `Route6MissionState.cs`: progreso de Ruta 6, cinco actos, señales, Fiesta Tapatía, racha, puntuación y recompensa de ruta completa.
- `Route6CombatSystem.cs`: combatientes, estados, ataques telegrafiados, daño, aturdimiento, fase 2 del jefe, golpe lateral, mariachi y huacal de naranjas.
- `Route6ScriptedEvents.cs`: director de entradas de tramo, subtítulos, audio, cámara, apertura de atajos y reacción a eventos de combate.
- `Route6MainIntegration.cs`: adaptador entre el bucle principal C# y los sistemas anteriores.
- `GuadalajaraRuta6.csproj`: proyecto .NET 8 sin dependencias externas.

## Flujo mínimo

```csharp
var mission = new Route6MissionState();
var combat = new Route6CombatSystem(playerHealth: 6, seed: 62);
var scripted = new Route6ScriptedEvents(mission, combat, presentationSink);

scripted.OnSceneEntered(sceneIndex: 0, worldX: 120f);
scripted.OnSignalActivated(signalIndex: 0, worldX: 260f);

var guardian = combat.Spawn("guardian-jacarandas", CombatantKind.RouteGuardian, 900f, 1f, health: 8);
combat.TryStartBossAttack(guardian.Id);
combat.TryPlayerKickClosest(maxDistance: 180f, maxLaneDistance: 1.2f, boosted: true);
scripted.Tick(deltaTime);

foreach (var ev in mission.DrainEvents())
    Console.WriteLine($"{ev.Title}: {ev.Text}");
```

## Integración con el juego principal

El juego principal implementa `IRoute6MainSystem` y conserva una sola instancia de `Route6MainIntegration` durante la misión:

```csharp
private Route6MainIntegration _route6 = null!;

void StartGuadalajara()
{
    _route6 = new Route6MainIntegration(this, playerHealth: 6, seed: 62);
    _route6.Start();
}

void UpdateGameplay(float deltaTime)
{
    _route6.Update(deltaTime);
}

void OnSceneChanged(int sceneIndex, float worldX)
{
    _route6.OnSceneChanged(sceneIndex, worldX);
}

void OnBlueSignal(int index, float worldX)
{
    _route6.OnBlueSignalActivated(index, worldX);
}
```

El adaptador expone métodos para registrar enemigos, resolver ataques de Sofía, golpes enemigos, puestos, mariachis, huacales y la derrota del Guardián. El sistema principal solo debe traducir sus objetos visuales y de audio a los métodos de `IRoute6MainSystem`.

## Contrato del adaptador visual

`IRoute6EventSink` deja el runtime desacoplado de Unity. Una implementación concreta puede conectar:

- `ShowSubtitle` con Canvas, UI Toolkit o un sistema de diálogo.
- `PlayCue` con AudioSource o middleware de audio.
- `SetRouteSign` con las señales azules del escenario.
- `OpenShortcut` con puertas, atajos y plataformas.
- `SetCameraFocus` con Cinemachine o una cámara propia.

## Reglas de diseño implementadas

- Las señales activadas alimentan el progreso principal y la barra Fiesta Tapatía.
- Los actos se activan al entrar en los tramos 0, 4, 8, 12 y 16.
- Los ataques enemigos tienen aviso, ejecución y recuperación.
- El Guardián de las Jacarandas cambia a fase 2 al llegar a la mitad de su vida.
- Mariachi aturde en área y el huacal causa daño de área.
- La Ruta 6 solo se reactiva después del último acto y con todas las señales activadas.
