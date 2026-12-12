package uk.packless.nav

import android.content.Context
import android.view.ViewGroup
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.ln
import org.json.JSONArray
import org.json.JSONObject
import org.maplibre.compose.camera.CameraPosition
import org.maplibre.compose.camera.rememberCameraState
import org.maplibre.compose.expressions.dsl.asString
import org.maplibre.compose.expressions.dsl.const
import org.maplibre.compose.expressions.dsl.feature
import org.maplibre.compose.expressions.dsl.format
import org.maplibre.compose.expressions.dsl.span
import org.maplibre.compose.layers.CircleLayer
import org.maplibre.compose.layers.SymbolLayer
import org.maplibre.compose.map.MaplibreMap
import org.maplibre.compose.sources.GeoJsonData
import org.maplibre.compose.sources.rememberGeoJsonSource
import org.maplibre.compose.style.BaseStyle
import org.maplibre.spatialk.geojson.Position

/** One pin on the run map. */
private data class Pin(val lat: Double, val lon: Double, val n: Int, val kind: String, val next: Boolean, val done: Boolean)

/**
 * Today's run as a map: numbered pins, lime for drops, amber for collections, the next stop
 * larger. Same map style as our sat nav. Nothing is sent anywhere except map tile requests.
 */
class PacklessRunMapView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val pins = mutableStateOf<List<Pin>>(emptyList())
  private val dark = mutableStateOf(false)

  init {
    val compose = ComposeView(context).apply {
      setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
      setContent { RunMap(pins.value) }
    }
    addView(compose, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
  }

  fun setStops(json: String) {
    pins.value = try {
      val arr = JSONArray(json)
      (0 until arr.length()).mapNotNull { i ->
        val o = arr.optJSONObject(i) ?: return@mapNotNull null
        if (o.isNull("lat") || o.isNull("lon")) return@mapNotNull null
        Pin(o.optDouble("lat"), o.optDouble("lon"), o.optInt("n"), o.optString("kind"), o.optBoolean("next"), o.optBoolean("done"))
      }
    } catch (e: Exception) { emptyList() }
  }

  fun setDark(value: Boolean) { dark.value = value }
}

private fun geoJson(pins: List<Pin>): String {
  val features = JSONArray()
  pins.forEach { p ->
    features.put(
      JSONObject()
        .put("type", "Feature")
        .put("properties", JSONObject().put("n", p.n.toString()))
        .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray().put(p.lon).put(p.lat))),
    )
  }
  return JSONObject().put("type", "FeatureCollection").put("features", features).toString()
}

/** Centre and zoom that fit all the pins (UK latitudes), or a default view of the North West. */
private fun framing(pins: List<Pin>): CameraPosition {
  if (pins.isEmpty()) return CameraPosition(target = Position(-2.75, 53.28), zoom = 9.0)
  val minLat = pins.minOf { it.lat }; val maxLat = pins.maxOf { it.lat }
  val minLon = pins.minOf { it.lon }; val maxLon = pins.maxOf { it.lon }
  val span = maxOf(maxLon - minLon, (maxLat - minLat) * 1.7, 0.004)
  val zoom = (ln(360.0 / span) / ln(2.0) - 0.6).coerceIn(9.0, 16.0)
  return CameraPosition(target = Position((minLon + maxLon) / 2, (minLat + maxLat) / 2), zoom = zoom)
}

@Composable
private fun RunMap(pins: List<Pin>) {
  val camera = rememberCameraState(firstPosition = framing(pins))
  LaunchedEffect(pins) { camera.position = framing(pins) }
  MaplibreMap(
    modifier = Modifier.fillMaxSize(),
    baseStyle = BaseStyle.Uri("asset://packless-drive-style.json"),
    cameraState = camera,
  ) {
    PinLayer("drop", pins.filter { it.kind == "drop" && !it.done && !it.next }, Color(0xFFA3E635), 13)
    PinLayer("collection", pins.filter { it.kind != "drop" && !it.done && !it.next }, Color(0xFFFBBF24), 13)
    PinLayer("done", pins.filter { it.done }, Color(0xFF9AA39E), 10)
    PinLayer("next", pins.filter { it.next }, if (pins.firstOrNull { it.next }?.kind == "drop") Color(0xFFA3E635) else Color(0xFFFBBF24), 18)
  }
}

@Composable
@org.maplibre.compose.util.MaplibreComposable
private fun PinLayer(id: String, pins: List<Pin>, colour: Color, radius: Int) {
  val src = rememberGeoJsonSource(GeoJsonData.JsonString(geoJson(pins)))
  CircleLayer(
    id = "packless-pins-$id",
    source = src,
    color = const(colour),
    radius = const(radius.dp),
    strokeColor = const(Color(0xFF202624)),
    strokeWidth = const(3.dp),
  )
  SymbolLayer(
    id = "packless-pin-numbers-$id",
    source = src,
    textField = format(span(feature["n"].asString())),
    textFont = const(listOf("Noto Sans Bold")),
    textSize = const(if (radius >= 18) 15.sp else 12.sp),
    textColor = const(Color(0xFF202624)),
    textAllowOverlap = const(true),
    textIgnorePlacement = const(true),
  )
}
