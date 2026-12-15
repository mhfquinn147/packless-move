package uk.packless.nav

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** One stop of today's run, as the car screen sees it. */
data class CarStop(
  val id: String,
  val kind: String, // drop | collection | packless
  val name: String,
  val address: String,
  val lat: Double?,
  val lon: Double?,
  val parcels: Int,
  val door: String? = null,
  val doorLat: Double? = null,
  val doorLon: Double? = null,
  val locker: Int? = null,
) {
  val kindLabel: String get() = when (kind) { "drop" -> "Drop"; "collection" -> "Collection"; "recycling" -> "Packaging drop-off"; "foodbank" -> "Food bank"; "warm" -> "Warm space"; "charity" -> "Charity shop"; "point" -> "Reuse Crew Point"; "place" -> "Destination"; else -> "Reuse Crew" }
  val doneLabel: String get() = when (kind) { "drop" -> "Delivered"; "recycling" -> "Dropped off"; else -> "Collected" }
  val parcelWords: String get() = if (parcels == 1) "1 parcel" else "$parcels parcels"
  /** "Locker 7", or "" when not at a locker. */
  val lockerWords: String get() = locker?.let { "Locker $it" } ?: ""
  /** The door's own position, when known. */
  val doorPoint: uniffi.ferrostar.GeographicCoordinate? get() =
    if (doorLat != null && doorLon != null && !(doorLat == 0.0 && doorLon == 0.0)) uniffi.ferrostar.GeographicCoordinate(doorLat, doorLon) else null
  /** A recycling point, not part of the run: nothing to tick off. */
  val isDropOff: Boolean get() = kind in setOf("recycling", "foodbank", "warm", "charity", "point", "place")
}

/**
 * The phone app hands today's stops to the car screen here (the phone's own database stays the
 * record). What the driver ticks off in the car waits here until the phone app next opens and
 * takes it. Only today's to-do stops are kept; nothing leaves the phone.
 */
object PacklessRunStore {
  private const val PREFS = "packless_run"

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun save(c: Context, stopsJson: String, routingUrl: String, mapMode: String) {
    prefs(c).edit().putString("run", stopsJson).putString("routingUrl", routingUrl).putString("mapMode", mapMode).apply()
  }

  /** Keeps the last car screen crash (newest wins). [now] writes straight away, for a crashing app. */
  fun saveCarCrash(c: Context, trace: String, now: Boolean = false) {
    val e = prefs(c).edit().putString("carCrash", "${java.util.Date()}\n" + trace.take(4000))
    if (now) e.commit() else e.apply()
  }

  /** The last car screen crash, once; null when there wasn't one. */
  fun takeCarCrash(c: Context): String? {
    val v = prefs(c).getString("carCrash", null) ?: return null
    prefs(c).edit().remove("carCrash").apply()
    return v
  }

  fun setDriver(c: Context, on: Boolean) { prefs(c).edit().putBoolean("driver", on).apply() }

  /** Driver mode was on when the phone last said. Older builds had no switch, so a saved run counts as on. */
  fun isDriver(c: Context): Boolean = prefs(c).let { if (it.contains("driver")) it.getBoolean("driver", false) else it.contains("run") }

  fun mapMode(c: Context): MapMode = MapMode.from(prefs(c).getString("mapMode", "auto"))

  fun routingUrl(c: Context): String = prefs(c).getString("routingUrl", "").orEmpty()

  private fun results(c: Context): JSONArray = try { JSONArray(prefs(c).getString("results", "[]")) } catch (e: Exception) { JSONArray() }

  /** Today's stops still to do, in run order, minus any already ticked off in the car. */
  fun stops(c: Context): List<CarStop> {
    val doneInCar = results(c).let { r -> (0 until r.length()).map { r.getJSONObject(it).optString("id") }.toSet() }
    val arr = try { JSONArray(prefs(c).getString("run", "[]")) } catch (e: Exception) { JSONArray() }
    return (0 until arr.length()).mapNotNull { i ->
      val o = arr.optJSONObject(i) ?: return@mapNotNull null
      val id = o.optString("id")
      if (id.isBlank() || id in doneInCar) return@mapNotNull null
      CarStop(
        id = id,
        kind = o.optString("kind", "drop"),
        name = o.optString("name"),
        address = o.optString("address"),
        lat = if (o.isNull("lat")) null else o.optDouble("lat"),
        lon = if (o.isNull("lon")) null else o.optDouble("lon"),
        parcels = o.optInt("parcels", 0),
        door = o.optString("door").takeIf { it.isNotBlank() && it != "null" },
        doorLat = if (o.isNull("doorLat")) null else o.optDouble("doorLat").takeIf { !it.isNaN() },
        doorLon = if (o.isNull("doorLon")) null else o.optDouble("doorLon").takeIf { !it.isNaN() },
        locker = if (o.isNull("locker")) null else o.optInt("locker").takeIf { it > 0 },
      )
    }
  }

  /** The car marks a stop done ("done") or not possible ("failed"). */
  fun record(c: Context, id: String, status: String) {
    val r = results(c)
    r.put(JSONObject().put("id", id).put("status", status).put("at", System.currentTimeMillis()))
    prefs(c).edit().putString("results", r.toString()).apply()
  }

  /** Hands the car's ticks to the phone app and clears them. */
  fun take(c: Context): String {
    val r = prefs(c).getString("results", "[]") ?: "[]"
    prefs(c).edit().putString("results", "[]").apply()
    return r
  }
}
