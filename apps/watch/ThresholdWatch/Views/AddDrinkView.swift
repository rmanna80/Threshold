import SwiftUI

private struct MenuSection: Identifiable {
    let category: String
    let title: String
    var id: String { category }
}

/// Menu sections in the same order as the phone.
private let menuSections: [MenuSection] = [
    MenuSection(category: "beer", title: "Beer"),
    MenuSection(category: "wine", title: "Wine"),
    MenuSection(category: "spirits", title: "Whiskey & spirits"),
    MenuSection(category: "cocktail", title: "Cocktails"),
    MenuSection(category: "mixed_drink", title: "Mixed drinks"),
    MenuSection(category: "hard_seltzer", title: "Hard seltzer"),
    MenuSection(category: "cider", title: "Cider"),
    MenuSection(category: "nonalcoholic", title: "Alcohol-free"),
    MenuSection(category: "water", title: "Water"),
]

/// Before the first sync with the phone: a few common drinks at typical label strengths.
private let offlineDefaults: [WatchProtocol.Beverage] = [
    .init(id: "template:beer_regular_12oz", name: "Beer (regular)", category: "beer", servingValue: 12, servingUnit: "fl_oz_us", abvPercent: 5),
    .init(id: "template:wine_red_5oz", name: "Red wine", category: "wine", servingValue: 5, servingUnit: "fl_oz_us", abvPercent: 13.5),
    .init(id: "template:spirit_shot_1_5oz", name: "Spirit shot (40%)", category: "spirits", servingValue: 1.5, servingUnit: "fl_oz_us", abvPercent: 40),
    .init(id: "template:seltzer_12oz", name: "Hard seltzer", category: "hard_seltzer", servingValue: 12, servingUnit: "fl_oz_us", abvPercent: 5),
    .init(id: "template:water_glass", name: "Water", category: "water", servingValue: 8, servingUnit: "fl_oz_us", abvPercent: 0),
]

extension WatchSessionModel {
    /// The full menu from the phone, or the offline defaults before the first sync.
    var drinkMenu: [WatchProtocol.Beverage] { menu.isEmpty ? offlineDefaults : menu }
}

/// Step 1: pick from your usual drinks or browse the menu by type.
struct AddDrinkView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav

    private var usual: [WatchProtocol.Beverage] {
        Array(model.beverages.filter { $0.category != "water" }.prefix(4))
    }

    var body: some View {
        List {
            if !usual.isEmpty {
                Section("Your usual") {
                    ForEach(usual) { b in
                        Button { nav.go(.portion(b)) } label: { BeverageRow(beverage: b) }
                    }
                }
            }
            Section("The menu") {
                ForEach(menuSections.filter { s in model.drinkMenu.contains { $0.category == s.category } }) { s in
                    Button { nav.go(.category(s.category)) } label: {
                        HStack(spacing: 8) {
                            IconBadge(systemName: Theme.icon(for: s.category), color: s.category == "water" ? Theme.info : Theme.accent)
                            Text(s.title).font(.headline).foregroundStyle(Theme.textPrimary)
                        }
                    }
                }
            }
            if model.menu.isEmpty {
                Text("Open Threshold on your iPhone to load the full menu.")
                    .font(.caption2)
                    .foregroundStyle(Theme.textTertiary)
                    .listRowBackground(Color.clear)
            }
        }
        .navigationTitle("Add a drink")
    }
}

/// Step 2: drinks of one type.
struct CategoryView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav
    let category: String

    var body: some View {
        List(model.drinkMenu.filter { $0.category == category }) { b in
            Button { nav.go(.portion(b)) } label: { BeverageRow(beverage: b) }
        }
        .navigationTitle(menuSections.first { $0.category == category }?.title ?? "Drinks")
    }
}

struct BeverageRow: View {
    let beverage: WatchProtocol.Beverage

    var body: some View {
        HStack(spacing: 8) {
            IconBadge(systemName: Theme.icon(for: beverage.category), color: beverage.category == "water" ? Theme.info : Theme.accent, size: 26)
            VStack(alignment: .leading, spacing: 1) {
                Text(beverage.name).font(.headline).foregroundStyle(Theme.textPrimary).lineLimit(2)
                Text(detail).font(.caption2).foregroundStyle(Theme.textSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var detail: String {
        let size = Format.serving(beverage)
        guard let abv = beverage.abvPercent else { return "\(size) · strength unknown" }
        if beverage.category == "water" || abv == 0 { return "\(size) · no alcohol" }
        if beverage.typicalRecipe == true { return "\(size) · typical recipe" }
        return "\(size) · \(Format.number(abv))%"
    }
}

/// Step 3: how much of it, with what it counts as. Logging returns to Tonight.
struct PortionView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav
    let beverage: WatchProtocol.Beverage

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                IconBadge(systemName: Theme.icon(for: beverage.category), color: Theme.accent, size: 36)
                Text(beverage.name)
                    .font(Theme.serif(.headline))
                    .foregroundStyle(Theme.textPrimary)
                    .multilineTextAlignment(.center)
                Text(countsAs(1))
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
                    .multilineTextAlignment(.center)
                if beverage.typicalRecipe == true || beverage.abvVaries == true {
                    Text(beverage.typicalRecipe == true ? "Estimated from a typical recipe. Change it on your iPhone if yours was different." : "Strength varies by brand. Change it on your iPhone if you know it.")
                        .font(.caption2)
                        .foregroundStyle(Theme.textTertiary)
                        .multilineTextAlignment(.center)
                }
                Text("How much did you drink?")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.brass)
                    .padding(.top, 4)
                ForEach([1.0, 0.75, 0.5, 0.25], id: \.self) { f in
                    Button {
                        if model.log(beverage: beverage, fraction: f) { nav.popToRoot() }
                    } label: {
                        Text(Format.portion(f))
                    }
                    .buttonStyle(f == 1 ? PillButtonStyle() : PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.textPrimary))
                    .accessibilityLabel(Text(spokenLabel(f)))
                }
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("How much?")
    }

    private func spokenLabel(_ f: Double) -> String {
        f == 1 ? "Add the whole \(beverage.name)" : "Add \(Format.spokenPortion(f)) of the \(beverage.name)"
    }

    private func countsAs(_ fraction: Double) -> String {
        if beverage.category == "water" || beverage.abvPercent == 0 { return "No alcohol" }
        guard let std = model.preview(beverage, fraction: fraction) else { return "Strength unknown — counted as a drink, not added to the total" }
        let label = std == 1 ? model.prefs.label : model.prefs.labelPlural
        return "The whole drink counts as \(Format.number(std)) \(label)"
    }
}

/// Tonight's drinks, newest first. Tap to change the amount or delete.
struct DrinkListView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(WatchNavigator.self) private var nav

    var body: some View {
        List {
            if model.activeDrinks.isEmpty {
                Text("No drinks yet tonight").foregroundStyle(Theme.textSecondary)
            }
            ForEach(model.activeDrinks) { d in
                Button { nav.go(.editDrink(d.id)) } label: { DrinkRow(drink: d) }
            }
            .onDelete { idx in
                let items = idx.map { model.activeDrinks[$0] }
                for d in items { model.delete(d) }
            }
        }
        .navigationTitle("Tonight’s drinks")
    }
}

struct DrinkRow: View {
    @Environment(WatchSessionModel.self) private var model
    let drink: DrinkEvent

    var body: some View {
        HStack(spacing: 8) {
            IconBadge(systemName: Theme.icon(for: drink.category.rawValue), color: drink.category == .water ? Theme.info : Theme.accent, size: 26)
            VStack(alignment: .leading, spacing: 1) {
                Text(drink.beverageName).font(.headline).foregroundStyle(Theme.textPrimary).lineLimit(1)
                Text("\(Format.time(drink.consumedAt)) · \(amount)").font(.caption2).foregroundStyle(Theme.textSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var amount: String {
        if !drink.isAlcoholic { return "no alcohol" }
        guard let std = drink.standardDrinks else { return "strength unknown" }
        let portion = drink.fractionConsumed < 1 ? " (\(Format.portion(drink.fractionConsumed)))" : ""
        return "\(Format.number(std)) \(std == 1 ? model.prefs.label : model.prefs.labelPlural)\(portion)"
    }
}

/// Change how much of a drink you had, or delete it.
struct EditDrinkView: View {
    @Environment(WatchSessionModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let drinkId: String
    @State private var confirmDelete = false

    private var drink: DrinkEvent? { model.activeDrinks.first { $0.id == drinkId } }

    var body: some View {
        ScrollView {
            if let drink {
                VStack(spacing: 8) {
                    DrinkRow(drink: drink)
                    Text("How much did you drink?")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.brass)
                    ForEach([1.0, 0.75, 0.5, 0.25], id: \.self) { f in
                        let current = abs(drink.fractionConsumed - f) < 1e-9
                        Button {
                            model.changePortion(drink, fraction: f)
                            dismiss()
                        } label: {
                            Label(Format.portion(f), systemImage: current ? "checkmark" : "circle")
                        }
                        .buttonStyle(current ? PillButtonStyle() : PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.textPrimary))
                    }
                    Button { confirmDelete = true } label: { Label("Delete drink", systemImage: "trash") }
                        .buttonStyle(PillButtonStyle(fill: Theme.surfaceRaised, foreground: Theme.textSecondary))
                }
                .padding(.horizontal, 2)
            } else {
                Text("This drink was removed.").foregroundStyle(Theme.textSecondary)
            }
        }
        .navigationTitle("Change drink")
        .confirmationDialog("Delete this drink?", isPresented: $confirmDelete) {
            Button("Delete", role: .destructive) {
                if let drink { model.delete(drink) }
                dismiss()
            }
            Button("Cancel", role: .cancel) {}
        }
    }
}
