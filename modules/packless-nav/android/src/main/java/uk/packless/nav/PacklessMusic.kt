package uk.packless.nav

import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.SystemClock
import android.provider.MediaStore
import android.util.Log
import android.view.KeyEvent
import java.util.Locale

/**
 * Music and podcasts while driving, without touching the music app:
 * - big buttons send the phone's standard media keys to whatever is playing;
 * - at each drop, whatever is playing pauses as the stop comes up and carries on when the next drive starts;
 * - "play …" hands a search to the driver's own music app (Android's standard play-from-search).
 * Nothing is recorded or sent anywhere.
 */
object PacklessMusic {
  private const val PREFS = "packless_music"
  private const val TAG = "PacklessMusic"

  /** Known music apps a driver can name ("… on Spotify"). */
  private val APPS = linkedMapOf(
    "youtube music" to "com.google.android.apps.youtube.music",
    "spotify" to "com.spotify.music",
    "amazon music" to "com.amazon.mp3",
    "deezer" to "deezer.android.app",
    "apple music" to "com.apple.android.music",
    "bbc sounds" to "com.bbc.sounds",
  )

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun autoPause(c: Context): Boolean = prefs(c).getBoolean("autoPause", true)
  fun setAutoPause(c: Context, on: Boolean) = prefs(c).edit().putBoolean("autoPause", on).apply()

  private fun audio(c: Context) = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  fun isPlaying(c: Context): Boolean = try { audio(c).isMusicActive } catch (e: Exception) { false }

  fun key(c: Context, code: Int) {
    try {
      val am = audio(c)
      val t = SystemClock.uptimeMillis()
      am.dispatchMediaKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, code, 0))
      am.dispatchMediaKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_UP, code, 0))
    } catch (e: Exception) { Log.w(TAG, "media key", e) }
  }

  fun playPause(c: Context) = key(c, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
  fun next(c: Context) = key(c, KeyEvent.KEYCODE_MEDIA_NEXT)
  fun previous(c: Context) = key(c, KeyEvent.KEYCODE_MEDIA_PREVIOUS)

  /** As the stop comes up: pause whatever is playing, and remember that we did. */
  fun pauseForDrop(c: Context) {
    if (!autoPause(c) || !isPlaying(c)) return
    key(c, KeyEvent.KEYCODE_MEDIA_PAUSE)
    prefs(c).edit().putBoolean("pausedAtDrop", true).apply()
  }

  /** When the next drive starts: carry on, but only if we were the ones who paused it. */
  fun resumeAfterDrop(c: Context) {
    val p = prefs(c)
    if (!p.getBoolean("pausedAtDrop", false)) return
    p.edit().putBoolean("pausedAtDrop", false).apply()
    if (autoPause(c) && !isPlaying(c)) key(c, KeyEvent.KEYCODE_MEDIA_PLAY)
  }

  /** What a spoken line asks for. */
  sealed class Ask {
    object PlayPause : Ask()
    object Pause : Ask()
    object Resume : Ask()
    object Next : Ask()
    object Previous : Ask()
    data class Search(val query: String, val app: String?) : Ask()
  }

  private val MOODS = mapOf(
    "upbeat" to "upbeat driving songs", "chill" to "chilled driving music", "calm" to "chilled driving music",
    "relax" to "chilled driving music", "happy" to "feel good songs", "rock" to "classic rock driving",
    "dance" to "dance hits", "80s" to "80s hits", "90s" to "90s hits", "news" to "news podcast",
  )

  fun parse(words: String): Ask? {
    var w = words.lowercase(Locale.UK).trim().removeSuffix(".")
    if (w.isBlank()) return null
    when {
      Regex("^(pause|stop)( (the )?(music|song|podcast))?$").matches(w) -> return Ask.Pause
      Regex("^(play|resume|carry on|continue|unpause)( (the )?(music|song|podcast))?$").matches(w) -> return Ask.Resume
      Regex("^(next|skip)( (one|song|track|this))?$").matches(w) -> return Ask.Next
      Regex("^(back|previous|last)( (one|song|track))?$").matches(w) -> return Ask.Previous
    }
    var app: String? = null
    for ((name, pkg) in APPS) {
      val m = Regex("\\s+(on|in|with|using)\\s+$name$").find(w)
      if (m != null) { app = pkg; w = w.substring(0, m.range.first); break }
    }
    w = w.replace(Regex("^(play|put on|stick on|play me|i want|i want to hear)\\s+"), "").replace(Regex("^(some|something)\\s+"), "").trim()
    if (w.isBlank()) return Ask.Resume
    MOODS[w]?.let { return Ask.Search(it, app) }
    MOODS.entries.firstOrNull { w == "${it.key} music" || w == "something ${it.key}" }?.let { return Ask.Search(it.value, app) }
    return Ask.Search(w, app)
  }

  /** Hands a search to the driver's music app. False if no app on the phone can take it. */
  fun playFromSearch(c: Context, query: String, app: String?): Boolean {
    fun intent(pkg: String?) = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
      putExtra(SearchManager.QUERY, query)
      putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
      if (pkg != null) setPackage(pkg)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    for (i in listOf(intent(app), intent(null))) {
      try {
        if (i.resolveActivity(c.packageManager) != null) { c.startActivity(i); return true }
      } catch (e: Exception) { Log.w(TAG, "play from search", e) }
    }
    return false
  }

  /** Does what a spoken line asks. Returns a short line to say back, or null. */
  fun act(c: Context, words: String): String? = when (val a = parse(words)) {
    null -> null
    Ask.PlayPause -> { playPause(c); null }
    Ask.Pause -> { key(c, KeyEvent.KEYCODE_MEDIA_PAUSE); null }
    Ask.Resume -> { key(c, KeyEvent.KEYCODE_MEDIA_PLAY); null }
    Ask.Next -> { next(c); null }
    Ask.Previous -> { previous(c); null }
    is Ask.Search -> if (playFromSearch(c, a.query, a.app)) null else "No music app on this phone can play that."
  }
}
