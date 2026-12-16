package uk.packless.nav

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class NavRequest : Record {
  @Field val lat: Double = 0.0
  @Field val lon: Double = 0.0
  @Field val name: String = ""
  @Field val address: String = ""
  @Field val door: String = ""
  @Field val mapMode: String = "auto"
  @Field val doorLat: Double = 0.0
  @Field val doorLon: Double = 0.0
  @Field val routingUrl: String = ""
  @Field val vehicle: String = "van"
  @Field val simulate: Boolean = false
}

class PacklessNavModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("PacklessNav")

    AsyncFunction("start") { req: NavRequest, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null || req.routingUrl.isBlank()) {
        promise.resolve("failed")
        return@AsyncFunction
      }
      pending?.resolve("exited")
      pending = promise
      val intent = Intent(activity, PacklessNavActivity::class.java)
        .putExtra("lat", req.lat)
        .putExtra("lon", req.lon)
        .putExtra("name", req.name)
        .putExtra("address", req.address)
        .putExtra("door", req.door)
        .putExtra("mapMode", req.mapMode)
        .putExtra("doorLat", req.doorLat)
        .putExtra("doorLon", req.doorLon)
        .putExtra("routingUrl", req.routingUrl)
        .putExtra("vehicle", req.vehicle)
        .putExtra("simulate", req.simulate)
      activity.startActivityForResult(intent, REQUEST)
    }

    // Hands today's to-do stops (JSON array, in run order) to the Android Auto screen.
    Function("syncRun") { stopsJson: String, routingUrl: String, mapMode: String ->
      appContext.reactContext?.let { PacklessRunStore.save(it, stopsJson, routingUrl, mapMode) }
    }

    // The last car screen crash, once (or null), so Profile can show it.
    Function("takeCarCrash") {
      appContext.reactContext?.let { PacklessRunStore.takeCarCrash(it) }
    }

    // Music while driving: pause at each drop (on by default), media keys, and play-from-search.
    Function("setMusicAutoPause") { on: Boolean ->
      appContext.reactContext?.let { PacklessMusic.setAutoPause(it, on) }
    }
    Function("getMusicAutoPause") {
      appContext.reactContext?.let { PacklessMusic.autoPause(it) } ?: true
    }
    Function("music") { action: String ->
      appContext.reactContext?.let { c ->
        when (action) {
          "playpause" -> PacklessMusic.playPause(c)
          "next" -> PacklessMusic.next(c)
          "previous" -> PacklessMusic.previous(c)
        }
      }
    }
    Function("playFromSearch") { query: String ->
      appContext.reactContext?.let { c ->
        when (val a = PacklessMusic.parse(query)) {
          is PacklessMusic.Ask.Search -> PacklessMusic.playFromSearch(c, a.query, a.app)
          null -> false
          else -> { PacklessMusic.act(c, query); true }
        }
      } ?: false
    }

    // Driver mode on: the car opens on today's run. Off: the car opens on Near me only.
    Function("setDriverMode") { on: Boolean ->
      appContext.reactContext?.let { PacklessRunStore.setDriver(it, on) }
    }

    // Stops ticked off in the car since last asked: JSON array of {id, status, at}.
    Function("takeCarResults") {
      appContext.reactContext?.let { PacklessRunStore.take(it) } ?: "[]"
    }

    // Reads the lines of text in a photo, on the phone (ML Kit, offline). Returns them top to bottom.
    AsyncFunction("readText") { uri: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) { promise.resolve(emptyList<String>()); return@AsyncFunction }
      try {
        val image = InputImage.fromFilePath(ctx, Uri.parse(uri))
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(image)
          .addOnSuccessListener { text ->
            val lines = text.textBlocks
              .sortedBy { it.boundingBox?.top ?: 0 }
              .flatMap { b -> b.lines.map { it.text } }
            promise.resolve(lines)
          }
          .addOnFailureListener { promise.resolve(emptyList<String>()) }
      } catch (e: Exception) {
        promise.resolve(emptyList<String>())
      }
    }

    // Today's run as a map (numbered pins).
    View(PacklessRunMapView::class) {
      Prop("stops") { view: PacklessRunMapView, json: String -> view.setStops(json) }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST) return@OnActivityResult
      val result = payload.data?.getStringExtra("result")
        ?: if (payload.resultCode == Activity.RESULT_OK) "arrived" else "exited"
      pending?.resolve(result)
      pending = null
    }
  }

  companion object {
    private const val REQUEST = 4721
  }
}
