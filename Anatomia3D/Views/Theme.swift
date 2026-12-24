import SwiftUI

enum Theme {
    static let bg = Color(hex: 0x0A0F14)
    static let bgMid = Color(hex: 0x0E151B)
    static let bgTop = Color(hex: 0x16222C)
    static let bgLift = Color(hex: 0x121B23)
    static let panel = Color(hex: 0x0D141B).opacity(0.86)
    static let line = Color(hex: 0x223140)
    static let lineStrong = Color(hex: 0x33475A)
    static let fg = Color(hex: 0xE8EDF0)
    static let muted = Color(hex: 0x8D9CA9)
    static let bone = Color(hex: 0xECDEC2)
    static let scan = Color(hex: 0x6FD0E8)
    static let scanSoft = Color(hex: 0x6FD0E8).opacity(0.11)
    static let ok = Color(hex: 0x5FD39A)
    static let badBone = Color(hex: 0xFF7A6B)
    static let badMuscle = Color(hex: 0xF0A43A)

    static func errorColor(for system: AnatomySystem) -> Color {
        system == .muscles ? badMuscle : badBone
    }

    static let stageGradient = RadialGradient(
        gradient: Gradient(colors: [bgTop, bgMid, bg]),
        center: UnitPoint(x: 0.5, y: 0.38),
        startRadius: 20,
        endRadius: 520
    )

    static func mono(_ size: CGFloat, weight: Font.Weight = .medium) -> Font {
        .system(size: size, weight: weight, design: .monospaced)
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }
}
