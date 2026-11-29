import SwiftUI
import WatchKit

/// This week against your goals (charts stay on the phone).
struct WeekView: View {
    @Environment(WatchSessionModel.self) private var model

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            let now = WallClock.nowMs(context.date)
            ScrollView {
                VStack(spacing: 10) {
                    if let w = model.week(now: now) {
                        CardBox {
                            Label("Drinks", systemImage: "wineglass.fill").font(.caption2).foregroundStyle(Theme.brass)
                            HStack(alignment: .firstTextBaseline, spacing: 4) {
                                Text(Format.number(w.standardDrinks))
                                    .font(.system(size: 38, weight: .light, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Theme.textPrimary)
                                Text(model.prefs.labelPlural).font(.caption2).foregroundStyle(Theme.textSecondary).lineLimit(2)
                            }
                            if let goal = model.weeklyGoal {
                                GoalBar(value: w.standardDrinks, goal: goal)
                                Text("Your weekly goal: \(Format.number(goal))").font(.caption2).foregroundStyle(Theme.textSecondary)
                            }
                            if w.unknownStrength > 0 {
                                Text("+ \(w.unknownStrength) with unknown strength").font(.caption2).foregroundStyle(Theme.textTertiary)
                            }
                        }
                        CardBox {
                            Label("Alcohol-free days", systemImage: "leaf.fill").font(.caption2).foregroundStyle(Theme.brass)
                            HStack(alignment: .firstTextBaseline, spacing: 4) {
                                Text("\(w.alcoholFreeDays)")
                                    .font(.system(size: 38, weight: .light, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(goalReached(w) ? Theme.goal : Theme.textPrimary)
                                Text("of \(w.elapsedDays) day\(w.elapsedDays == 1 ? "" : "s") so far").font(.caption2).foregroundStyle(Theme.textSecondary)
                            }
                            if let goal = model.alcoholFreeGoal {
                                Text(goalReached(w) ? "Goal of \(goal) reached" : "Your goal: \(goal) this week")
                                    .font(.caption2)
                                    .foregroundStyle(goalReached(w) ? Theme.goal : Theme.textSecondary)
                            }
                        }
                        Text("Charts and past weeks are in Progress on your iPhone.")
                            .font(.caption2)
                            .foregroundStyle(Theme.textTertiary)
                            .multilineTextAlignment(.center)
                    } else {
                        CardBox {
                            Text("Open Threshold on your iPhone to load this week. Drinks you add here are counted once it syncs.")
                                .font(.footnote)
                                .foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
                .padding(.horizontal, 2)
            }
        }
        .navigationTitle("This week")
    }

    /// Green marks a completed goal and is never shown while a night is in progress.
    private func goalReached(_ w: WeekMath.Summary) -> Bool {
        guard model.session == nil, let goal = model.alcoholFreeGoal else { return false }
        return w.alcoholFreeDays >= goal
    }
}

/// Two-question morning check-in. Turn the Digital Crown to pick a number; both are optional.
struct CheckinView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav
    let sessionId: String
    @State private var overall: Int? = nil
    @State private var sleep: Int? = nil

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                ScorePicker(title: "How rough do you feel?", hint: "0 fine · 10 very unwell", icon: "face.smiling", value: $overall)
                ScorePicker(title: "How well did you sleep?", hint: "0 very poorly · 10 great", icon: "bed.double.fill", value: $sleep)
                Button {
                    model.submitCheckin(sessionId: sessionId, overallSeverity: overall, sleepQuality: sleep)
                    nav.popToRoot()
                } label: {
                    Label("Save", systemImage: "checkmark")
                }
                .buttonStyle(PillButtonStyle())
                .disabled(overall == nil && sleep == nil)
                Text("More detail is in Mornings on your iPhone. Feeling confused, can’t keep fluids down, or worried? Get medical help.")
                    .font(.caption2)
                    .foregroundStyle(Theme.textTertiary)
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("Check-in")
    }
}

struct ScorePicker: View {
    let title: String
    let hint: String
    let icon: String
    @Binding var value: Int?

    var body: some View {
        CardBox {
            Label(title, systemImage: icon).font(.footnote.weight(.semibold)).foregroundStyle(Theme.textPrimary)
            Picker(title, selection: $value) {
                Text("Skip").tag(Int?.none)
                ForEach(0...10, id: \.self) { i in
                    Text("\(i)").tag(Int?.some(i))
                }
            }
            .pickerStyle(.wheel)
            .frame(height: 54)
            .labelsHidden()
            Text(hint).font(.caption2).foregroundStyle(Theme.textTertiary)
        }
    }
}

/// Always available, always free, and independent of any sensor. Works offline once the phone
/// has synced the list for your country.
struct EmergencyView: View {
    @Environment(WatchSessionModel.self) private var model

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if let e = model.emergency {
                    Button {
                        if let url = URL(string: "tel:\(e.number)") { WKApplication.shared().openSystemURL(url) }
                    } label: {
                        Label("Call \(e.number)", systemImage: "phone.fill")
                    }
                    .buttonStyle(PillButtonStyle(fill: Theme.safety, foreground: Theme.oak950))
                    .accessibilityHint("Calls emergency services")
                    Text(e.notes).font(.caption2).foregroundStyle(Theme.textSecondary)
                }
                Text("You can also press and hold the side button to use Emergency SOS.")
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
                Text("If you think someone may have alcohol poisoning, call for help now. Don’t wait for every sign.")
                    .font(.footnote)
                    .foregroundStyle(Theme.textPrimary)

                if let e = model.emergency {
                    CardBox {
                        Label("Signs of alcohol poisoning", systemImage: "exclamationmark.triangle.fill")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.safety)
                        ForEach(e.signs, id: \.self) { sign in
                            Text("• \(sign)").font(.caption2).foregroundStyle(Theme.textPrimary)
                        }
                    }
                    CardBox {
                        Label("What to do", systemImage: "list.number")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.brass)
                        ForEach(e.actions, id: \.self) { action in
                            Text("• \(action)").font(.caption2).foregroundStyle(Theme.textPrimary)
                        }
                    }
                } else {
                    Text("Open Threshold on your iPhone once to load your local emergency number and the warning signs.")
                        .font(.caption2)
                        .foregroundStyle(Theme.textTertiary)
                }
                Text("Threshold can’t detect or rule out alcohol poisoning. Watch sensors are not medical devices.")
                    .font(.caption2)
                    .foregroundStyle(Theme.textTertiary)
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("Emergency")
    }
}
