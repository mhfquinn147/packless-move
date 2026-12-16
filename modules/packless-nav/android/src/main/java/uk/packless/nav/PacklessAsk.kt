package uk.packless.nav

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.MessageTemplate
import androidx.car.app.model.Template
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.stadiamaps.ferrostar.core.location.NavigationLocationProvider
import com.stadiamaps.ferrostar.core.location.SimulatedLocationProvider
import com.stadiamaps.ferrostar.core.location.toUserLocation
import com.stadiamaps.ferrostar.googleplayservices.FusedNavigationLocationProvider
import java.net.URLEncoder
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
import okhttp3.Request
import org.json.JSONObject

/**
 * "Hey Google, navigate to …" while PACKLESS Move is the sat nav in the car. Google hands us what
 * was said as a geo: link; we work out what was meant:
 *  - "next stop", "next drop" → the next stop on today's run
 *  - "recycling", "tip", "recycling centre" → the nearest packaging drop-off point
 *  - "food bank" → the nearest food bank
 *  - "warm space" → the nearest library or community centre
 *  - "charity shop" → the nearest charity shop
 *  - "Reuse Crew Point", "Reuse Crew shop" → the nearest Reuse Crew Point
 *  - anything else ("cheapest diesel", "nearest toilet", "Tesco Helsby", a postcode) → WhichDoor's
 *    place search, which knows doors, stop points and Fuel Finder prices (same owner)
 * Only the words and a rounded position are sent; nothing is stored.
 */
object PacklessAsk {
  private val http by lazy { OkHttpClient.Builder().callTimeout(Duration.ofSeconds(10)).build() }

  /** The words (or a point) from a navigation intent, or null if it isn't one. */
  fun fromIntent(intent: Intent?): Pair<String?, Pair<Double, Double>?>? {
    if (intent?.action != CarContext.ACTION_NAVIGATE) return null
    val uri: Uri = intent.data ?: return null
    if (uri.scheme != "geo") return null
    // geo: links are "opaque", so Uri.getQueryParameter throws on them: read q= by hand.
    val ssp = uri.encodedSchemeSpecificPart ?: return null
    val q = queryParam(ssp, "q")?.trim()?.takeIf { it.isNotEmpty() }
    // geo:lat,lon (with or without q): a point; 0,0 means "use the words".
    val point = ssp.substringBefore("?").split(",").mapNotNull { Uri.decode(it).trim().toDoubleOrNull() }
      .takeIf { it.size >= 2 && !(it[0] == 0.0 && it[1] == 0.0) }?.let { it[0] to it[1] }
    if (q == null && point == null) return null
    return q to point
  }

  /** The value of [name] in "lat,lon?a=1&q=words", decoded, or null. */
  fun queryParam(ssp: String, name: String): String? {
    val query = ssp.substringAfter("?", "").ifEmpty { return null }
    return query.split("&").firstNotNullOfOrNull { part ->
      val k = part.substringBefore("=")
      if (Uri.decode(k) == name) Uri.decode(part.substringAfter("=", "").replace("+", " ")) else null
    }
  }

  fun clean(q: String): String = q.lowercase(Locale.UK)
    .replace(Regex("^(hey google[, ]+)?(take me to|navigate to|drive to|go to|directions to)\\s+"), "")
    .replace(Regex("\\s+(with|on|using|in) (packless( move)?|(the )?reuse crew)$"), "")
    .trim()

  fun isNextStop(t: String) = Regex("^(my |the )?next (stop|drop|collection|job)$").matches(t)
  fun isRecycling(t: String) = Regex("(recycling|recycle|tip\\b|bottle bank|carrier bag)").containsMatchIn(t)
  fun isFoodBank(t: String) = Regex("food ?banks?").containsMatchIn(t)
  fun isWarmSpace(t: String) = Regex("warm (spaces?|places?|hubs?|banks?)|somewhere warm").containsMatchIn(t)
  fun isCharityShop(t: String) = Regex("charity (shops?|stores?)").containsMatchIn(t)
  fun isLocker(t: String) = Regex("(packless|reuse crew) (points?|shops?)").containsMatchIn(t)

  data class Found(val name: String, val address: String, val lat: Double, val lon: Double, val door: String?)

  /** WhichDoor's place search near [lat],[lon]. Blocking: call off the main thread. */
  fun search(words: String, lat: Double, lon: Double): Found? {
    val url = String.format(Locale.UK, "https://whichdoor.uk/api/voice-search?q=%s&lat=%.4f&lon=%.4f&mode=delivering",
      URLEncoder.encode(words, "UTF-8"), lat, lon)
    http.newCall(Request.Builder().url(url).header("X-WhichDoor-App", "packless-move").build()).execute().use { res ->
      if (!res.isSuccessful) return null
      val first = JSONObject(res.body?.string() ?: return null).optJSONArray("results")?.optJSONObject(0) ?: return null
      val stop = first.optJSONObject("stop")
      val door = first.optJSONObject("door")
      val lat2 = stop?.optDouble("lat") ?: door?.optDouble("lat") ?: first.optDouble("lat")
      val lon2 = stop?.optDouble("lon") ?: door?.optDouble("lon") ?: first.optDouble("lon")
      if (lat2.isNaN() || lon2.isNaN()) return null
      return Found(first.optString("name").ifBlank { words }, first.optString("address"), lat2, lon2, door?.optString("label")?.takeIf { it.isNotBlank() })
    }
  }
}

/** Shown while working out a spoken request, then hands over to the sat nav. */
class AskScreen(carContext: CarContext, private val words: String?, private val point: Pair<Double, Double>?) : Screen(carContext) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private val voice = CarVoice.shared(carContext)
  private var message = words?.let { "Looking for $it…" } ?: "Finding that place…"
  private var done = false

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onDestroy(owner: LifecycleOwner) { scope.cancel() }
    })
    resolve()
  }

  private fun go(stop: CarStop, line: String) {
    if (done) return
    done = true
    voice.say(line)
    if (PacklessRunStore.routingUrl(carContext).isBlank()) { fail("Sat nav isn't set up in this build yet."); return }
    screenManager.pop()
    screenManager.push(DriveScreen(carContext, stop))
  }

  private fun fail(text: String) {
    message = text
    voice.say(text)
    invalidate()
  }

  private fun resolve() {
    scope.launch {
      try {
        val t = words?.let { PacklessAsk.clean(it) }.orEmpty()
        // A plain point from Google, with no words worth searching.
        if (point != null && t.isBlank()) {
          go(CarStop("point:${point.first},${point.second}", "place", "Destination", "", point.first, point.second, 0), "Driving you there.")
          return@launch
        }
        if (PacklessAsk.isNextStop(t)) {
          val next = PacklessRunStore.stops(carContext).firstOrNull { it.lat != null }
          if (next == null) fail("No stops left with a map point. Add them on your phone when you're parked.")
          else go(next, "Next ${next.kindLabel.lowercase(Locale.UK)}: ${next.name}, ${next.parcelWords}.")
          return@launch
        }
        val app = carContext.applicationContext
        val loc = NavigationLocationProvider(liveProviding = FusedNavigationLocationProvider(app), simulatedProvider = SimulatedLocationProvider(warpFactor = 1u))
        val here = withContext(Dispatchers.IO) { withTimeoutOrNull(15_000) { loc.lastLocation() ?: loc.locationUpdates(1000L).first() } }?.toUserLocation()?.coordinates
        if (here == null) { fail("Can't find where you are. Check location is on for Reuse Crew."); return@launch }
        if (PacklessAsk.isFoodBank(t)) {
          val d = withContext(Dispatchers.IO) { PacklessRecycling.findFoodBanks(here.lat, here.lng) }.firstOrNull()
          if (d == null) fail("No food banks mapped within 10 miles.")
          else go(
            CarStop("foodbank:${d.lat},${d.lon}", "foodbank", d.name, "Food bank", d.lat, d.lon, 0),
            "Nearest food bank: ${d.name}, ${d.miles} miles. Opening times vary, so check before you go.",
          )
          return@launch
        }
        if (PacklessAsk.isWarmSpace(t)) {
          val d = withContext(Dispatchers.IO) { PacklessRecycling.findWarmSpaces(here.lat, here.lng) }.firstOrNull()
          if (d == null) fail("No libraries or community centres mapped within 5 miles.")
          else go(
            CarStop("warm:${d.lat},${d.lon}", "warm", d.name, "Warm space", d.lat, d.lon, 0),
            "Nearest library or community centre: ${d.name}, ${d.miles} miles. Not all run a warm space, so check times before you go.",
          )
          return@launch
        }
        if (PacklessAsk.isCharityShop(t)) {
          val d = withContext(Dispatchers.IO) { PacklessRecycling.findCharityShops(here.lat, here.lng) }.firstOrNull()
          if (d == null) fail("No charity shops mapped within 5 miles.")
          else go(
            CarStop("charity:${d.lat},${d.lon}", "charity", d.name, "Charity shop", d.lat, d.lon, 0),
            "Nearest charity shop: ${d.name}, ${d.miles} miles. Check opening times and what they take before you go.",
          )
          return@launch
        }
        if (PacklessAsk.isLocker(t)) {
          val d = PacklessRecycling.findPoints(here.lat, here.lng).firstOrNull()
          if (d == null) fail("Reuse Crew Points are starting soon. There isn't one near you yet.")
          else go(CarStop("point:${d.lat},${d.lon}", "point", d.name, "Reuse Crew Point", d.lat, d.lon, 0), "Nearest Reuse Crew Point: ${d.name}, ${d.miles} miles.")
          return@launch
        }
        if (PacklessAsk.isRecycling(t)) {
          val d = withContext(Dispatchers.IO) { PacklessRecycling.find(here.lat, here.lng) }.firstOrNull()
          if (d == null) fail("No recycling points mapped within 5 miles.")
          else go(
            CarStop("recycling:${d.lat},${d.lon}", "recycling", d.name, d.takes.joinToString(", "), d.lat, d.lon, 0),
            "Nearest recycling: ${d.name}, ${d.miles} miles. Takes ${d.takes.joinToString(", ").lowercase(Locale.UK)}.",
          )
          return@launch
        }
        val f = withContext(Dispatchers.IO) { PacklessAsk.search(t.ifBlank { words.orEmpty() }, here.lat, here.lng) }
        if (f == null) fail("I couldn't find ${t.ifBlank { "that" }}. Try saying it another way.")
        else go(
          CarStop("ask:${f.lat},${f.lon}", "place", f.name, f.address, f.lat, f.lon, 0, f.door),
          "Heading to ${listOf(f.name, f.address).filter { it.isNotBlank() }.joinToString(", ")}." + (f.door?.let { " The door is ${it.lowercase(Locale.UK)}." } ?: ""),
        )
      } catch (e: Exception) {
        Log.w(PacklessCarAppService.TAG, "Ask failed", e)
        fail("Couldn't search right now. Try again in a moment.")
      }
    }
  }

  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template =
    MessageTemplate.Builder(message)
      .setTitle("Reuse Crew")
      .setHeaderAction(Action.BACK)
      .build()
}
