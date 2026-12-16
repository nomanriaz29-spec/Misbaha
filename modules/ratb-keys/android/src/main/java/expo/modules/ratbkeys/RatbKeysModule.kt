package expo.modules.ratbkeys

import android.view.KeyEvent
import android.view.Window
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Pocket mode on Android: the volume buttons count instead of changing the volume.
// While enabled, volume key presses on the app's window are caught and sent to JS as
// "onVolumeKey" events; when disabled (or the app is in the background) they work as usual.
class RatbKeysModule : Module() {
  private var enabled = false

  private inner class KeyCatcher(val base: Window.Callback) : Window.Callback by base {
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
      val code = event.keyCode
      if (enabled && (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN)) {
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
          sendEvent("onVolumeKey", mapOf("up" to (code == KeyEvent.KEYCODE_VOLUME_UP)))
        }
        return true // consumed: the volume doesn't change while counting
      }
      return base.dispatchKeyEvent(event)
    }
  }

  private fun attach() {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      val window = activity.window ?: return@runOnUiThread
      val current = window.callback ?: return@runOnUiThread
      if (current !is KeyCatcher) window.callback = KeyCatcher(current)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("RatbKeys")
    Events("onVolumeKey")

    Function("setVolumeCounting") { on: Boolean ->
      enabled = on
      if (on) attach()
    }

    OnActivityEntersBackground { enabled = false }
  }
}
