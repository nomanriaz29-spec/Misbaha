import ActivityKit
import SwiftUI
import WidgetKit

// Lock Screen and Dynamic Island countdown to the next prayer. It appears 20 minutes before each
// prayer: started by a push from Ratb's server (iOS 17.2+), or by the app when it's open in that window
// (modules/ratb-live, src/lib/live.js, server/live-push). Once the prayer comes in it says so until it ends.

private let lBg = Color(red: 15 / 255, green: 26 / 255, blue: 25 / 255)
private let lFg = Color(red: 233 / 255, green: 229 / 255, blue: 217 / 255)
private let lMuted = Color(red: 143 / 255, green: 162 / 255, blue: 157 / 255)
private let lBrass = Color(red: 214 / 255, green: 166 / 255, blue: 81 / 255)

struct NextPrayer: Equatable {
  let name: String
  let at: Date
}

func nextPrayer(in state: PrayerCountdownAttributes.ContentState, now: Date = Date()) -> NextPrayer? {
  for (i, t) in state.times.enumerated() where t > now.timeIntervalSince1970 {
    return NextPrayer(name: i < state.names.count ? state.names[i] : "", at: Date(timeIntervalSince1970: t))
  }
  return nil
}

// The prayer that has just come in, once every time in the state is past.
func arrivedPrayer(in state: PrayerCountdownAttributes.ContentState, now: Date = Date()) -> String? {
  guard nextPrayer(in: state, now: now) == nil, let last = state.names.last else { return nil }
  return last
}

private struct Countdown: View {
  let to: Date
  var body: some View {
    // Counts down and stops at 0:00 (instead of counting up again like .timer).
    Text(timerInterval: Date()...max(Date(), to), countsDown: true)
      .monospacedDigit()
  }
}

private struct BeadMark: View {
  var size: CGFloat = 18
  private func angle(_ i: Int) -> CGFloat {
    let deg: CGFloat = -90 + (360 / 16.6) * (1.3 + CGFloat(i))
    return deg * .pi / 180
  }

  var body: some View {
    let r: CGFloat = size * 0.4
    let d: CGFloat = size * 0.13
    ZStack {
      ForEach(0..<15, id: \.self) { i in
        let a = angle(i)
        Circle().fill(lBrass).frame(width: d, height: d)
          .offset(x: r * cos(a), y: r * sin(a))
      }
      Capsule().fill(lBrass).frame(width: size * 0.09, height: size * 0.22).offset(y: -size * 0.42)
    }
    .frame(width: size, height: size)
  }
}

struct PrayerLockScreenView: View {
  let context: ActivityViewContext<PrayerCountdownAttributes>

  var body: some View {
    let np = nextPrayer(in: context.state)
    let arrived = arrivedPrayer(in: context.state)
    HStack(spacing: 12) {
      BeadMark(size: 30)
      VStack(alignment: .leading, spacing: 2) {
        Text((arrived != nil ? (context.state.now ?? context.state.next) : context.state.next).uppercased())
          .font(.system(size: 11, weight: .semibold)).foregroundStyle(arrived != nil ? lBrass : lMuted)
        Text(np?.name ?? arrived ?? "—").font(.system(size: 20, weight: .semibold)).foregroundStyle(lFg)
        if !context.attributes.place.isEmpty {
          Text(context.attributes.place).font(.system(size: 12)).foregroundStyle(lMuted).lineLimit(1)
        }
      }
      Spacer(minLength: 8)
      VStack(alignment: .trailing, spacing: 2) {
        if let np {
          Countdown(to: np.at).font(.system(size: 28, weight: .light, design: .serif)).foregroundStyle(lBrass)
            .multilineTextAlignment(.trailing).frame(maxWidth: 120, alignment: .trailing)
          Text(np.at, style: .time).font(.system(size: 12)).foregroundStyle(lMuted)
        }
      }
    }
    .padding(16)
    .environment(\.layoutDirection, context.state.rtl ? .rightToLeft : .leftToRight)
    .activityBackgroundTint(lBg)
    .activitySystemActionForegroundColor(lFg)
  }
}

struct PrayerLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PrayerCountdownAttributes.self) { context in
      PrayerLockScreenView(context: context)
    } dynamicIsland: { context in
      let np = nextPrayer(in: context.state)
      let arrived = arrivedPrayer(in: context.state)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 6) {
            BeadMark(size: 20)
            VStack(alignment: .leading, spacing: 0) {
              Text(arrived != nil ? (context.state.now ?? context.state.next) : context.state.next)
                .font(.system(size: 11)).foregroundStyle(arrived != nil ? lBrass : lMuted)
              Text(np?.name ?? arrived ?? "—").font(.system(size: 17, weight: .semibold)).foregroundStyle(lFg)
            }
          }
          .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let np {
            VStack(alignment: .trailing, spacing: 0) {
              Countdown(to: np.at).font(.system(size: 22, weight: .light, design: .serif)).foregroundStyle(lBrass)
                .multilineTextAlignment(.trailing).frame(maxWidth: 100, alignment: .trailing)
              Text(np.at, style: .time).font(.system(size: 11)).foregroundStyle(lMuted)
            }
            .padding(.trailing, 4)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          if !context.attributes.place.isEmpty {
            Text(context.attributes.place).font(.system(size: 12)).foregroundStyle(lMuted).lineLimit(1)
          }
        }
      } compactLeading: {
        HStack(spacing: 4) {
          BeadMark(size: 16)
          Text(np?.name ?? arrived ?? "").font(.system(size: 13, weight: .semibold)).foregroundStyle(lFg).lineLimit(1)
        }
      } compactTrailing: {
        if let np {
          Countdown(to: np.at).font(.system(size: 13, weight: .semibold)).foregroundStyle(lBrass)
            .multilineTextAlignment(.trailing).frame(maxWidth: 52)
        } else if arrived != nil {
          Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(lBrass)
        }
      } minimal: {
        BeadMark(size: 16)
      }
      .keylineTint(lBrass)
    }
  }
}
