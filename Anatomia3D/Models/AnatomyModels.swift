import Foundation

enum AppLanguage: String, CaseIterable, Identifiable {
    case es
    case gl

    var id: String { rawValue }
    var shortLabel: String { rawValue.uppercased() }
    var displayName: String { self == .es ? "Español" : "Galego" }
}

enum AnatomySystem: String, CaseIterable, Identifiable {
    case bones
    case muscles

    var id: String { rawValue }
    func title(in lang: AppLanguage) -> String {
        switch (self, lang) {
        case (.bones, .es): return "Huesos"
        case (.bones, .gl): return "Ósos"
        case (.muscles, .es): return "Músculos"
        case (.muscles, .gl): return "Músculos"
        }
    }

    func atlasTitle(in lang: AppLanguage) -> String {
        switch (self, lang) {
        case (.bones, _): return "ATLAS ÓSEO"
        case (.muscles, _): return "ATLAS MUSCULAR"
        }
    }
}


enum MuscleView: String, CaseIterable, Identifiable {
    case muscles
    case insertions

    var id: String { rawValue }
    func title(in lang: AppLanguage) -> String {
        switch (self, lang) {
        case (.muscles, _): return "Músculos"
        case (.insertions, .es): return "Inserciones"
        case (.insertions, .gl): return "Insercións"
        }
    }
}

enum StudyMode: String, CaseIterable, Identifiable {
    case explore
    case learn
    case exam

    var id: String { rawValue }
    func title(in lang: AppLanguage) -> String {
        switch (self, lang) {
        case (.explore, _): return "Explorar"
        case (.learn, _): return "Aprender"
        case (.exam, .es): return "Examen"
        case (.exam, .gl): return "Exame"
        }
    }

    func eyebrow(in lang: AppLanguage) -> String {
        title(in: lang).uppercased()
    }
}

struct LocalizedPair: Codable, Hashable {
    let es: String
    let gl: String

    func value(for lang: AppLanguage) -> String {
        lang == .gl ? gl : es
    }
}

struct AnatomyItem: Codable, Identifiable, Hashable {
    let id: String
    let latin: String
    let es: String
    let gl: String
    let region: String
    let paired: Bool
    let side: String?
    let meshAliases: [String]

    func name(for lang: AppLanguage, side: String? = nil, insertionKind: String? = nil) -> String {
        var result = lang == .gl ? gl : es
        if self.side == nil, let side {
            if side == "left" {
                result += " (\(lang == .gl ? "esq." : "izq."))"
            } else if side == "right" {
                result += " (der.)"
            }
        }
        if insertionKind == "origin" {
            result += lang == .gl ? " · Orixe" : " · Origen"
        } else if insertionKind == "insertion" {
            result += " · Inserción"
        }
        return result
    }
}

struct AnatomyDataset: Codable {
    let regions: [String: LocalizedPair]
    let bones: [AnatomyItem]
    let muscles: [AnatomyItem]

    func items(for system: AnatomySystem) -> [AnatomyItem] {
        system == .bones ? bones : muscles
    }
}

struct HighScoreRecord: Codable, Equatable {
    let score: Int
    let total: Int
    let pct: Int
}

struct LeaderInfo: Equatable {
    var visible: Bool = false
    var x: CGFloat = 0
    var y: CGFloat = 0
    var labelX: CGFloat = 0
    var labelY: CGFloat = 0
    var state: String = "selected"
    var itemId: String? = nil
    var side: String? = nil
    var insertionKind: String? = nil
}

struct LearnFeedback: Equatable {
    enum Kind: Equatable {
        case correct
        case wrong(wrongName: String, correctName: String)
    }
    let kind: Kind
}

struct SummaryData: Identifiable, Equatable {
    let id = UUID()
    let title: String
    let scoreText: String
    let elapsedText: String
    let badgeText: String?
    let isNewBest: Bool
}

enum BridgeCommand: Equatable {
    case setSystem(AnatomySystem)
    case setMuscleView(MuscleView)
    case setLanguage(AppLanguage)
    case setMode(StudyMode)
    case setRegion(String)
    case setCameraPreset(String)
    case focusOnId(String)
    case highlightById(String, String)
    case highlightPair(String, String)
    case clearHighlights

    private static func jsQuoted(_ value: String) -> String {
        let escaped = value
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "'", with: "\\'")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\r", with: "\\r")
        return "'\(escaped)'"
    }

    var javaScript: String {
        switch self {
        case .setSystem(let s):
            return "window.__ANATOMY_IOS__?.setSystem(\(Self.jsQuoted(s.rawValue)));"
        case .setMuscleView(let v):
            return "window.__ANATOMY_IOS__?.setMuscleView(\(Self.jsQuoted(v.rawValue)));"
        case .setLanguage(let l):
            return "window.__ANATOMY_IOS__?.setLanguage(\(Self.jsQuoted(l.rawValue)));"
        case .setMode(let m):
            return "window.__ANATOMY_IOS__?.setMode(\(Self.jsQuoted(m.rawValue)));"
        case .setRegion(let r):
            return "window.__ANATOMY_IOS__?.setRegion(\(Self.jsQuoted(r)));"
        case .setCameraPreset(let p):
            return "window.__ANATOMY_IOS__?.setCameraPreset(\(Self.jsQuoted(p)));"
        case .focusOnId(let id):
            return "window.__ANATOMY_IOS__?.focusOnId(\(Self.jsQuoted(id)));"
        case .highlightById(let id, let state):
            return "window.__ANATOMY_IOS__?.highlightById(\(Self.jsQuoted(id)), \(Self.jsQuoted(state)));"
        case .highlightPair(let wrongId, let correctId):
            return "window.__ANATOMY_IOS__?.highlightPair(\(Self.jsQuoted(wrongId)), \(Self.jsQuoted(correctId)));"
        case .clearHighlights:
            return "window.__ANATOMY_IOS__?.clearHighlights();"
        }
    }
}
