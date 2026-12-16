package uk.packless.nav

import android.util.Log
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.stadiamaps.ferrostar.core.location.NavigationLocationProvider
import com.stadiamaps.ferrostar.core.location.SimulatedLocationProvider
import com.stadiamaps.ferrostar.core.location.toUserLocation
import com.stadiamaps.ferrostar.googleplayservices.FusedNavigationLocationProvider
import java.time.Duration
import java.util.Locale
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

/** A packaging drop-off point (OpenStreetMap recycling point). */
data class DropOff(val name: String, val lat: Double, val lon: Double, val takes: List<String>, val miles: Double)

/**
 * Packaging drop-off points near the van, from OpenStreetMap via the public Overpass API (free).
 * Only a rounded position and a radius are sent. Same rules as the phone screen.
 */
object PacklessRecycling {
  private val mirrors = listOf("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter")
  private val http by lazy { OkHttpClient.Builder().callTimeout(Duration.ofSeconds(20)).build() }

  private fun takes(t: JSONObject): List<String> {
    fun yes(vararg k: String) = k.any { t.optString("recycling:$it") == "yes" }
    return buildList {
      if (t.optString("recycling_type") == "centre") add("Recycling centre")
      if (yes("plastic_bags", "plastic_packaging", "plastic_film", "plastic")) add("Bags and soft plastics")
      if (yes("cardboard", "paper", "paper_packaging", "cartons")) add("Cardboard")
      if (yes("glass", "glass_bottles")) add("Glass")
      if (yes("cans", "aluminium")) add("Cans")
      if (yes("clothes", "shoes")) add("Clothes")
    }
  }

  private fun miles(aLat: Double, aLon: Double, bLat: Double, bLon: Double): Double {
    val k = cos(Math.toRadians(aLat)) * 69.17
    return Math.round(hypot((bLon - aLon) * k, (bLat - aLat) * 69.05) * 10) / 10.0
  }

  /** Weekly area files of UK drop-off places, built from OpenStreetMap by the "Places data" workflow. */
  private const val PLACES_BASE = "https://raw.githubusercontent.com/mhfquinn147/packless-move/places-data"
  @Volatile private var placesReady: Boolean? = null
  private val tileCache = java.util.concurrent.ConcurrentHashMap<String, List<JSONObject>>()

  private fun getText(url: String): Pair<Int, String?> {
    val req = Request.Builder().url(url).header("Accept", "application/json").build()
    http.newCall(req).execute().use { res -> return res.code to (if (res.isSuccessful) res.body?.string() else null) }
  }

  /** Places from the weekly area files, or null when they can't be used (then Overpass is tried). Blocking. */
  private fun fromAreaFiles(lat: Double, lon: Double, radiusM: Int, filter: String): List<JSONObject>? {
    val m = Regex("""^\["([^"]+)"="([^"]+)"\]$""").find(filter) ?: return null
    val (key, value) = m.destructured
    return try {
      if (placesReady == null) placesReady = getText("$PLACES_BASE/manifest.json").first == 200
      if (placesReady != true) return null
      val dLat = radiusM / 111_000.0
      val dLon = radiusM / (111_000.0 * maxOf(0.2, cos(Math.toRadians(lat))))
      val all = mutableListOf<JSONObject>()
      for (i in floor((lat - dLat) * 4).toInt()..floor((lat + dLat) * 4).toInt()) {
        for (j in floor((lon - dLon) * 4).toInt()..floor((lon + dLon) * 4).toInt()) {
          val tile = "${i}_$j"
          all += tileCache.getOrPut(tile) {
            val (code, text) = getText("$PLACES_BASE/tiles/$tile.json")
            when (code) {
              404 -> emptyList()
              200 -> JSONObject(text ?: "{}").optJSONArray("elements").let { a -> if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) } }
              else -> throw IllegalStateException("HTTP $code")
            }
          }
        }
      }
      val maxMiles = radiusM / 1609.34
      all.filter { e ->
        e.optJSONObject("tags")?.optString(key) == value && miles(lat, lon, e.optDouble("lat"), e.optDouble("lon")) <= maxMiles
      }
    } catch (e: Exception) {
      Log.w("PacklessRecycling", "Area files failed", e)
      null
    }
  }

  private fun toDropOffs(els: List<JSONObject>, toPlace: (JSONObject, Double, Double) -> DropOff?): List<DropOff> {
    val out = els.mapNotNull { e ->
      val c = e.optJSONObject("center")
      val pLat = if (e.has("lat")) e.optDouble("lat") else c?.optDouble("lat") ?: return@mapNotNull null
      val pLon = if (e.has("lon")) e.optDouble("lon") else c?.optDouble("lon") ?: return@mapNotNull null
      toPlace(e.optJSONObject("tags") ?: JSONObject(), pLat, pLon)
    }
    return out.distinctBy { "${it.name}|${Math.round(it.lat * 1000)}|${Math.round(it.lon * 1000)}" }.sortedBy { it.miles }.take(12)
  }

  /** Finds places matching [filter] (e.g. `["amenity"="recycling"]`) around a rounded position:
   *  the weekly area files first, then the public Overpass servers. Blocking. */
  private fun nearby(lat: Double, lon: Double, radiusM: Int, filter: String, toPlace: (JSONObject, Double, Double) -> DropOff?): List<DropOff> {
    fromAreaFiles(lat, lon, radiusM, filter)?.let { return toDropOffs(it, toPlace) }
    val la = String.format(Locale.UK, "%.3f", lat)
    val lo = String.format(Locale.UK, "%.3f", lon)
    val q = "[out:json][timeout:20];(node$filter(around:$radiusM,$la,$lo);way$filter(around:$radiusM,$la,$lo););out center 80;"
    for (m in mirrors) {
      try {
        // The main map server now turns away anonymous GET requests: send the query as a POST body, with a named User-Agent.
        val body = FormBody.Builder().add("data", q).build()
        val req = Request.Builder().url(m).post(body)
          .header("User-Agent", "TheReuseCrew/1.0 (Android Auto; +https://thereusecrew.com)")
          .header("Accept", "application/json").build()
        http.newCall(req).execute().use { res ->
          if (!res.isSuccessful) return@use
          val els = JSONObject(res.body?.string() ?: return@use).optJSONArray("elements") ?: return@use
          return toDropOffs((0 until els.length()).mapNotNull { els.optJSONObject(it) }, toPlace)
        }
      } catch (e: Exception) {
        Log.w("PacklessRecycling", "Overpass mirror failed", e)
      }
    }
    throw IllegalStateException("No answer from the map")
  }

  /** Packaging drop-off points. Blocking: call off the main thread. */
  fun find(lat: Double, lon: Double, radiusM: Int = 8000): List<DropOff> =
    nearby(lat, lon, radiusM, "[\"amenity\"=\"recycling\"]") { t, pLat, pLon ->
      val tk = takes(t)
      if (tk.isEmpty()) return@nearby null
      val name = t.optString("name").ifBlank {
        t.optString("operator").takeIf { it.isNotBlank() }?.let { "$it recycling" }
          ?: if ("Recycling centre" in tk) "Recycling centre" else "Recycling point"
      }
      DropOff(name, pLat, pLon, tk, miles(lat, lon, pLat, pLon))
    }

  /** Food banks (OpenStreetMap amenity=food_bank or social_facility=food_bank). Blocking. */
  fun findFoodBanks(lat: Double, lon: Double, radiusM: Int = 15000): List<DropOff> {
    fun one(filter: String) = runCatching {
      nearby(lat, lon, radiusM, filter) { t, pLat, pLon ->
        val name = t.optString("name").ifBlank { t.optString("operator").ifBlank { "Food bank" } }
        DropOff(name, pLat, pLon, listOf("Food bank"), miles(lat, lon, pLat, pLon))
      }
    }
    val a = one("[\"amenity\"=\"food_bank\"]")
    val b = one("[\"social_facility\"=\"food_bank\"]")
    if (a.isFailure && b.isFailure) throw IllegalStateException("No answer from the map")
    return (a.getOrDefault(emptyList()) + b.getOrDefault(emptyList()))
      .distinctBy { "${it.name}|${Math.round(it.lat * 1000)}|${Math.round(it.lon * 1000)}" }
      .sortedBy { it.miles }.take(12)
  }

  /** Libraries and community centres, the places that most often open as warm spaces in winter. Blocking. */
  fun findWarmSpaces(lat: Double, lon: Double, radiusM: Int = 8000): List<DropOff> {
    fun one(filter: String) = runCatching {
      nearby(lat, lon, radiusM, filter) { t, pLat, pLon ->
        val name = t.optString("name").ifBlank { t.optString("operator").ifBlank { "Community centre" } }
        DropOff(name, pLat, pLon, listOf("Warm space"), miles(lat, lon, pLat, pLon))
      }
    }
    val a = one("[\"amenity\"=\"library\"]")
    val b = one("[\"amenity\"=\"community_centre\"]")
    if (a.isFailure && b.isFailure) throw IllegalStateException("No answer from the map")
    return (a.getOrDefault(emptyList()) + b.getOrDefault(emptyList()))
      .distinctBy { "${it.name}|${Math.round(it.lat * 1000)}|${Math.round(it.lon * 1000)}" }
      .sortedBy { it.miles }.take(12)
  }

  /** Charity shops (OpenStreetMap shop=charity). Blocking. */
  fun findCharityShops(lat: Double, lon: Double, radiusM: Int = 8000): List<DropOff> =
    nearby(lat, lon, radiusM, "[\"shop\"=\"charity\"]") { t, pLat, pLon ->
      val name = t.optString("name").ifBlank { t.optString("operator").ifBlank { "Charity shop" } }
      DropOff(name, pLat, pLon, listOf("Charity shop"), miles(lat, lon, pLat, pLon))
    }.distinctBy { "${it.name}|${Math.round(it.lat * 1000)}|${Math.round(it.lon * 1000)}" }.sortedBy { it.miles }.take(12)

  /** Reuse Crew Points (partner shops). None are live yet: add each one here when it joins. */
  private val points: List<Triple<String, Double, Double>> = emptyList()

  fun findPoints(lat: Double, lon: Double): List<DropOff> =
    points.map { (name, pLat, pLon) -> DropOff(name, pLat, pLon, listOf("Reuse Crew Point"), miles(lat, lon, pLat, pLon)) }.sortedBy { it.miles }

}

/** What a "near me" list is looking for. */
enum class NearKind(val title: String, val searching: String, val empty: String, val stopKind: String) {
  RECYCLING("Drop off packaging", "Finding recycling points near you…", "No recycling points mapped within 5 miles.", "recycling"),
  FOOD_BANK("Food banks", "Finding food banks near you…", "No food banks mapped within 10 miles.", "foodbank"),
  WARM("Warm spaces", "Finding libraries and community centres…", "No libraries or community centres mapped within 5 miles.", "warm"),
  CHARITY("Charity shops", "Finding charity shops near you…", "No charity shops mapped within 5 miles.", "charity"),
  POINT("Reuse Crew Points", "Finding Reuse Crew Points…", "Reuse Crew Points are starting soon.", "point"),
  ;

  /** Blocking: call off the main thread. */
  fun find(lat: Double, lon: Double): List<DropOff> = when (this) {
    RECYCLING -> PacklessRecycling.find(lat, lon)
    FOOD_BANK -> PacklessRecycling.findFoodBanks(lat, lon)
    WARM -> PacklessRecycling.findWarmSpaces(lat, lon)
    CHARITY -> PacklessRecycling.findCharityShops(lat, lon)
    POINT -> PacklessRecycling.findPoints(lat, lon)
  }
}

/** Car screen: pick what to find near you. */
class NearMeScreen(carContext: CarContext, private val root: Boolean = false) : Screen(carContext) {
  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template {
    val rows = ItemList.Builder()
    listOf(
      NearKind.RECYCLING to "Recycling points and centres",
      NearKind.FOOD_BANK to "Donate food, check times before you go",
      NearKind.WARM to "Libraries and community centres, check times",
      NearKind.CHARITY to "Donate clothes, books and homeware",
      NearKind.POINT to "Local shops that pass packaging on",
    ).forEach { (k, sub) ->
      rows.addItem(Row.Builder().setTitle(k.title).addText(sub).setBrowsable(true).setOnClickListener { screenManager.push(RecyclingScreen(carContext, k)) }.build())
    }
    rows.addItem(Row.Builder().setTitle("Listen and learn").addText("Short spoken tips and a quiz").setBrowsable(true).setOnClickListener { screenManager.push(ListenScreen(carContext)) }.build())
    return ListTemplate.Builder().setTitle(if (root) "The Reuse Crew · Near me" else "Near me").setHeaderAction(if (root) Action.APP_ICON else Action.BACK).setSingleList(rows.build()).build()
  }
}

/** Car screen: places near you of one [kind], nearest first. Tap one to drive there. */
class RecyclingScreen(carContext: CarContext, private val kind: NearKind = NearKind.RECYCLING) : Screen(carContext) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private var list: List<DropOff>? = null
  private var message = kind.searching

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onDestroy(owner: LifecycleOwner) { scope.cancel() }
    })
    load()
  }

  private fun load() {
    scope.launch {
      try {
        val app = carContext.applicationContext
        val loc = NavigationLocationProvider(liveProviding = FusedNavigationLocationProvider(app), simulatedProvider = SimulatedLocationProvider(warpFactor = 1u))
        val here = withContext(Dispatchers.IO) { withTimeoutOrNull(20_000) { loc.lastLocation() ?: loc.locationUpdates(1000L).first() } }
        if (here == null) { message = "Can't find where you are. Check location is on for Reuse Crew."; list = emptyList(); invalidate(); return@launch }
        // Never spin forever: give up after 30 seconds and say so.
        val found = withTimeoutOrNull(30_000) { runInterruptible(Dispatchers.IO) { here.toUserLocation().coordinates.let { kind.find(it.lat, it.lng) } } }
        if (found == null) {
          message = "The map is slow right now. Go back and try again in a minute."
          list = emptyList()
        } else {
          list = found
          if (found.isEmpty()) message = kind.empty
        }
      } catch (e: Exception) {
        Log.w(PacklessCarAppService.TAG, "Near-me search failed", e)
        message = "Couldn't reach the map right now. Go back and try again."
        list = emptyList()
      }
      invalidate()
    }
  }

  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template {
    val items = list
    val builder = ListTemplate.Builder().setTitle(kind.title).setHeaderAction(Action.BACK)
    if (items == null) return builder.setLoading(true).build()
    val rows = ItemList.Builder().setNoItemsMessage(message)
    items.take(6).forEach { d ->
      rows.addItem(
        Row.Builder()
          .setTitle(d.name)
          .addText("${d.miles} mi · ${d.takes.joinToString(", ")}")
          .setOnClickListener { drive(d) }
          .build(),
      )
    }
    return builder.setSingleList(rows.build()).build()
  }

  private fun drive(d: DropOff) {
    if (PacklessRunStore.routingUrl(carContext).isBlank()) {
      CarToast.makeText(carContext, "Sat nav isn't set up in this build yet", CarToast.LENGTH_LONG).show()
      return
    }
    val stop = CarStop(id = "${kind.stopKind}:${d.lat},${d.lon}", kind = kind.stopKind, name = d.name, address = d.takes.joinToString(", "), lat = d.lat, lon = d.lon, parcels = 0)
    screenManager.push(DriveScreen(carContext, stop))
  }
}
