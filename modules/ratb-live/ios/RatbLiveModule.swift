import ActivityKit
import ExpoModulesCore
import Foundation
import UIKit

// Expo bridge for the next-prayer Live Activity (Lock Screen and Dynamic Island).
//
// The countdown shows only in the 20 minutes before a prayer (and a few minutes after it comes in).
// - sync(...): when the app is open, starts the countdown if a prayer is that close, or ends it.
// - schedule(...): sends the coming prayer times to Ratb's push server (server/live-push), which
//   starts the countdown with a push 20 minutes before each prayer and ends it afterwards, even when
//   the app is closed. Needs iOS 17.2+ (push-to-start); older iPhones get it only while the app is open.
public class RatbLiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RatbLive")

    OnCreate {
      if #available(iOS 16.2, *) { RatbLivePush.shared.start() }
    }

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }

    Function("pushSupported") { () -> Bool in
      if #available(iOS 17.2, *) { return true }
      return false
    }

    AsyncFunction("sync") { (enabled: Bool, times: [Double], names: [String], next: String, now: String, rtl: Bool, lead: Double) in
      guard #available(iOS 16.2, *) else { return }
      await RatbLive.sync(enabled: enabled, times: times, names: names, next: next, nowText: now, rtl: rtl, lead: lead)
    }

    AsyncFunction("schedule") { (enabled: Bool, server: String, key: String, body: [String: Any]) in
      guard #available(iOS 16.2, *) else { return }
      RatbLivePush.shared.schedule(enabled: enabled, server: server, key: key, body: body)
    }
  }
}

// Starts watching for push tokens as soon as the app launches, including when iOS wakes it in the
// background to hand over the token of a countdown that a push has just started.
public class RatbLiveAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    if #available(iOS 16.2, *) { RatbLivePush.shared.start() }
    return true
  }
}
