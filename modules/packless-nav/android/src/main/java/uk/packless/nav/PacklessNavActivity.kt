package uk.packless.nav

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.stadiamaps.ferrostar.composeui.config.VisualNavigationViewConfig
import com.stadiamaps.ferrostar.composeui.notification.DefaultForegroundNotificationBuilder
import com.stadiamaps.ferrostar.composeui.runtime.KeepScreenOnDisposableEffect
import com.stadiamaps.ferrostar.core.AndroidTtsObserver
import com.stadiamaps.ferrostar.core.AndroidTtsStatusListener
import com.stadiamaps.ferrostar.core.DefaultNavigationViewModel
import com.stadiamaps.ferrostar.core.FerrostarCore
import com.stadiamaps.ferrostar.core.annotation.valhalla.valhallaExtendedOSRMAnnotationPublisher
import com.stadiamaps.ferrostar.core.http.OkHttpClientProvider.Companion.toOkHttpClientProvider
import com.stadiamaps.ferrostar.core.location.NavigationLocationProvider
import com.stadiamaps.ferrostar.core.location.SimulatedLocationProvider
import com.stadiamaps.ferrostar.core.location.toUserLocation
import com.stadiamaps.ferrostar.core.service.FerrostarForegroundServiceManager
import com.stadiamaps.ferrostar.googleplayservices.FusedNavigationLocationProvider
import com.stadiamaps.ferrostar.maplibreui.runtime.navigationCameraOptions
import com.stadiamaps.ferrostar.maplibreui.runtime.rememberNavigationMapState
import com.stadiamaps.ferrostar.maplibreui.views.DynamicallyOrientingNavigationView
import java.time.Duration
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import org.maplibre.compose.style.BaseStyle
import uniffi.ferrostar.CourseFiltering
import uniffi.ferrostar.GeographicCoordinate
import uniffi.ferrostar.NavigationControllerConfig
import uniffi.ferrostar.RouteDeviationTracking
import uniffi.ferrostar.TripState
import uniffi.ferrostar.Waypoint
import uniffi.ferrostar.WaypointAdvanceMode
import uniffi.ferrostar.WaypointKind
import uniffi.ferrostar.WellKnownRouteProvider
import uniffi.ferrostar.ValhallaWaypointPreferredSide
import uniffi.ferrostar.ValhallaWaypointProperties
import uniffi.ferrostar.createWaypointWithValhallaProperties
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import uniffi.ferrostar.stepAdvanceDistanceEntryAndExit
import uniffi.ferrostar.stepAdvanceDistanceToEndOfStep

/**
 * Full-screen turn-by-turn navigation to one destination, with spoken directions.
 * Location is used only while this screen is open (a location foreground service keeps it
 * going if the phone locks). Nothing about the trip is stored or sent anywhere except the
 * route request to our routing server.
 */
class PacklessNavActivity : ComponentActivity(), AndroidTtsStatusListener {
  private var core: FerrostarCore? = null
  private var tts: AndroidTtsObserver? = null
  private var provider: NavigationLocationProvider? = null
  private val model = mutableStateOf<DefaultNavigationViewModel?>(null)
  private val status = mutableStateOf("Finding your route…")
  private var finished = false
  private var speaker: TextToSpeech? = null
  private var approach: PacklessApproach? = null
  private val approachState = mutableStateOf<PacklessApproach?>(null)
  private val roadState = mutableStateOf<PacklessRoadInfo?>(null)
  private val mapMode: MapMode by lazy { MapMode.from(intent.getStringExtra("mapMode")) }
  private var destination: GeographicCoordinate? = null
  private val doorPoint: GeographicCoordinate? by lazy {
    val la = intent.getDoubleExtra("doorLat", 0.0); val lo = intent.getDoubleExtra("doorLon", 0.0)
    if (la == 0.0 && lo == 0.0) null else GeographicCoordinate(la, lo)
  }

  /** Our own lines (door countdown), queued after the turn instructions rather than over them. */
  private fun say(text: String) {
    if (NavVoice.muted(this)) return
    speaker?.speak(text, TextToSpeech.QUEUE_ADD, null, "packless-door-" + System.nanoTime())
  }

  private val musicPlaying = mutableStateOf(false)

  /** "Play something upbeat", "next", "pause": Android's own speech box, so this app never records audio. */
  private val askSpeech = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
    val words = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() ?: return@registerForActivityResult
    PacklessMusic.act(this, words)?.let { say(it) }
    musicPlaying.value = PacklessMusic.isPlaying(this)
  }

  private fun askMusic() {
    val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-GB")
      .putExtra(RecognizerIntent.EXTRA_PROMPT, "Say what to play, or next, or pause")
    try { askSpeech.launch(i) } catch (e: Exception) { say("Voice isn't available on this phone.") }
  }

  private val askLocation = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
    if (granted[Manifest.permission.ACCESS_FINE_LOCATION] == true || granted[Manifest.permission.ACCESS_COARSE_LOCATION] == true) begin()
    else end("no_location")
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContent {
      val vm = model.value
      KeepScreenOnDisposableEffect()
      if (vm == null) {
        Box(Modifier.fillMaxSize().background(Color(0xFF202624)), contentAlignment = Alignment.Center) {
          Text(status.value, color = Color(0xFFF7F8F4), fontSize = 20.sp, fontWeight = FontWeight.Bold)
        }
      } else {
        val ahead = approachState.value?.ahead?.collectAsState()?.value
        val near = ahead != null
        val camera = PacklessMap.camera(mapMode, near)
        val mapState = rememberNavigationMapState(navigationCameraOptions = camera)
        val target = destination
        Box(Modifier.fillMaxSize()) {
          DynamicallyOrientingNavigationView(
            modifier = Modifier.fillMaxSize(),
            baseStyle = BaseStyle.Uri(PacklessMap.STYLE),
            navigationMapState = mapState,
            navigationCameraOptions = camera,
            viewModel = vm,
            config = VisualNavigationViewConfig(showMute = true, showZoom = false),
            onTapExit = { end("exited") },
            mapContent = { _ ->
              if (PacklessMap.show3d(mapMode, near)) PacklessBuildings3d()
              target?.let { PacklessStopMarker(it, tall = PacklessMap.show3d(mapMode, near)) }
              doorPoint?.let { PacklessDoorMarker(it) }
            },
          )
          ahead?.let { StopCard(it, Modifier.align(Alignment.BottomCenter).padding(bottom = 170.dp, start = 16.dp, end = 16.dp)) }
          val roadAhead = roadState.value?.ahead?.collectAsState()?.value
          if (ahead == null && roadAhead != null) RoadCard(roadAhead, Modifier.align(Alignment.BottomCenter).padding(bottom = 170.dp, start = 16.dp, end = 16.dp))
          MusicButtons(
            playing = musicPlaying.value,
            onPlayPause = { PacklessMusic.playPause(this@PacklessNavActivity); musicPlaying.value = !musicPlaying.value },
            onNext = { PacklessMusic.next(this@PacklessNavActivity) },
            onAsk = { askMusic() },
            modifier = Modifier.align(Alignment.CenterEnd).padding(end = 12.dp),
          )
          Text(
            intent.getStringExtra("name").orEmpty(),
            color = Color(0xFFA3E635),
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier
              .align(Alignment.BottomCenter)
              .padding(bottom = 120.dp)
              .background(Color(0xE6202624), RoundedCornerShape(12.dp))
              .padding(horizontal = 14.dp, vertical = 8.dp),
          )
        }
      }
    }

    val needed = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
    if (Build.VERSION.SDK_INT >= 33) needed += Manifest.permission.POST_NOTIFICATIONS
    val hasLocation = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    if (hasLocation) begin() else askLocation.launch(needed.toTypedArray())
  }

  private fun begin() {
    val routingUrl = intent.getStringExtra("routingUrl").orEmpty()
    val dest = GeographicCoordinate(intent.getDoubleExtra("lat", 0.0), intent.getDoubleExtra("lon", 0.0))
    destination = dest
    val simulate = intent.getBooleanExtra("simulate", false)
    val loc = NavigationLocationProvider(
      liveProviding = FusedNavigationLocationProvider(this),
      simulatedProvider = SimulatedLocationProvider(warpFactor = 2u),
    )
    provider = loc
    val newCore = FerrostarCore(
      wellKnownRouteProvider = WellKnownRouteProvider.Valhalla(routingUrl, "auto"),
      httpClient = OkHttpClient.Builder().callTimeout(Duration.ofSeconds(20)).build().toOkHttpClientProvider(),
      locationProvider = loc,
      navigationControllerConfig = NavigationControllerConfig(
        WaypointAdvanceMode.WaypointWithinRange(40.0),
        stepAdvanceDistanceEntryAndExit(30u, 5u, 32u),
        stepAdvanceDistanceToEndOfStep(10u, 32u),
        RouteDeviationTracking.StaticThreshold(15U, 50.0),
        CourseFiltering.SNAP_TO_ROUTE,
      ),
      foregroundServiceManager = FerrostarForegroundServiceManager(applicationContext, DefaultForegroundNotificationBuilder(applicationContext)),
    )
    core = newCore
    val speech = AndroidTtsObserver(applicationContext, statusObserver = this)
    tts = speech
    speech.start()
    newCore.spokenInstructionObserver = TidyVoice(speech, applicationContext)

    lifecycleScope.launch(Dispatchers.IO) {
      try {
        val here = withTimeoutOrNull(20_000) { loc.lastLocation() ?: loc.locationUpdates(1000L).first() }
        if (here == null) { withContext(Dispatchers.Main) { end("no_location") }; return@launch }
        // Arrive on the kerb side where the road allows it (same as WhichDoor).
        val stop = try {
          createWaypointWithValhallaProperties(dest, WaypointKind.BREAK, ValhallaWaypointProperties(preferredSide = ValhallaWaypointPreferredSide.SAME))
        } catch (e: Exception) { Waypoint(coordinate = dest, kind = WaypointKind.BREAK) }
        val routes = newCore.getRoutes(here.toUserLocation(), listOf(stop))
        withContext(Dispatchers.Main) {
          val route = routes.firstOrNull()
          if (route == null) { end("no_route"); return@withContext }
          if (simulate) loc.enableSimulationOn(route)
          val vm = DefaultNavigationViewModel(newCore, valhallaExtendedOSRMAnnotationPublisher())
          newCore.startNavigation(route = route)
          model.value = vm
          PacklessMusic.resumeAfterDrop(this@PacklessNavActivity)
          musicPlaying.value = PacklessMusic.isPlaying(this@PacklessNavActivity)
          val label = listOf(intent.getStringExtra("name").orEmpty(), intent.getStringExtra("address").orEmpty()).filter { it.isNotBlank() }.joinToString(", ")
          val a = PacklessApproach(lifecycleScope, dest, label, intent.getStringExtra("door")?.takeIf { it.isNotBlank() }) { say(it) }
          a.onNear = { PacklessMusic.pauseForDrop(this@PacklessNavActivity) }
          approach = a
          approachState.value = a
          val road = PacklessRoadInfo(lifecycleScope) { say(it) }
          roadState.value = road
          road.start(route, dest)
          lifecycleScope.launch {
            vm.navigationUiState.collect { s ->
              try { a.update(s) } catch (e: Exception) { Log.w(TAG, "approach", e) }
              try { road.update(s) } catch (e: Exception) { Log.w(TAG, "road info", e) }
            }
          }
          lifecycleScope.launch {
            newCore.state.collect { s -> if (s.tripState is TripState.Complete) end("arrived") }
          }
        }
      } catch (e: Exception) {
        Log.e(TAG, "Route failed", e)
        withContext(Dispatchers.Main) { end("no_route") }
      }
    }
  }

  private fun end(result: String) {
    if (finished) return
    finished = true
    roadState.value?.stop()
    try { core?.stopNavigation() } catch (e: Exception) { Log.w(TAG, "stopNavigation", e) }
    tts?.shutdown()
    setResult(if (result == "arrived") RESULT_OK else RESULT_CANCELED, Intent().putExtra("result", result))
    finish()
  }

  override fun onDestroy() {
    if (!finished) {
      try { core?.stopNavigation() } catch (_: Exception) {}
      tts?.shutdown()
    }
    super.onDestroy()
  }

  override fun onTtsInitialized(tts: TextToSpeech?, status: Int) {
    if (status == TextToSpeech.SUCCESS) { tts?.language = Locale.UK; tts?.let { NavVoice.setUp(this, it) }; speaker = tts }
  }

  override fun onTtsShutdownAndRelease() {}

  override fun onTtsSpeakError(utteranceId: String, status: Int) {}

  companion object {
    private const val TAG = "PacklessNav"
    private const val STYLE = "asset://packless-drive-style.json"
  }
}

/** Last 200 m: "Stop on your LEFT", the house number, doors to go and the door to use. */
@androidx.compose.runtime.Composable
private fun StopCard(a: StopAhead, modifier: Modifier) {
  Column(
    modifier
      .background(Color(0xF2202624), RoundedCornerShape(18.dp))
      .padding(horizontal = 18.dp, vertical = 12.dp),
  ) {
    Text(
      a.side?.let { "Stop on your $it" } ?: "Stop just ahead",
      color = Color(0xFFA3E635), fontSize = 22.sp, fontWeight = FontWeight.Bold,
    )
    val bits = listOfNotNull(
      a.number?.let { "No. $it" },
      a.doorsToGo?.let { if (it == 0) "this one" else if (it == 1) "next one" else "$it doors to go" },
    )
    if (bits.isNotEmpty()) Text(bits.joinToString(" · "), color = Color(0xFFF7F8F4), fontSize = 18.sp, fontWeight = FontWeight.Bold)
    a.door?.let { Text("Door: $it", color = Color(0xFFB9C1BC), fontSize = 15.sp) }
  }
}

/** The next incident or roadworks ahead (within 10 miles), with its source credit. */
@androidx.compose.runtime.Composable
private fun RoadCard(r: RoadAhead, modifier: Modifier) {
  Column(
    modifier
      .background(Color(0xF2202624), RoundedCornerShape(18.dp))
      .padding(horizontal = 18.dp, vertical = 12.dp),
  ) {
    Text(
      if (r.miles < 0.2) "Ahead now" else "In ${r.miles} mi",
      color = Color(0xFFFBBF24), fontSize = 18.sp, fontWeight = FontWeight.Bold,
    )
    Text(r.warning.sentence, color = Color(0xFFF7F8F4), fontSize = 16.sp, maxLines = 3)
    if (r.credit.isNotBlank()) Text(r.credit, color = Color(0xFFB9C1BC), fontSize = 10.sp, maxLines = 2)
  }
}

/** Big music buttons on the right of the map: play/pause, next, and say what to play. */
@androidx.compose.runtime.Composable
private fun MusicButtons(playing: Boolean, onPlayPause: () -> Unit, onNext: () -> Unit, onAsk: () -> Unit, modifier: Modifier) {
  Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
    RoundButton(if (playing) "❚❚" else "▶", if (playing) "Pause music" else "Play music", onPlayPause)
    RoundButton("⏭", "Next track", onNext)
    RoundButton("🎤", "Say what to play", onAsk)
  }
}

@androidx.compose.runtime.Composable
private fun RoundButton(label: String, description: String, onClick: () -> Unit) {
  Box(
    Modifier
      .size(64.dp)
      .background(Color(0xE6202624), CircleShape)
      .semantics { contentDescription = description }
      .clickable(onClick = onClick),
    contentAlignment = Alignment.Center,
  ) { Text(label, color = Color(0xFFA3E635), fontSize = 24.sp, fontWeight = FontWeight.Bold) }
}
