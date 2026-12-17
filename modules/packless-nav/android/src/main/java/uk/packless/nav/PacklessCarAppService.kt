package uk.packless.nav

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.speech.tts.TextToSpeech
import android.util.Log
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.ScreenManager
import androidx.car.app.Session
import androidx.car.app.SessionInfo
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.MessageTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.car.app.navigation.NavigationManager
import androidx.car.app.navigation.model.MessageInfo
import androidx.car.app.navigation.model.NavigationTemplate
import androidx.car.app.validation.HostValidator
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.core.content.ContextCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.rallista.car.app.compose.ComposableScreen
import com.stadiamaps.ferrostar.car.app.navigation.TurnByTurnNotificationManager
import com.stadiamaps.ferrostar.car.app.template.models.FerrostarRoutingInfo
import com.stadiamaps.ferrostar.car.app.template.models.toCarTravelEstimate
import com.stadiamaps.ferrostar.composeui.config.VisualNavigationViewConfig
import com.stadiamaps.ferrostar.composeui.notification.DefaultForegroundNotificationBuilder
import com.stadiamaps.ferrostar.core.AndroidTtsObserver
import com.stadiamaps.ferrostar.core.AndroidTtsStatusListener
import com.stadiamaps.ferrostar.core.DefaultNavigationViewModel
import com.stadiamaps.ferrostar.core.FerrostarCore
import com.stadiamaps.ferrostar.core.NavigationUiState
import com.stadiamaps.ferrostar.core.annotation.valhalla.valhallaExtendedOSRMAnnotationPublisher
import com.stadiamaps.ferrostar.core.extensions.progress
import com.stadiamaps.ferrostar.core.http.OkHttpClientProvider.Companion.toOkHttpClientProvider
import com.stadiamaps.ferrostar.core.location.NavigationLocationProvider
import com.stadiamaps.ferrostar.core.location.SimulatedLocationProvider
import com.stadiamaps.ferrostar.core.location.toUserLocation
import com.stadiamaps.ferrostar.core.service.FerrostarForegroundServiceManager
import com.stadiamaps.ferrostar.googleplayservices.FusedNavigationLocationProvider
import com.stadiamaps.ferrostar.maplibreui.runtime.navigationCameraOptions
import com.stadiamaps.ferrostar.maplibreui.runtime.rememberNavigationMapState
import com.stadiamaps.ferrostar.ui.maplibre.car.app.CarAppNavigationView
import com.stadiamaps.ferrostar.ui.maplibre.car.app.runtime.SurfaceAreaTracker
import com.stadiamaps.ferrostar.ui.maplibre.car.app.runtime.screenSurfaceState
import com.stadiamaps.ferrostar.ui.maplibre.car.app.runtime.surfaceStableFractionalPadding
import java.time.Duration
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import uniffi.ferrostar.CourseFiltering
import uniffi.ferrostar.DrivingSide
import uniffi.ferrostar.GeographicCoordinate
import uniffi.ferrostar.NavigationControllerConfig
import uniffi.ferrostar.RouteDeviationTracking
import uniffi.ferrostar.TripState
import uniffi.ferrostar.Waypoint
import uniffi.ferrostar.WaypointAdvanceMode
import uniffi.ferrostar.WaypointKind
import uniffi.ferrostar.ValhallaWaypointPreferredSide
import uniffi.ferrostar.ValhallaWaypointProperties
import uniffi.ferrostar.createWaypointWithValhallaProperties
import uniffi.ferrostar.stepAdvanceDistanceEntryAndExit
import uniffi.ferrostar.stepAdvanceDistanceToEndOfStep

/**
 * Android Auto: today's run on the car screen. The driver picks the next stop, PACKLESS Move
 * drives there with our own sat nav, and on arrival it's ticked off with one tap. Stops are only
 * ever added on the phone, when parked.
 */
class PacklessCarAppService : CarAppService() {
  // Android Auto only shows apps from Google Play unless its developer setting "Unknown sources"
  // is on, so allowing all hosts is safe (same as WhichDoor).
  override fun createHostValidator(): HostValidator = HostValidator.ALLOW_ALL_HOSTS_VALIDATOR

  override fun onCreate() {
    super.onCreate()
    // If the car screen ever crashes, keep the reason so it can be shown on the phone (Profile).
    val app = applicationContext
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    if (previous !is CarCrashKeeper) Thread.setDefaultUncaughtExceptionHandler(CarCrashKeeper(app, previous))
  }

  override fun onCreateSession(sessionInfo: SessionInfo): Session = object : Session() {
    override fun onCreateScreen(intent: Intent): Screen = try {
      firstScreen(intent)
    } catch (e: Exception) {
      Log.e(TAG, "car start", e)
      PacklessRunStore.saveCarCrash(carContext, Log.getStackTraceString(e))
      ProblemScreen(carContext)
    }

    private fun firstScreen(intent: Intent): Screen {
      val need = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        .filter { ContextCompat.checkSelfPermission(carContext, it) != PackageManager.PERMISSION_GRANTED }
      if (need.size == 2) try { carContext.requestPermissions(need) { _, _ -> } } catch (e: Exception) { Log.w(TAG, "permissions", e) }
      // "Hey Google, navigate to …" can start us: the run underneath, the request on top.
      val ask = try { PacklessAsk.fromIntent(intent) } catch (e: Exception) { Log.w(TAG, "ask intent", e); null }
      val home: Screen = if (PacklessRunStore.isDriver(carContext)) RunScreen(carContext) else NearMeScreen(carContext, root = true)
      if (ask != null) {
        carContext.getCarService(ScreenManager::class.java).push(home)
        return AskScreen(carContext, ask.first, ask.second)
      }
      return home
    }

    override fun onNewIntent(intent: Intent) {
      val ask = try { PacklessAsk.fromIntent(intent) } catch (e: Exception) { Log.w(TAG, "ask intent", e); null } ?: return
      val screens = carContext.getCarService(ScreenManager::class.java)
      screens.popToRoot()
      screens.push(AskScreen(carContext, ask.first, ask.second))
    }
  }

  companion object { const val TAG = "PacklessCar" }
}

/** Speaks short lines on the car's speakers. */
class CarVoice(carContext: CarContext) : TextToSpeech.OnInitListener {
  companion object {
    private var one: CarVoice? = null
    /** One voice that lives as long as the app, for lines said just before a screen changes. */
    fun shared(c: CarContext): CarVoice = one ?: CarVoice(c).also { one = it }
  }

  private val app = carContext.applicationContext
  private val tts = TextToSpeech(carContext.applicationContext, this)
  private var ready = false
  private var waiting: String? = null
  override fun onInit(status: Int) {
    if (status == TextToSpeech.SUCCESS) { tts.language = Locale.UK; NavVoice.setUp(app, tts); ready = true; waiting?.let { say(it) }; waiting = null }
  }
  fun say(text: String) { if (NavVoice.muted(app)) return; if (ready) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "packless-car") else waiting = text }
  /** After whatever is being said (door countdown lines). */
  fun queue(text: String) { if (NavVoice.muted(app)) return; if (ready) tts.speak(text, TextToSpeech.QUEUE_ADD, null, "packless-car-" + System.nanoTime()) else waiting = (waiting?.let { "$it " } ?: "") + text }
  /** Quiet time after whatever is queued (thinking time in a quiz). */
  fun pause(ms: Long) { if (ready) tts.playSilentUtterance(ms, TextToSpeech.QUEUE_ADD, "packless-quiet-" + System.nanoTime()) }
  /** Stops talking now and drops anything queued. */
  fun stop() { waiting = null; if (ready) tts.stop() }
  fun shutdown() = tts.shutdown()
}

/** The run: stops still to do, next one first. */
class RunScreen(carContext: CarContext) : Screen(carContext) {
  private val voice = CarVoice(carContext)
  private var lastSpokenNext: String? = null

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      // Back on top (after a drive): refresh the list and say what's next.
      override fun onStart(owner: LifecycleOwner) { invalidate() }
      override fun onDestroy(owner: LifecycleOwner) { voice.shutdown() }
    })
  }

  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template {
    val stops = PacklessRunStore.stops(carContext)
    val next = stops.firstOrNull()
    if (next != null && next.id != lastSpokenNext) {
      lastSpokenNext = next.id
      voice.say("Next: ${next.kindLabel.lowercase(Locale.UK)} at ${next.name}" + (next.locker?.let { ", locker $it" } ?: "") + ", ${next.parcelWords}. ${stops.size} to go.")
    }
    val list = ItemList.Builder()
    if (stops.isEmpty()) list.setNoItemsMessage("No stops left. Add stops on your phone when you're parked.")
    stops.take(6).forEachIndexed { i, s ->
      list.addItem(
        Row.Builder()
          .setTitle(if (i == 0) "Next · ${s.name}" else s.name)
          .addText(listOf(s.kindLabel, s.lockerWords, s.parcelWords).filter { it.isNotBlank() }.joinToString(" · ") + if (s.address.isNotBlank() && s.address != s.name) " · ${s.address}" else "")
          .setOnClickListener { drive(s) }
          .build(),
      )
    }
    return ListTemplate.Builder()
      .setTitle(if (stops.isEmpty()) "Today's run" else "Today's run · ${stops.size} to go")
      .setHeaderAction(Action.APP_ICON)
      .setSingleList(list.build())
      .setActionStrip(
        ActionStrip.Builder()
          .addAction(Action.Builder().setTitle("Near me").setOnClickListener { screenManager.push(NearMeScreen(carContext)) }.build())
          .build(),
      )
      .build()
  }

  private fun drive(s: CarStop) {
    if (s.lat == null || s.lon == null) {
      CarToast.makeText(carContext, "No map point for ${s.name}. Use Find it on your phone when parked.", CarToast.LENGTH_LONG).show()
      return
    }
    if (PacklessRunStore.routingUrl(carContext).isBlank()) {
      CarToast.makeText(carContext, "Sat nav isn't set up in this build yet", CarToast.LENGTH_LONG).show()
      return
    }
    screenManager.push(DriveScreen(carContext, s))
  }
}

/** Arrived (or ended early): one tap to tick it off. */
class ArrivedScreen(carContext: CarContext, private val stop: CarStop) : Screen(carContext) {
  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template =
    if (stop.isDropOff) MessageTemplate.Builder("${stop.name}\n${stop.kindLabel}")
      .setTitle("Arrived")
      .setHeaderAction(Action.BACK)
      .addAction(Action.Builder().setTitle("Done").setOnClickListener { screenManager.popToRoot() }.build())
      .build()
    else MessageTemplate.Builder("${stop.name}\n" + listOf(stop.kindLabel, stop.lockerWords, stop.parcelWords).filter { it.isNotBlank() }.joinToString(" · "))
      .setTitle("Arrived")
      .setHeaderAction(Action.BACK)
      .addAction(Action.Builder().setTitle(stop.doneLabel).setOnClickListener { finish("done") }.build())
      .addAction(Action.Builder().setTitle("Couldn't do it").setOnClickListener { finish("failed") }.build())
      .build()

  private fun finish(status: String) {
    PacklessRunStore.record(carContext, stop.id, status)
    screenManager.popToRoot()
    // Straight on to the next stop with a map point.
    val next = PacklessRunStore.stops(carContext).firstOrNull { it.id != stop.id && it.lat != null && it.lon != null }
    if (next != null && PacklessRunStore.routingUrl(carContext).isNotBlank()) screenManager.push(DriveScreen(carContext, next))
  }
}

/** Our own sat nav on the car screen, to one stop. */
class DriveScreen(carContext: CarContext, private val stop: CarStop) : ComposableScreen(carContext) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private var model: DefaultNavigationViewModel? by mutableStateOf(null)
  private var uiState: NavigationUiState? = null
  private var message = "Finding the route to ${stop.name}…"
  private var core: FerrostarCore? = null
  private var tts: AndroidTtsObserver? = null
  private var voiceOut: TidyVoice? = null
  private var bridge: PacklessNavManagerBridge? = null
  private var ended = false
  private val surfaceAreaTracker = SurfaceAreaTracker { surfaceGestureCallback = it }
  private val voice = CarVoice(carContext)
  private var approach: PacklessApproach? by mutableStateOf(null)
  private var road: PacklessRoadInfo? = null
  private val mapMode = PacklessRunStore.mapMode(carContext)
  private val notifications = TurnByTurnNotificationManager(context = carContext, smallIconRes = R.drawable.ic_stat_packless)

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onDestroy(owner: LifecycleOwner) { stopTrip(); voice.shutdown(); scope.cancel() }
    })
    begin()
  }

  private fun begin() {
    val app = carContext.applicationContext
    val loc = NavigationLocationProvider(liveProviding = FusedNavigationLocationProvider(app), simulatedProvider = SimulatedLocationProvider(warpFactor = 2u))
    val newCore = FerrostarCore(
      wellKnownRouteProvider = uniffi.ferrostar.WellKnownRouteProvider.Valhalla(PacklessRunStore.routingUrl(app), "auto"),
      httpClient = OkHttpClient.Builder().callTimeout(Duration.ofSeconds(20)).build().toOkHttpClientProvider(),
      locationProvider = loc,
      navigationControllerConfig = NavigationControllerConfig(
        WaypointAdvanceMode.WaypointWithinRange(40.0),
        stepAdvanceDistanceEntryAndExit(30u, 5u, 32u),
        stepAdvanceDistanceToEndOfStep(10u, 32u),
        RouteDeviationTracking.StaticThreshold(15U, 50.0),
        CourseFiltering.SNAP_TO_ROUTE,
      ),
      foregroundServiceManager = FerrostarForegroundServiceManager(app, DefaultForegroundNotificationBuilder(app)),
    )
    core = newCore
    val speech = AndroidTtsObserver(app, statusObserver = object : AndroidTtsStatusListener {
      override fun onTtsInitialized(tts: TextToSpeech?, status: Int) {
        if (status == TextToSpeech.SUCCESS && tts != null) { tts.language = Locale.UK; NavVoice.setUp(app, tts) }
      }
      override fun onTtsShutdownAndRelease() {}
      override fun onTtsSpeakError(utteranceId: String, status: Int) {}
    })
    tts = speech
    speech.start()
    voiceOut = TidyVoice(speech, app)
    newCore.spokenInstructionObserver = voiceOut

    scope.launch {
      try {
        val here = withContext(Dispatchers.IO) { withTimeoutOrNull(20_000) { loc.lastLocation() ?: loc.locationUpdates(1000L).first() } }
        if (here == null) { fail("Can't find where you are. Check location is on for Reuse Crew."); return@launch }
        val dest = GeographicCoordinate(stop.lat ?: 0.0, stop.lon ?: 0.0)
        val stopPoint = try {
          createWaypointWithValhallaProperties(dest, WaypointKind.BREAK, ValhallaWaypointProperties(preferredSide = ValhallaWaypointPreferredSide.SAME))
        } catch (e: Exception) { Waypoint(coordinate = dest, kind = WaypointKind.BREAK) }
        val routes = withContext(Dispatchers.IO) { newCore.getRoutes(here.toUserLocation(), listOf(stopPoint)) }
        val route = routes.firstOrNull() ?: run { fail("No route found to ${stop.name}."); return@launch }
        val vm = DefaultNavigationViewModel(newCore, valhallaExtendedOSRMAnnotationPublisher())
        newCore.startNavigation(route = route)
        PacklessMusic.resumeAfterDrop(carContext)
        model = vm
        val a = PacklessApproach(scope, dest, listOf(stop.name, stop.address).filter { it.isNotBlank() }.joinToString(", "), stop.door) { voice.queue(it) }
        a.onNear = { PacklessMusic.pauseForDrop(carContext) }
        approach = a
        road = PacklessRoadInfo(scope) { voice.queue(it) }.also { it.start(route, dest) }
        bridge = PacklessNavManagerBridge(
          navigationManager = carContext.getCarService(NavigationManager::class.java),
          context = carContext,
          notificationManager = notifications,
          viewModel = vm,
          onStopNavigation = { scope.launch { screenManager.pop() } },
          isCarForeground = { lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED) },
        ).also { it.start(scope) }
        launch {
          vm.navigationUiState.collect { s ->
            uiState = s
            try { a.update(s) } catch (e: Exception) { Log.w(PacklessCarAppService.TAG, "approach", e) }
            try { road?.update(s) } catch (e: Exception) { Log.w(PacklessCarAppService.TAG, "road info", e) }
            invalidate()
            if (s.tripState is TripState.Complete) arrived()
          }
        }
      } catch (e: Exception) {
        Log.e(PacklessCarAppService.TAG, "Route failed", e)
        fail("Couldn't get a route right now.")
      }
    }
  }

  private fun fail(text: String) {
    message = text
    invalidate()
  }

  private fun arrived() {
    if (ended) return
    stopTrip()
    screenManager.push(ArrivedScreen(carContext, stop))
  }

  private fun stopTrip() {
    if (ended) return
    ended = true
    road?.stop()
    bridge?.stop()
    try { core?.stopNavigation() } catch (e: Exception) { Log.w(PacklessCarAppService.TAG, "stopNavigation", e) }
    tts?.shutdown()
  }

  @Composable
  override fun content() {
    val vm = model
    if (vm == null) {
      Box(Modifier.fillMaxSize().background(Color(0xFF202624)))
      return
    }
    val surfaceArea by screenSurfaceState(surfaceAreaTracker)
    val near = approach?.ahead?.collectAsState()?.value != null
    val mode = mapMode
    val padding = surfaceStableFractionalPadding(surfaceArea?.compositeArea)
    val trackingPadding = surfaceStableFractionalPadding(surfaceArea?.compositeArea, top = 0.5f)
    val cameraOptions = PacklessMap.camera(mode, near).copy(browsingPadding = padding, navigationPadding = trackingPadding)
    val mapState = rememberNavigationMapState(navigationCameraOptions = cameraOptions)
    val target = GeographicCoordinate(stop.lat ?: 0.0, stop.lon ?: 0.0)
    CarAppNavigationView(
      modifier = Modifier.fillMaxSize(),
      styleUrl = PacklessMap.STYLE,
      navigationMapState = mapState,
      navigationCameraOptions = cameraOptions,
      viewModel = vm,
      config = VisualNavigationViewConfig(showMute = false, showZoom = false, showRecenter = false),
      surfaceAreaTracker = surfaceAreaTracker,
      mapContent = { _ ->
        if (PacklessMap.show3d(mode, near)) PacklessBuildings3d()
        PacklessStopMarker(target, tall = PacklessMap.show3d(mode, near))
        stop.doorPoint?.let { PacklessDoorMarker(it) }
      },
    )
  }

  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template {
    val strip = ActionStrip.Builder()
      .addAction(Action.Builder().setTitle(stop.doneLabel).setOnClickListener { arrived() }.build())
      .addAction(Action.Builder().setTitle(if (NavVoice.muted(carContext)) "Voice on" else "Mute").setOnClickListener {
        val now = !NavVoice.muted(carContext)
        voiceOut?.setMuted(now) ?: NavVoice.setMuted(carContext, now)
        if (now) voice.stop()
        CarToast.makeText(carContext, if (now) "Voice off" else "Voice on", CarToast.LENGTH_SHORT).show()
        invalidate()
      }.build())
      .addAction(Action.Builder().setTitle("Stop").setOnClickListener { stopTrip(); screenManager.pop() }.build())
      .build()
    val state = uiState
    val builder = NavigationTemplate.Builder().setActionStrip(strip)
    val trip = state?.tripState
    if (state != null && state.isNavigating() && trip != null) {
      try { FerrostarRoutingInfo.Builder(carContext).setTripState(trip).setBackupDrivingSide(DrivingSide.LEFT).build()?.let { builder.setNavigationInfo(it) } }
      catch (e: Exception) { Log.w(PacklessCarAppService.TAG, "Turn card skipped", e) }
      trip.progress()?.let { builder.setDestinationTravelEstimate(it.toCarTravelEstimate()) }
    } else {
      builder.setNavigationInfo(MessageInfo.Builder(message).build())
    }
    return builder.build()
  }

  private companion object { const val STYLE = "asset://packless-drive-style.json" }
}

/** Saves a crash on the car screen so the phone can show it, then lets Android handle it as normal. */
class CarCrashKeeper(private val app: android.content.Context, private val next: Thread.UncaughtExceptionHandler?) : Thread.UncaughtExceptionHandler {
  override fun uncaughtException(t: Thread, e: Throwable) {
    try { PacklessRunStore.saveCarCrash(app, Log.getStackTraceString(e), now = true) } catch (_: Throwable) {}
    next?.uncaughtException(t, e)
  }
}

/** Shown instead of crashing when the car screen can't start. */
class ProblemScreen(carContext: CarContext) : Screen(carContext) {
  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template =
    MessageTemplate.Builder("The car screen couldn't open. Your run is safe on the phone. Open Profile on the phone to see what went wrong.")
      .setTitle("Reuse Crew")
      .setHeaderAction(Action.APP_ICON)
      .build()
}

/**
 * Builds a car screen, and if anything goes wrong shows a plain message instead of crashing the app
 * (on the car and the phone, which share one process). The reason is kept for Profile on the phone.
 */
fun safely(carContext: CarContext, build: () -> Template): Template = try {
  build()
} catch (e: Exception) {
  Log.e("PacklessCar", "car screen", e)
  PacklessRunStore.saveCarCrash(carContext, Log.getStackTraceString(e))
  MessageTemplate.Builder("Something went wrong on the car screen. Your run is safe on the phone. Open Profile on the phone to see what went wrong.")
    .setTitle("Reuse Crew")
    .setHeaderAction(Action.APP_ICON)
    .build()
}
