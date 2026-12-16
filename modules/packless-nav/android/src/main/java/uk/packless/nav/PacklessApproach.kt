package uk.packless.nav

import android.util.Log
import com.stadiamaps.ferrostar.core.NavigationUiState
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import uniffi.ferrostar.GeographicCoordinate
import uniffi.ferrostar.TripState
import java.time.Duration
import java.util.Locale

/** What the top card shows in the last 200 m. */
data class StopAhead(val side: String?, val number: String?, val doorsToGo: Int?, val door: String?)

/**
 * The last 400 yards to a stop, ported from WhichDoor's sat nav (same owner, same server):
 *  - "Number 12 is on your left, in about 300 yards."
 *  - "Stop on your left, number 12." about ten seconds out
 *  - the door countdown: "3 doors to go… Next one… Number 12. This one."
 *  - the door to use, when WhichDoor knows it: "Door: side entrance."
 * Building outlines near the stop come from WhichDoor's public street-buildings endpoint (public
 * OpenStreetMap data); only the stop's rounded position is sent. Used by the phone and car screens.
 */
class PacklessApproach(
  private val scope: CoroutineScope,
  private val target: GeographicCoordinate,
  label: String,
  private val door: String?,
  private val say: (String) -> Unit,
) {
  private val number = houseNumber(label)
  private val landmark = label.substringBefore(",").trim().takeIf { number == null && it.isNotBlank() }
  private var buildings: List<Bldg>? = null
  private var side: String? = null
  private var sideWorkedOut = false
  private var saidApproach = false
  private var saidStop = false
  private var saidHere = false
  private var countdownLast = Int.MAX_VALUE
  private var countdownAt = 0L

  val ahead = MutableStateFlow<StopAhead?>(null)

  /** Called once, as the stop comes within 200 m (music pauses for the drop). */
  var onNear: (() -> Unit)? = null
  private var calledNear = false

  private class Bldg(val at: GeographicCoordinate)

  init { fetchBuildings() }

  private fun fetchBuildings() {
    scope.launch(Dispatchers.IO) {
      try {
        val url = String.format(Locale.UK, "https://whichdoor.uk/api/public/street-buildings?lat=%.4f&lon=%.4f", target.lat, target.lng)
        http.newCall(Request.Builder().url(url).header("X-WhichDoor-App", "packless-move").build()).execute().use { res ->
          if (!res.isSuccessful) return@use
          val arr = JSONObject(res.body?.string() ?: return@use).optJSONArray("buildings") ?: return@use
          buildings = (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val at = GeographicCoordinate(o.optDouble("lat"), o.optDouble("lon"))
            if (at.lat.isNaN() || at.lng.isNaN()) null else Bldg(at)
          }
        }
      } catch (e: Exception) {
        Log.w(TAG, "Street buildings not loaded", e)
      }
    }
  }

  /** Call on every navigation update. */
  fun update(s: NavigationUiState) {
    val t = s.tripState as? TripState.Navigating ?: return
    val metres = s.progress?.distanceRemaining ?: return
    val route = s.routeGeometry ?: return
    val here = s.location?.coordinates ?: return
    if (t.remainingWaypoints.size > 1 || metres > APPROACH_M) { ahead.value = null; return }

    if (!sideWorkedOut) { side = sideOfRoad(route, target); sideWorkedOut = true }
    val sideWord = side?.lowercase(Locale.UK)

    if (!saidApproach && metres > 220) {
      saidApproach = true
      val what = number?.let { "Number $it is" } ?: landmark?.let { "$it is" } ?: "Your stop is"
      val yards = (Math.round(metres * 1.09361 / 50.0) * 50).coerceAtLeast(50)
      say("$what${sideWord?.let { " on your $it" } ?: ""}, in about $yards yards.")
    }
    if (metres > 200) { ahead.value = null; return }

    if (!calledNear) { calledNear = true; try { onNear?.invoke() } catch (e: Exception) { /* never stop the drive */ } }
    val doors = doorsToGo(route, here)
    ahead.value = StopAhead(side, number, doors, door)

    // About ten seconds out (between 70 and 170 m).
    val speed = s.location?.speed?.value ?: 13.0
    val lead = (speed * 10.0).coerceIn(70.0, 170.0)
    if (!saidStop && metres < lead) {
      saidStop = true
      val start = sideWord?.let { "Stop on your $it" } ?: "Stop just ahead"
      say(start + (number?.let { ", number $it" } ?: "") + "." + (door?.let { " Door: $it." } ?: ""))
    }
    if (doors != null && saidStop && doors < countdownLast && (doors > 0 || countdownLast != Int.MAX_VALUE || metres < 45)) {
      val now = System.currentTimeMillis()
      val line = when (doors) {
        0 -> number?.let { "Number $it. This one." } ?: "This one."
        1 -> "Next one."
        in 2..5 -> "$doors doors to go."
        else -> null
      }
      // Big numbers only when slow enough to say them; "next one" and "this one" always.
      if (line != null && (doors <= 1 || (now - countdownAt > 2_500 && (s.location?.speed?.value ?: 0.0) < 9.0))) {
        say(line)
        countdownAt = now
        if (doors == 0) saidHere = true
      }
      if (line != null) countdownLast = doors
    }
    if (!saidHere && ((metres < 60 && doors == null) || metres < 20)) {
      saidHere = true
      say(number?.let { "Number $it. It's this one." } ?: "You're here.")
    }
  }

  private fun metres(a: GeographicCoordinate, b: GeographicCoordinate): Double {
    val k = cos(Math.toRadians(a.lat)) * 111_320
    return hypot((a.lng - b.lng) * k, (a.lat - b.lat) * 111_320)
  }

  /** Buildings still to pass on the stop's side before the stop, or null when we can't tell. */
  private fun doorsToGo(route: List<GeographicCoordinate>, here: GeographicCoordinate): Int? {
    val all = buildings ?: return null
    if (all.isEmpty() || route.size < 2) return null
    val k = cos(Math.toRadians(target.lat)) * 111_320
    fun xy(c: GeographicCoordinate) = doubleArrayOf((c.lng - target.lng) * k, (c.lat - target.lat) * 111_320)
    val tail = route.filter { metres(it, target) < 600 }.map { xy(it) }
    if (tail.size < 2) return null
    val cum = DoubleArray(tail.size)
    for (i in 1 until tail.size) cum[i] = cum[i - 1] + hypot(tail[i][0] - tail[i - 1][0], tail[i][1] - tail[i - 1][1])
    fun project(p: DoubleArray): Pair<Double, Double> {
      var bestD = Double.MAX_VALUE; var along = 0.0; var off = 0.0
      for (i in 1 until tail.size) {
        val ax = tail[i - 1][0]; val ay = tail[i - 1][1]
        val dx = tail[i][0] - ax; val dy = tail[i][1] - ay
        val len2 = dx * dx + dy * dy
        if (len2 < 0.01) continue
        val f = (((p[0] - ax) * dx + (p[1] - ay) * dy) / len2).coerceIn(0.0, 1.0)
        val d = hypot(p[0] - (ax + f * dx), p[1] - (ay + f * dy))
        if (d < bestD) {
          bestD = d
          along = cum[i - 1] + f * Math.sqrt(len2)
          off = (dx * (p[1] - ay) - dy * (p[0] - ax)) / Math.sqrt(len2)
        }
      }
      return along to off
    }
    val (stopAlong, stopSide) = project(doubleArrayOf(0.0, 0.0))
    if (abs(stopSide) < 2.5) return null
    val (hereAlong, _) = project(xy(here))
    val own = all.minByOrNull { metres(it.at, target) }?.takeIf { metres(it.at, target) < 30 }
    val passing = all.asSequence()
      .filter { it !== own }
      .map { project(xy(it.at)) }
      .filter { (along, off) -> off * stopSide > 0 && abs(off) in 3.0..45.0 && along > hereAlong + 3 && along < stopAlong - 4 }
      .map { it.first }
      .sorted()
      .toList()
    var count = 0; var last = -1e9
    for (a in passing) { if (a - last > 5) { count++; last = a } }
    return count
  }

  companion object {
    private const val TAG = "PacklessApproach"
    private const val APPROACH_M = 370.0 // about 400 yards
    private val http by lazy { OkHttpClient.Builder().callTimeout(Duration.ofSeconds(8)).build() }

    /** "12 Chester Road, Helsby" → "12". */
    fun houseNumber(label: String?): String? {
      if (label.isNullOrBlank()) return null
      return Regex("""(?:^|,\s*)(\d{1,4}[A-Za-z]?)\s+[A-Za-z]""").find(label)?.groupValues?.get(1)
    }

    /** Which side of the road the stop is on along the route ("LEFT"/"RIGHT"), or null if on the road. */
    fun sideOfRoad(route: List<GeographicCoordinate>, stop: GeographicCoordinate): String? {
      if (route.size < 2) return null
      val k = cos(Math.toRadians(stop.lat)) * 111_320
      fun x(c: GeographicCoordinate) = (c.lng - stop.lng) * k
      fun y(c: GeographicCoordinate) = (c.lat - stop.lat) * 111_320
      var best = route.size - 1
      var bestD = Double.MAX_VALUE
      for (i in 1 until route.size) {
        val d = x(route[i]) * x(route[i]) + y(route[i]) * y(route[i])
        if (d < bestD) { bestD = d; best = i }
      }
      var i = best
      var j = best - 1
      while (j > 0 && hypot(x(route[i]) - x(route[j]), y(route[i]) - y(route[j])) < 5) j--
      if (j == i) { i = 1; j = 0 }
      val ax = x(route[j]); val ay = y(route[j])
      val bx = x(route[i]); val by = y(route[i])
      val segLen = hypot(bx - ax, by - ay)
      if (segLen < 1) return null
      val offset = ((bx - ax) * (0 - ay) - (by - ay) * (0 - ax)) / segLen
      return when { offset > 2.5 -> "LEFT"; offset < -2.5 -> "RIGHT"; else -> null }
    }
  }
}
