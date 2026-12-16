import AVFoundation
import MediaPlayer
import UIKit

// Pocket mode on iPhone: each volume button press counts once. Only active while pocket mode is open.
// It watches the system volume; when a press moves it, it reports up/down and puts the volume back
// (through a hidden MPVolumeView, which also keeps the system volume banner from showing).
// The volume is moved away from 0 and 100% while counting so presses at the ends still register,
// and is restored to what it was when pocket mode closes.
final class VolumeWatcher {
  private var observer: NSKeyValueObservation?
  private var volumeView: MPVolumeView?
  private var base: Float = 0.5
  private var original: Float = 0.5
  private(set) var running = false
  var onPress: ((Bool) -> Void)?

  private func keyWindow() -> UIWindow? {
    UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
  }

  private func setVolume(_ value: Float) {
    guard let slider = volumeView?.subviews.compactMap({ $0 as? UISlider }).first else { return }
    slider.value = value
  }

  func start() {
    if running { return }
    running = true
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.ambient, options: [.mixWithOthers])
    try? session.setActive(true)

    let view = MPVolumeView(frame: CGRect(x: -2000, y: -2000, width: 1, height: 1))
    view.alpha = 0.01
    keyWindow()?.addSubview(view)
    volumeView = view

    original = session.outputVolume
    base = min(max(original, 0.15), 0.85)
    if abs(base - original) > 0.001 {
      // The slider only works once the view is in a window.
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
        guard let self = self, self.running else { return }
        self.setVolume(self.base)
      }
    }

    observer = session.observe(\.outputVolume, options: [.new]) { [weak self] _, change in
      guard let value = change.newValue else { return }
      DispatchQueue.main.async {
        guard let self = self, self.running else { return }
        if abs(value - self.base) < 0.001 { return } // our own reset
        self.onPress?(value > self.base)
        self.setVolume(self.base)
      }
    }
  }

  func stop() {
    if !running { return }
    running = false
    observer?.invalidate()
    observer = nil
    if abs(base - original) > 0.001 { setVolume(original) }
    let view = volumeView
    volumeView = nil
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { view?.removeFromSuperview() }
  }
}
