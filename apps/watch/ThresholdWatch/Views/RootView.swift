import Observation
import SwiftUI

/// Screens reachable from Home and Tonight. Logging a drink returns straight to the top.
enum WatchRoute: Hashable {
    case addDrink
    case category(String)
    case portion(WatchProtocol.Beverage)
    case drinks
    case editDrink(String)
    case week
    case checkin(String)
    case emergency
    case research
}

@Observable
final class WatchNavigator {
    var path: [WatchRoute] = []
    func go(_ route: WatchRoute) { path.append(route) }
    func popToRoot() { path.removeAll() }
}

struct RootView: View {
    @Environment(WatchSessionModel.self) private var model
    @State private var nav = WatchNavigator()

    var body: some View {
        NavigationStack(path: $nav.path) {
            Group {
                if model.session != nil {
                    TonightView()
                } else {
                    HomeView()
                }
            }
            .navigationDestination(for: WatchRoute.self) { route in
                destination(route)
                    .containerBackground(Theme.backdrop, for: .navigation)
            }
            .containerBackground(Theme.backdrop, for: .navigation)
        }
        .environment(nav)
        .tint(Theme.accent)
        .onChange(of: model.session?.id) { _, _ in nav.popToRoot() }
    }

    @ViewBuilder
    private func destination(_ route: WatchRoute) -> some View {
        switch route {
        case .addDrink: AddDrinkView()
        case .category(let c): CategoryView(category: c)
        case .portion(let b): PortionView(beverage: b)
        case .drinks: DrinkListView()
        case .editDrink(let id): EditDrinkView(drinkId: id)
        case .week: WeekView()
        case .checkin(let sessionId): CheckinView(sessionId: sessionId)
        case .emergency: EmergencyView()
        case .research: ResearchView()
        }
    }
}

struct SyncStatusLine: View {
    @Environment(WatchSessionModel.self) private var model

    var body: some View {
        let text: String = {
            if !model.hasPhoneContext { return "Open Threshold on your iPhone to sync" }
            if model.pendingCount > 0 { return model.reachable ? "Syncing \(model.pendingCount)…" : "Saved on watch · \(model.pendingCount) to sync" }
            return model.reachable ? "Synced with iPhone" : "Saved on watch"
        }()
        Label(text, systemImage: model.pendingCount > 0 ? "arrow.triangle.2.circlepath" : "iphone")
            .font(.caption2)
            .foregroundStyle(Theme.textTertiary)
            .frame(maxWidth: .infinity, alignment: .center)
            .accessibilityLabel("Sync status: \(text)")
    }
}

/// Before a night: start it, check in about last night, see the week, emergency info.
struct HomeView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            let now = WallClock.nowMs(context.date)
            ScrollView {
                VStack(spacing: 10) {
                    VStack(spacing: 2) {
                        Image(systemName: "wineglass.fill")
                            .font(.title3)
                            .foregroundStyle(Theme.accent)
                            .accessibilityHidden(true)
                        Text("Threshold")
                            .font(Theme.serif(.title3))
                            .foregroundStyle(Theme.textPrimary)
                    }

                    Button {
                        model.startEvening()
                    } label: {
                        Label("Start tonight", systemImage: "moon.stars.fill")
                    }
                    .buttonStyle(PillButtonStyle())
                    .accessibilityHint("Starts keeping track of tonight’s drinks")

                    if let prompt = model.checkinPrompt(now: now) {
                        Button { nav.go(.checkin(prompt.sessionId)) } label: {
                            CardBox {
                                HStack(spacing: 8) {
                                    IconBadge(systemName: "sunrise.fill", color: Theme.accent)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text("How are you feeling?").font(.headline).foregroundStyle(Theme.textPrimary)
                                        Text("Check in about last night").font(.caption2).foregroundStyle(Theme.textSecondary)
                                    }
                                }
                            }
                        }
                        .buttonStyle(.plain)
                    }

                    Button { nav.go(.week) } label: { WeekCard(now: now) }
                        .buttonStyle(.plain)

                    Button { nav.go(.emergency) } label: {
                        Label("Emergency info", systemImage: "cross.case.fill")
                    }
                    .buttonStyle(PillButtonStyle(fill: Theme.safety.opacity(0.22), foreground: Theme.safety))

                    SyncStatusLine()
                    if model.prefs.researchRecording == true {
                        Button("Research recorder") { nav.go(.research) }
                            .font(.footnote)
                    }
                }
                .padding(.horizontal, 2)
            }
        }
    }
}

/// Compact weekly summary used on Home and Tonight.
struct WeekCard: View {
    @Environment(WatchSessionModel.self) private var model
    let now: EpochMs

    var body: some View {
        CardBox {
            HStack(spacing: 8) {
                IconBadge(systemName: "calendar")
                Text("This week").font(.headline).foregroundStyle(Theme.textPrimary)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.caption2).foregroundStyle(Theme.textTertiary)
            }
            if let w = model.week(now: now) {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(Format.number(w.standardDrinks)).font(.title3.weight(.semibold)).monospacedDigit().foregroundStyle(Theme.textPrimary)
                    Text(model.weeklyGoal.map { "of \(Format.number($0)) goal" } ?? model.prefs.labelPlural)
                        .font(.caption2).foregroundStyle(Theme.textSecondary)
                }
                if let goal = model.weeklyGoal { GoalBar(value: w.standardDrinks, goal: goal) }
                Text("\(w.alcoholFreeDays) alcohol-free day\(w.alcoholFreeDays == 1 ? "" : "s") so far")
                    .font(.caption2)
                    .foregroundStyle(afGoalReached(w) ? Theme.goal : Theme.textSecondary)
            } else {
                Text("Open Threshold on your iPhone to load this week.")
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint("Shows this week’s details")
    }

    /// Green marks a completed goal, and is never shown while a night is in progress.
    private func afGoalReached(_ w: WeekMath.Summary) -> Bool {
        guard model.session == nil, let goal = model.alcoholFreeGoal else { return false }
        return w.alcoholFreeDays >= goal
    }
}
