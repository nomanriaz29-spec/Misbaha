import ExpoModulesCore

// Expo bridge for VolumeWatcher: setVolumeCounting(true/false); events "onVolumeKey" { up }.
public class RatbKeysModule: Module {
  private let watcher = VolumeWatcher()

  public func definition() -> ModuleDefinition {
    Name("RatbKeys")
    Events("onVolumeKey")

    OnCreate {
      self.watcher.onPress = { [weak self] up in
        self?.sendEvent("onVolumeKey", ["up": up])
      }
    }

    Function("setVolumeCounting") { (on: Bool) in
      DispatchQueue.main.async {
        if on { self.watcher.start() } else { self.watcher.stop() }
      }
    }

    OnAppEntersBackground {
      DispatchQueue.main.async { self.watcher.stop() }
    }
  }
}
