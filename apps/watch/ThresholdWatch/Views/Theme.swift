import SwiftUI

/// Mirrors the "whiskey lounge" tokens in packages/design-system. Amber is the accent, green is
/// reserved for completed goals (never during a night) and ember red for safety.
enum Theme {
    private static func hex(_ v: UInt32) -> Color {
        Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }

    static let oak950 = hex(0x140E0A)
    static let oak900 = hex(0x1C1410)
    static let background = oak950
    static let surface = hex(0x2E2219)
    static let surfaceRaised = hex(0x3E2E22)
    static let border = hex(0x57432F)
    static let textPrimary = hex(0xF5ECDD)
    static let textSecondary = hex(0xDCCBB2)
    static let textTertiary = hex(0xAE9A80)
    static let accent = hex(0xE3A24C)
    static let accentLight = hex(0xF0BC6D)
    static let brass = hex(0xC9A66B)
    static let goal = hex(0xA3C297)
    static let safety = hex(0xEE7A68)
    static let info = hex(0x9FB4C6)

    /// Warm oak backdrop behind every screen.
    static var backdrop: LinearGradient { LinearGradient(colors: [oak900, oak950], startPoint: .top, endPoint: .bottom) }

    static func serif(_ style: Font.TextStyle) -> Font { .system(style, design: .serif).weight(.semibold) }

    /// SF Symbols per category (same choices as the phone's menu).
    static func icon(for category: String) -> String {
        switch category {
        case "beer": return "mug.fill"
        case "wine": return "wineglass.fill"
        case "spirits": return "drop.halffull"
        case "cocktail": return "sparkles"
        case "hard_seltzer": return "bubbles.and.sparkles"
        case "cider": return "leaf.fill"
        case "mixed_drink": return "takeoutbag.and.cup.and.straw.fill"
        case "nonalcoholic": return "cup.and.saucer.fill"
        case "water": return "drop.fill"
        default: return "wineglass"
        }
    }
}

/// Large rounded buttons that are easy to hit on a small screen.
struct PillButtonStyle: ButtonStyle {
    var fill: Color = Theme.accent
    var foreground: Color = Theme.oak950

    func makeBody(configuration: Configuration) -> some View {
        PillLabel(label: configuration.label, pressed: configuration.isPressed, fill: fill, foreground: foreground)
    }

    private struct PillLabel: View {
        let label: ButtonStyleConfiguration.Label
        let pressed: Bool
        let fill: Color
        let foreground: Color
        @Environment(\.isEnabled) private var isEnabled

        var body: some View {
            label
                .font(.headline)
                .foregroundStyle(foreground)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(Capsule().fill(fill.opacity(pressed ? 0.75 : 1)))
                .opacity(isEnabled ? 1 : 0.45)
                .contentShape(Capsule())
        }
    }
}

/// A warm card for grouping content.
struct CardBox<Content: View>: View {
    var tint: Color = Theme.surface
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 6) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(10)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(tint))
    }
}

/// Small circle with a category or section icon.
struct IconBadge: View {
    let systemName: String
    var color: Color = Theme.brass
    var size: CGFloat = 30

    var body: some View {
        Image(systemName: systemName)
            .font(.system(size: size * 0.48, weight: .semibold))
            .foregroundStyle(color)
            .frame(width: size, height: size)
            .background(Circle().fill(color.opacity(0.2)))
            .accessibilityHidden(true)
    }
}

/// Progress toward a personal goal: amber, turning ember once the goal is passed.
struct GoalBar: View {
    let value: Double
    let goal: Double

    var body: some View {
        let over = value > goal + 1e-9
        let fraction = goal > 0 ? min(1, value / goal) : 1
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.surfaceRaised)
                Capsule().fill(over ? Theme.safety : Theme.accent).frame(width: max(6, geo.size.width * fraction))
            }
        }
        .frame(height: 6)
        .accessibilityHidden(true)
    }
}

enum Format {
    static func number(_ v: Double) -> String {
        let r = (v * 10).rounded() / 10
        return r == r.rounded() ? String(Int(r)) : String(format: "%.1f", r)
    }

    static func duration(ms: EpochMs) -> String {
        let minutes = Int(max(0, ms) / 60_000)
        let h = minutes / 60
        let m = minutes % 60
        return h > 0 ? "\(h)h \(String(format: "%02d", m))m" : "\(m) min"
    }

    static func time(_ ms: EpochMs) -> String {
        let f = DateFormatter()
        f.timeStyle = .short
        return f.string(from: Date(timeIntervalSince1970: Double(ms) / 1000))
    }

    static func serving(_ b: WatchProtocol.Beverage) -> String {
        let unit = b.servingUnit == "ml" ? "mL" : b.servingUnit == "cl" ? "cL" : b.servingUnit == "l" ? "L" : "oz"
        return "\(number(b.servingValue)) \(unit)"
    }

    static func spokenPortion(_ f: Double) -> String {
        switch f {
        case 0.75: return "three quarters"
        case 0.5: return "half"
        case 0.25: return "a quarter"
        default: return "\(Int((f * 100).rounded())) percent"
        }
    }

    static func portion(_ f: Double) -> String {
        switch f {
        case 1: return "All of it"
        case 0.75: return "¾"
        case 0.5: return "½"
        case 0.25: return "¼"
        default: return "\(Int((f * 100).rounded()))%"
        }
    }
}
