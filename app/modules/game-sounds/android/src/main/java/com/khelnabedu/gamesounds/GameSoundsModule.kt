package com.khelnabedu.gamesounds

import android.media.AudioAttributes
import android.media.SoundPool
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The games' short sounds, through Android's SoundPool, which is made for this:
// they play over whatever music is on without pausing it, leave the headset's
// buttons to the music app, and go wherever media sound goes.
class GameSoundsModule : Module() {
  private var pool: SoundPool? = null
  private val ids = HashMap<String, Int>()

  override fun definition() = ModuleDefinition {
    Name("KhelGameSounds")

    // All of them at once, as the app starts: together they are well under 1 MB.
    OnCreate {
      val context = appContext.reactContext ?: return@OnCreate
      val made = SoundPool.Builder()
        .setMaxStreams(6)
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        .build()
      for (file in context.assets.list("game-sounds").orEmpty()) {
        context.assets.openFd("game-sounds/$file").use { ids[file.removeSuffix(".wav")] = made.load(it, 1) }
      }
      pool = made
    }

    Function("play") { name: String ->
      ids[name]?.let { pool?.play(it, 1f, 1f, 1, 0, 1f) }
      Unit
    }

    OnDestroy {
      pool?.release()
      pool = null
    }
  }
}
