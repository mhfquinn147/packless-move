package uk.packless.nav

import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner

/** A short spoken lesson: a few lines, then a question, a pause to think, and the answer. */
data class AudioLesson(val title: String, val sub: String, val lines: List<String>, val question: String, val answer: String)

object PacklessListen {
  /** Seconds of quiet after a question, to think of the answer. */
  const val THINK_MS = 6000L

  val LESSONS = listOf(
    AudioLesson(
      "Broccoli stalks", "Raw ribbons with salt and oil",
      listOf(
        "Broccoli stalks. Don't bin them.",
        "Cut off the florets and cook those as normal.",
        "Trim the dry end with a thin slice.",
        "Peel off the tough skin. The skin can go in the compost.",
        "Shave the stalk into ribbons with a Y-peeler.",
        "Add sea salt and a drop of oil, and eat it raw. Sweet and crunchy.",
      ),
      "What do you use to shave a broccoli stalk into ribbons?", "A Y-peeler.",
    ),
    AudioLesson(
      "Potato peel crisps", "Oven, 12 to 15 minutes",
      listOf(
        "Potato peel crisps.",
        "Scrub the potatoes first, then peel as normal and keep every peel.",
        "Toss the peel with a little oil and a pinch of salt.",
        "Spread it on a tray in one layer, with no overlaps.",
        "Bake at 200 degrees for 12 to 15 minutes, until crisp.",
        "Season while hot: salt, pepper, smoked paprika.",
      ),
      "What temperature do you bake potato peel crisps at?", "200 degrees, for 12 to 15 minutes.",
    ),
    AudioLesson(
      "Herb stems", "A quick green sauce",
      listOf(
        "Herb stems. Parsley, coriander, basil.",
        "Pick off the leaves and use those as normal. Keep the stems.",
        "Chop the stems fine.",
        "Put them in a jar with oil, lemon juice and a pinch of salt.",
        "Shake it, and spoon it on eggs, potatoes or fish.",
        "Keep it in the fridge and use it within 3 days.",
      ),
      "How long does herb stem sauce keep in the fridge?", "Up to 3 days.",
    ),
    AudioLesson(
      "Bread ends", "Crispy garlic crumbs",
      listOf(
        "Bread ends. The stale heel nobody eats.",
        "Tear them up, crusts and all.",
        "Blitz or grate them into rough crumbs.",
        "Fry in a pan with oil and sliced garlic on a medium heat.",
        "Keep stirring for 3 to 4 minutes, until golden.",
        "Add lemon zest and chilli flakes, and sprinkle on pasta, soup or salad.",
      ),
      "How long do you fry the crumbs?", "3 to 4 minutes, stirring, until golden.",
    ),
    AudioLesson(
      "Pet food pouches", "Where they go",
      listOf(
        "Pet food pouches.",
        "Check whether your council takes them in the recycling bin.",
        "If not, rinse them out and let them dry.",
        "Take them to a supermarket soft plastics point, with carrier bags and film.",
        "The Near me screen can find recycling points near you.",
      ),
      "Where can rinsed pet food pouches go if your council doesn't take them?", "A supermarket soft plastics point.",
    ),
  )
}

/** Car screen: short spoken lessons and a quiz. Nothing to read or tap while it talks. */
class ListenScreen(carContext: CarContext) : Screen(carContext) {
  private val voice = CarVoice(carContext)

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onDestroy(owner: LifecycleOwner) { voice.shutdown() }
    })
  }

  override fun onGetTemplate(): Template = safely(carContext) { template() }
  private fun template(): Template {
    val rows = ItemList.Builder()
    PacklessListen.LESSONS.forEach { l ->
      rows.addItem(Row.Builder().setTitle(l.title).addText(l.sub).setOnClickListener { play(l) }.build())
    }
    rows.addItem(Row.Builder().setTitle("Quick quiz").addText("Five questions, with time to think").setOnClickListener { quiz() }.build())
    return ListTemplate.Builder()
      .setTitle("Listen and learn")
      .setHeaderAction(Action.BACK)
      .setSingleList(rows.build())
      .setActionStrip(ActionStrip.Builder().addAction(Action.Builder().setTitle("Stop").setOnClickListener { voice.stop() }.build()).build())
      .build()
  }

  private fun play(l: AudioLesson) {
    voice.say(l.lines.first())
    l.lines.drop(1).forEach { voice.queue(it) }
    ask(l)
    voice.queue("That's it. Pick another when you're ready.")
  }

  private fun quiz() {
    voice.say("Quick quiz. Five questions. Think of the answer before I say it.")
    PacklessListen.LESSONS.forEach { ask(it) }
    voice.queue("Quiz done. Well played.")
  }

  private fun ask(l: AudioLesson) {
    voice.queue("Question. ${l.question}")
    voice.pause(PacklessListen.THINK_MS)
    voice.queue("The answer: ${l.answer}")
  }
}
