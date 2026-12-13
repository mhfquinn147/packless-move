package uk.packless.nav

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.stadiamaps.ferrostar.maplibreui.runtime.NavigationCameraOptions
import com.stadiamaps.ferrostar.maplibreui.runtime.navigationCameraOptions
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import org.maplibre.compose.expressions.dsl.asNumber
import org.maplibre.compose.expressions.dsl.const
import org.maplibre.compose.expressions.dsl.feature
import org.maplibre.compose.expressions.value.CirclePitchAlignment
import org.maplibre.compose.layers.CircleLayer
import org.maplibre.compose.layers.FillExtrusionLayer
import org.maplibre.compose.sources.GeoJsonData
import org.maplibre.compose.sources.getBaseSource
import org.maplibre.compose.sources.rememberGeoJsonSource
import org.maplibre.compose.util.MaplibreComposable
import uniffi.ferrostar.GeographicCoordinate

/**
 * How the sat nav map looks. Drivers said full 3D all the time gets in the way: buildings hide
 * the road and it takes more than a glance. So by default the map is flat and clear while
 * driving, and 3D buildings rise only in the last 200 m, where they help pick out the door.
 */
enum class MapMode(val key: String) {
  NEAR_STOP("auto"), FLAT("flat"), ALWAYS_3D("3d");

  companion object {
    fun from(key: String?): MapMode = entries.firstOrNull { it.key == key } ?: NEAR_STOP
  }
}

object PacklessMap {
  /** Flat style (no 3D buildings); our own 3D layer is added on top when wanted. */
  const val STYLE = "asset://packless-drive-style-flat.json"

  fun show3d(mode: MapMode, nearStop: Boolean): Boolean = when (mode) {
    MapMode.FLAT -> false
    MapMode.ALWAYS_3D -> true
    MapMode.NEAR_STOP -> nearStop
  }

  /** Gentle tilt while driving so the road ahead stays readable; closer and steeper at the stop. */
  @Composable
  fun camera(mode: MapMode, nearStop: Boolean): NavigationCameraOptions {
    val base = navigationCameraOptions()
    return when {
      nearStop && mode != MapMode.FLAT -> base.copy(navigationZoom = 18.0, navigationTilt = 58.0)
      nearStop -> base.copy(navigationZoom = 17.6, navigationTilt = 25.0)
      mode == MapMode.ALWAYS_3D -> base.copy(navigationZoom = 16.6, navigationTilt = 52.0)
      else -> base.copy(navigationZoom = 16.2, navigationTilt = 25.0)
    }
  }
}

/** 3D buildings from the map's own building data, in brick tones. */
@Composable
@MaplibreComposable
fun PacklessBuildings3d() {
  getBaseSource("ofm")?.let { ofm ->
    FillExtrusionLayer(
      id = "packless-buildings-3d",
      source = ofm,
      sourceLayer = "building",
      minZoom = 14f,
      color = const(Color(0xFFB5654A)),
      base = feature["render_min_height"].asNumber(),
      height = feature["render_height"].asNumber(),
      opacity = const(0.92f),
      verticalGradient = const(true),
    )
  }
}

/** The stop: a lime ring on the ground and a slim post above the roofs, so it stands out. */
@Composable
@MaplibreComposable
fun PacklessStopMarker(target: GeographicCoordinate, tall: Boolean) {
  val point = """{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[${target.lng},${target.lat}]}}]}"""
  val ring = rememberGeoJsonSource(GeoJsonData.JsonString(point))
  CircleLayer(
    id = "packless-stop-ring",
    source = ring,
    color = const(Color(0xFFA3E635)),
    radius = const(16.dp),
    opacity = const(0.4f),
    strokeColor = const(Color(0xFF202624)),
    strokeWidth = const(4.dp),
    pitchAlignment = const(CirclePitchAlignment.Map),
  )
  if (tall) {
    val post = rememberGeoJsonSource(GeoJsonData.JsonString(circle(target, 1.5, 14)))
    FillExtrusionLayer(
      id = "packless-stop-post",
      source = post,
      color = const(Color(0xFFA3E635)),
      height = const(24f),
      base = const(0f),
      opacity = const(0.95f),
    )
  }
  CircleLayer(
    id = "packless-stop-dot",
    source = ring,
    color = const(Color(0xFF202624)),
    radius = const(6.dp),
    strokeColor = const(Color.White),
    strokeWidth = const(2.dp),
    pitchAlignment = const(CirclePitchAlignment.Map),
  )
}

private fun circle(c: GeographicCoordinate, radiusM: Double, sides: Int): String {
  val dLat = radiusM / 111_320.0
  val dLon = radiusM / (111_320.0 * cos(Math.toRadians(c.lat)))
  val pts = (0..sides).joinToString(",") { i ->
    val a = 2 * PI * i / sides
    "[${c.lng + dLon * cos(a)},${c.lat + dLat * sin(a)}]"
  }
  return """{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[$pts]]}}]}"""
}

/** The door itself (when WhichDoor knows it): an amber dot with a dark ring, beside the stop marker. */
@Composable
@MaplibreComposable
fun PacklessDoorMarker(door: GeographicCoordinate) {
  val point = """{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[${door.lng},${door.lat}]}}]}"""
  val src = rememberGeoJsonSource(GeoJsonData.JsonString(point))
  CircleLayer(
    id = "packless-door",
    source = src,
    color = const(Color(0xFFFBBF24)),
    radius = const(9.dp),
    strokeColor = const(Color(0xFF202624)),
    strokeWidth = const(3.dp),
    pitchAlignment = const(CirclePitchAlignment.Map),
  )
}
