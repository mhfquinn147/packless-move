package uk.packless.nav

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.stadiamaps.ferrostar.core.AndroidTtsObserver
import com.stadiamaps.ferrostar.core.SpokenInstructionObserver
import kotlin.math.roundToInt
import uniffi.ferrostar.SpokenInstruction

/**
 * The sat nav's voice as a sat nav, not as music: it plays on the navigation channel (so turning
 * the music down doesn't turn the directions down), the music dips while it talks, it can be
 * switched off, and the turn instructions are said the way a UK driver would say them.
 */
object NavVoice {
  val ATTRS: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences("packless_voice", Context.MODE_PRIVATE)
  fun muted(c: Context): Boolean = prefs(c).getBoolean("muted", false)
  fun setMuted(c: Context, on: Boolean) = prefs(c).edit().putBoolean("muted", on).apply()

  /** Puts a TextToSpeech on the navigation channel and dips the music while it talks. */
  fun setUp(c: Context, tts: TextToSpeech) {
    tts.setAudioAttributes(ATTRS)
    val am = c.applicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(ATTRS).build()
    tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(id: String?) { try { am.requestAudioFocus(focus) } catch (_: Exception) {} }
      override fun onDone(id: String?) { if (!tts.isSpeaking) try { am.abandonAudioFocusRequest(focus) } catch (_: Exception) {} }
      @Deprecated("Deprecated in Java")
      override fun onError(id: String?) { try { am.abandonAudioFocusRequest(focus) } catch (_: Exception) {} }
      override fun onError(id: String?, code: Int) { try { am.abandonAudioFocusRequest(focus) } catch (_: Exception) {} }
    })
  }

  private val ORDINALS = mapOf("1st" to "first", "2nd" to "second", "3rd" to "third", "4th" to "fourth", "5th" to "fifth", "6th" to "sixth")

  /** Says the routing engine's lines the way a UK sat nav would: shorter, in yards, "keep" not "bear". */
  fun tidy(line: String): String {
    var s = line.trim()
    // "2 tenths of a mile" -> "350 yards" (to the nearest 50); "a half mile" -> "half a mile".
    s = Regex("""(\d+) tenths? of a mile""").replace(s) { m -> "${(m.groupValues[1].toInt() * 176 / 50.0).roundToInt() * 50} yards" }
    s = s.replace("a half mile", "half a mile").replace("1 half mile", "half a mile")
    s = Regex("""\b(Bear|Move|Stay) (left|right)\b""").replace(s) { m -> "Keep ${m.groupValues[2]}" }
    s = Regex("""\b(bear|move|stay) (left|right)\b""").replace(s) { m -> "keep ${m.groupValues[2]}" }
    s = Regex("""Enter (?:the )?roundabout and take the (\w+) exit""").replace(s) { m -> "At the roundabout, take the ${ORDINALS[m.groupValues[1]] ?: m.groupValues[1]} exit" }
    s = Regex("""Enter (\S+?) and take the (\w+) exit""").replace(s) { m -> "At ${m.groupValues[1]}, take the ${ORDINALS[m.groupValues[2]] ?: m.groupValues[2]} exit" }
    s = Regex("""take the (\d(?:st|nd|rd|th)) exit""").replace(s) { m -> "take the ${ORDINALS[m.groupValues[1]] ?: m.groupValues[1]} exit" }
    s = s.replace("Make a U-turn", "Turn around when you can").replace("make a U-turn", "turn around when you can")
    s = Regex(""",? then,? """).replace(s, ", then ")
    s = s.replace("Your destination is on the ", "Your stop is on the ").replace("You have arrived at your destination", "You've arrived")
    return s
  }
}

/** Ferrostar's voice, with UK wording and the driver's mute choice kept between trips. */
class TidyVoice(private val inner: AndroidTtsObserver, private val context: Context) : SpokenInstructionObserver by inner {
  init { inner.setMuted(NavVoice.muted(context)) }

  override fun onSpokenInstructionTrigger(spokenInstruction: SpokenInstruction) {
    inner.onSpokenInstructionTrigger(spokenInstruction.copy(text = NavVoice.tidy(spokenInstruction.text), ssml = null))
  }

  override fun setMuted(isMuted: Boolean) {
    NavVoice.setMuted(context, isMuted)
    inner.setMuted(isMuted)
  }
}
