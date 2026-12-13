package uk.packless.nav

import android.util.Log
import com.stadiamaps.ferrostar.core.NavigationUiState
import java.time.Duration
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import uniffi.ferrostar.GeographicCoordinate
import uniffi.ferrostar.Route

/** A warning on the route: an incident, roadworks or a flood alert. */
data class RoadWarning(val id: String, val sentence: String, val kind: String, val atMetres: Double)

/** What the top card shows: the next warning ahead and how far. */
data class RoadAhead(val warning: RoadWarning, val miles: Double, val credit: String)

/**
 * Traffic, roadworks and weather for the trip, from WhichDoor's server (same owner), which holds
 * the keys: National Highways incidents, Street Manager roadworks and flood warnings along the
 * route, and the forecast at the stop. Only the route line and the stop's rounded position are
 * sent; nothing is stored. Each warning is spoken once, about 5 miles before it.
 */
class PacklessRoadInfo(private val scope: CoroutineScope, private val say: (String) -> Unit) {
  private var route: Route? = null
  private var warnings: List<RoadWarning> = emptyList()
  private var credit = ""
  private val spoken = mutableSetOf<String>()
  private var refresher: Job? = null
  val ahead = MutableStateFlow<RoadAhead?>(null)

  fun start(r: Route, stop: GeographicCoordinate) {
    route = r
    refresher?.cancel()
    refresher = scope.launch {
      var first = true
      while (isActive) {
        val got = withContext(Dispatchers.IO) { fetchTraffic(r.geometry) }
        if (got != null) {
          warnings = got.first
          credit = got.second
          if (first) {
            val n = warnings.size
            if (n > 0) say(if (n == 1) "One warning on your route." else "$n warnings on your route.")
          }
        }
        if (first) {
          first = false
          withContext(Dispatchers.IO) { fetchWeather(stop) }?.let { say(it) }
        }
        delay(5 * 60_000L)
      }
    }
  }

  fun stop() { refresher?.cancel(); refresher = null }

  /** Call on every navigation update. */
  fun update(s: NavigationUiState) {
    val r = route ?: return
    val remaining = s.progress?.distanceRemaining ?: return
    val travelled = r.distance - remaining
    val next = warnings.filter { it.atMetres > travelled - 50 }.minByOrNull { it.atMetres }
    if (next == null) { ahead.value = null; return }
    val metresTo = (next.atMetres - travelled).coerceAtLeast(0.0)
    val miles = (metresTo / 1609.344 * 10).roundToInt() / 10.0
    ahead.value = if (metresTo < 16_000) RoadAhead(next, miles, credit) else null
    if (metresTo < 8_000 && spoken.add(next.id)) {
      say((if (miles >= 0.5) "In ${if (miles >= 1.5) "${miles.roundToInt()} miles" else "about a mile"}, " else "Ahead, ") + next.sentence.trimEnd('.') + ".")
    }
  }

  private fun fetchTraffic(line: List<GeographicCoordinate>): Pair<List<RoadWarning>, String>? = try {
    val step = maxOf(1, line.size / 480)
    val coords = JSONArray()
    line.filterIndexed { i, _ -> i % step == 0 || i == line.lastIndex }.forEach {
      coords.put(JSONArray().put(round(it.lng)).put(round(it.lat)))
    }
    val body = JSONObject().put("coordinates", coords).put("lookaheadMiles", 100).toString()
      .toRequestBody("application/json".toMediaType())
    http.newCall(Request.Builder().url("https://whichdoor.uk/api/public/traffic/along-route").header("X-WhichDoor-App", APP).post(body).build())
      .execute().use { res ->
        if (!res.isSuccessful) return null
        val j = JSONObject(res.body?.string() ?: return null)
        val ev = j.optJSONArray("events") ?: JSONArray()
        (0 until ev.length()).mapNotNull { i ->
          val e = ev.optJSONObject(i) ?: return@mapNotNull null
          val sentence = e.optString("sentence").takeIf { it.isNotBlank() } ?: return@mapNotNull null
          RoadWarning(e.optString("id", "w$i"), sentence, e.optString("kind"), e.optDouble("distanceAlongRouteMeters", 0.0))
        }.take(40) to j.optString("credit")
      }
  } catch (e: Exception) {
    Log.w(TAG, "Traffic not loaded", e)
    null
  }

  /** "Weather at your stop: light rain, 6 degrees. Watch for ice." or null. */
  private fun fetchWeather(at: GeographicCoordinate): String? = try {
    val url = String.format(Locale.UK, "https://whichdoor.uk/api/public/weather?lat=%.2f&lon=%.2f", at.lat, at.lng)
    http.newCall(Request.Builder().url(url).header("X-WhichDoor-App", APP).build()).execute().use { res ->
      if (!res.isSuccessful) return null
      val w = JSONObject(res.body?.string() ?: return null).optJSONObject("weather") ?: return null
      val condition = w.optString("condition").replace('_', ' ').let { c ->
        when (c) { "rain light" -> "light rain"; "rain heavy" -> "heavy rain"; "thunder" -> "thunderstorms"; else -> c }
      }.takeIf { it.isNotBlank() }
      val temp = if (w.isNull("tempC")) null else w.optDouble("tempC").roundToInt()
      val ice = w.optBoolean("ice")
      if (condition == null && temp == null) return null
      "Weather at your stop: " + listOfNotNull(condition, temp?.let { "$it degrees" }).joinToString(", ") + "." + if (ice) " Watch for ice." else ""
    }
  } catch (e: Exception) {
    Log.w(TAG, "Weather not loaded", e)
    null
  }

  private companion object {
    const val TAG = "PacklessRoadInfo"
    const val APP = "packless-move"
    val http: OkHttpClient by lazy { OkHttpClient.Builder().callTimeout(Duration.ofSeconds(12)).build() }
    fun round(v: Double) = Math.round(v * 1e5) / 1e5
  }
}
