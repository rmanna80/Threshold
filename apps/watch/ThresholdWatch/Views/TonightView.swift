import SwiftUI

/// During a night: the total, goal, pace, adding drinks, and pausing or ending the night.
struct TonightView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav
    @State private var confirmEnd = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let now = WallClock.nowMs(context.date)
            let pace = model.pace(now: now)
            ScrollView {
                VStack(spacing: 10) {
                    if let banner = model.banner {
                        BannerView(intervention: banner) { model.dismissBanner() }
                    }

                    TotalCard(total: pace.totalStandardDrinks, unknown: pace.totalUnknownStrength, goal: model.session?.goalSnapshot.maxStandardDrinksPerSession)

                    HStack(spacing: 6) {
                        Metric(icon: "clock", label: "Last drink", value: pace.timeSinceLastDrinkMs.map { "\(Format.duration(ms: $0)) ago" } ?? "—")
                        Metric(icon: "timer", label: "Last hour", value: Format.number(pace.windows[60]?.standardDrinks ?? 0))
                    }

                    Button { nav.go(.addDrink) } label: {
                        Label("Add a drink", systemImage: "plus.circle.fill")
                    }
                    .buttonStyle(PillButtonStyle())

                    Button { model.logWater() } label: {
                        Label("Water", systemImage: "drop.fill")
                    }
                    .buttonStyle(PillButtonStyle(fill: Theme.info.opacity(0.22), foreground: Theme.info))
                    .accessibilityHint("Adds a glass of water")

                    Button { nav.go(.drinks) } label: {
                        CardBox {
                            HStack(spacing: 8) {
                                IconBadge(systemName: "list.bullet")
                                VStack(alignment: .leading, spacing: 1) {
                                    Text("Tonight’s drinks").font(.headline).foregroundStyle(Theme.textPrimary)
                                    Text(model.activeDrinks.isEmpty ? "None yet" : "\(model.activeDrinks.count) · tap to change or delete")
                                        .font(.caption2).foregroundStyle(Theme.textSecondary)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").font(.caption2).foregroundStyle(Theme.textTertiary)
                            }
                        }
                    }
                    .buttonStyle(.plain)

                    Button { nav.go(.week) } label: { WeekCard(now: now) }
                        .buttonStyle(.plain)

                    if model.isPaused {
                        Button { model.resumeSession() } label: { Label("Resume", systemImage: "play.fill") }
                            .buttonStyle(PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.textPrimary))
                    } else {
                        Button { model.pauseSession() } label: { Label("Pause", systemImage: "pause.fill") }
                            .buttonStyle(PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.textPrimary))
                    }

                    Button { confirmEnd = true } label: { Label("End night", systemImage: "moon.zzz.fill") }
                        .buttonStyle(PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.accentLight))

                    Button { nav.go(.emergency) } label: { Label("Emergency info", systemImage: "cross.case.fill") }
                        .buttonStyle(PillButtonStyle(fill: Theme.safety.opacity(0.22), foreground: Theme.safety))

                    if let s = model.session {
                        Text("Started \(Format.time(s.startedAt)) · \(Format.duration(ms: now - s.startedAt))")
                            .font(.caption2)
                            .foregroundStyle(Theme.textTertiary)
                    }
                    SyncStatusLine()
                }
                .padding(.horizontal, 2)
            }
        }
        .navigationTitle(model.isPaused ? "Paused" : "Tonight")
        .confirmationDialog("End tonight?", isPresented: $confirmEnd) {
            Button("End night", role: .destructive) { model.endSession() }
            Button("Keep going", role: .cancel) {}
        } message: {
            Text("You can still change tonight’s drinks on your iPhone.")
        }
    }
}

struct TotalCard: View {
    @Environment(WatchSessionModel.self) private var model
    let total: Double
    let unknown: Int
    let goal: Double?

    var body: some View {
        CardBox(tint: Theme.surface) {
            Text("TONIGHT")
                .font(.caption2.weight(.semibold))
                .tracking(1.2)
                .foregroundStyle(Theme.brass)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(Format.number(total))
                    .font(.system(size: 46, weight: .light, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textPrimary)
                Text(total == 1 ? model.prefs.label : model.prefs.labelPlural)
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(2)
            }
            if let goal {
                GoalBar(value: total, goal: goal)
                Text(total > goal + 1e-9 ? "Past your goal of \(Format.number(goal))" : "Your goal: \(Format.number(goal))")
                    .font(.caption2)
                    .foregroundStyle(total > goal + 1e-9 ? Theme.safety : Theme.textSecondary)
            }
            if unknown > 0 {
                Text("+ \(unknown) with unknown strength")
                    .font(.caption2)
                    .foregroundStyle(Theme.textTertiary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(Format.number(total)) \(model.prefs.labelPlural) tonight\(goal.map { ", your goal is \(Format.number($0))" } ?? "")")
    }
}

struct Metric: View {
    let icon: String
    let label: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Label(label, systemImage: icon)
                .font(.caption2)
                .foregroundStyle(Theme.textTertiary)
                .lineLimit(1)
            Text(value)
                .font(.headline)
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.surface))
        .accessibilityElement(children: .combine)
    }
}

struct BannerView: View {
    let intervention: WatchIntervention
    let onDismiss: () -> Void

    var body: some View {
        CardBox(tint: Theme.surfaceRaised) {
            Label(intervention.title, systemImage: "bell.fill")
                .font(.headline)
                .foregroundStyle(Theme.accent)
            Text(intervention.body)
                .font(.footnote)
                .foregroundStyle(Theme.textPrimary)
            Button("Got it", action: onDismiss)
                .buttonStyle(PillButtonStyle(fill: Theme.accent.opacity(0.22), foreground: Theme.accent))
        }
        .accessibilityElement(children: .contain)
    }
}
