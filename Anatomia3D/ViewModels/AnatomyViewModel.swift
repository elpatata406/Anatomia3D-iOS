import Foundation
import SwiftUI
import UIKit

@MainActor
final class AnatomyViewModel: ObservableObject {
    @Published var language: AppLanguage = .es
    @Published var system: AnatomySystem = .bones
    @Published var muscleView: MuscleView = .muscles
    @Published var mode: StudyMode = .explore
    @Published var selectedRegion: String = "all"

    @Published var dataset: AnatomyDataset?
    @Published var availableIds: Set<String> = []
    @Published var modelSource: String = "procedural"
    @Published var isWebReady: Bool = false

    @Published var exploreIndex: Int = 0
    @Published var selectedItem: AnatomyItem?
    @Published var selectedSide: String?
    @Published var selectedInsertionKind: String?

    @Published var queue: [AnatomyItem] = []
    @Published var totalQuestions: Int = 0
    @Published var answeredCount: Int = 0
    @Published var correctCount: Int = 0
    @Published var streak: Int = 0
    @Published var currentTarget: AnatomyItem?
    @Published var awaitingNext: Bool = false
    @Published var feedback: LearnFeedback?
    @Published var elapsedSeconds: Int = 0

    @Published var leader: LeaderInfo = LeaderInfo()
    @Published var summary: SummaryData?

    @Published var showViewSheet: Bool = false
    @Published var showSettingsSheet: Bool = false

    @Published var bestBones: HighScoreRecord?
    @Published var bestMuscles: HighScoreRecord?

    var onBridgeCommand: ((BridgeCommand) -> Void)?

    private var timer: Timer?
    private var learnAdvanceTask: DispatchWorkItem?
    private let langKey = "anatomia3d_lang"
    private let bestBonesKey = "anatomia3d_best_bones"
    private let bestMusclesKey = "anatomia3d_best_muscles"

    init() {
        if let savedLang = UserDefaults.standard.string(forKey: langKey),
           let parsed = AppLanguage(rawValue: savedLang) {
            language = parsed
        }
        bestBones = loadRecord(forKey: bestBonesKey)
        bestMuscles = loadRecord(forKey: bestMusclesKey)
        loadDatasetFromBundle()
    }

    private func loadDatasetFromBundle() {
        guard let url = Bundle.main.url(
            forResource: "anatomy_es_gl",
            withExtension: "json",
            subdirectory: "WebBundle/data"
        ) else {
            return
        }
        if let data = try? Data(contentsOf: url),
           let decoded = try? JSONDecoder().decode(AnatomyDataset.self, from: data) {
            dataset = decoded
        }
    }

    private func loadRecord(forKey key: String) -> HighScoreRecord? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(HighScoreRecord.self, from: data)
    }

    private func saveRecord(_ record: HighScoreRecord, for system: AnatomySystem) {
        let key = system == .bones ? bestBonesKey : bestMusclesKey
        if let encoded = try? JSONEncoder().encode(record) {
            UserDefaults.standard.set(encoded, forKey: key)
        }
        if system == .bones {
            bestBones = record
        } else {
            bestMuscles = record
        }
    }

    func resetRecords() {
        UserDefaults.standard.removeObject(forKey: bestBonesKey)
        UserDefaults.standard.removeObject(forKey: bestMusclesKey)
        bestBones = nil
        bestMuscles = nil
    }

    var currentBest: HighScoreRecord? {
        system == .bones ? bestBones : bestMuscles
    }

    var activePool: [AnatomyItem] {
        guard let dataset else { return [] }
        return dataset.items(for: system).filter { item in
            availableIds.contains(item.id) && (selectedRegion == "all" || item.region == selectedRegion)
        }
    }

    var regionEntries: [(id: String, label: String, count: Int)] {
        guard let dataset else { return [] }
        let items = dataset.items(for: system).filter { availableIds.contains($0.id) }
        var counts: [String: Int] = [:]
        for item in items {
            counts[item.region, default: 0] += 1
        }
        var result: [(String, String, Int)] = [
            ("all", language == .gl ? "Corpo enteiro" : "Cuerpo entero", items.count)
        ]
        let order = ["head", "neck", "spine", "thorax", "abdomen", "back", "upper_limb", "hand", "pelvis", "lower_limb", "foot"]
        for rid in order {
            if let c = counts[rid], c > 0, let pair = dataset.regions[rid] {
                result.append((rid, pair.value(for: language), c))
            }
        }
        return result
    }

    func item(byId id: String?) -> AnatomyItem? {
        guard let id, let dataset else { return nil }
        return dataset.items(for: system).first { $0.id == id }
    }

    var formattedElapsed: String {
        let m = elapsedSeconds / 60
        let s = elapsedSeconds % 60
        return String(format: "%02d:%02d", m, s)
    }

    var accuracyText: String {
        if mode == .explore {
            return currentBest.map { "\($0.pct)%" } ?? "—"
        }
        guard answeredCount > 0 else { return "—" }
        let pct = Int((Double(correctCount) / Double(answeredCount) * 100.0).rounded())
        return "\(pct)%"
    }

    var progressFraction: Double {
        if mode == .explore {
            guard !activePool.isEmpty else { return 0 }
            return Double(exploreIndex + 1) / Double(activePool.count)
        }
        guard totalQuestions > 0 else { return 0 }
        let done = totalQuestions - queue.count
        return Double(done) / Double(totalQuestions)
    }

    var counterText: String {
        if mode == .explore {
            let total = activePool.count
            return total > 0 ? "\(exploreIndex + 1) de \(total)" : "0"
        }
        if mode == .learn {
            let word = language == .gl ? "pendentes" : "pendientes"
            return "\(queue.count) \(word)"
        }
        let done = totalQuestions - queue.count
        return "\(min(done + 1, max(totalQuestions, 1))) de \(totalQuestions)"
    }

    var promptEyebrow: String {
        let regionName = regionEntries.first(where: { $0.id == selectedRegion })?.label ?? (language == .gl ? "Corpo enteiro" : "Cuerpo entero")
        return "\(mode.eyebrow(in: language)) · \(regionName.uppercased())"
    }

    var promptHeadline: String {
        if mode == .explore {
            if let item = selectedItem {
                return item.name(for: language, side: selectedSide, insertionKind: selectedInsertionKind)
            }
            return language == .gl ? "Toca calquera estrutura" : "Toca cualquier estructura"
        }
        if let target = currentTarget {
            let verb = "Localiza"
            return "\(verb): \(target.name(for: language))"
        }
        return language == .gl ? "Completado" : "Completado"
    }

    var promptSubtitle: String {
        if mode == .explore {
            return selectedItem?.latin ?? ""
        }
        if mode == .learn {
            return currentTarget?.latin ?? ""
        }
        return ""
    }

    // MARK: - Controls

    func toggleLanguage() {
        setLanguage(language == .es ? .gl : .es)
    }

    func setLanguage(_ newLang: AppLanguage) {
        language = newLang
        UserDefaults.standard.set(newLang.rawValue, forKey: langKey)
        onBridgeCommand?(.setLanguage(newLang))
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func setSystem(_ newSystem: AnatomySystem) {
        guard system != newSystem else { return }
        system = newSystem
        selectedRegion = "all"
        leader = LeaderInfo()
        onBridgeCommand?(.setSystem(newSystem))
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    func setMuscleView(_ newView: MuscleView) {
        guard muscleView != newView else { return }
        muscleView = newView
        selectedRegion = "all"
        leader = LeaderInfo()
        onBridgeCommand?(.setMuscleView(newView))
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func setMode(_ newMode: StudyMode) {
        guard mode != newMode else { return }
        mode = newMode
        resetSession()
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func setRegion(_ regionId: String) {
        guard selectedRegion != regionId else { return }
        selectedRegion = regionId
        onBridgeCommand?(.setRegion(regionId))
        resetSession()
    }

    func sendCameraPreset(_ preset: String) {
        onBridgeCommand?(.setCameraPreset(preset))
        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
    }

    func navigateExplore(delta: Int) {
        let pool = activePool
        guard !pool.isEmpty else { return }
        exploreIndex = (exploreIndex + delta + pool.count) % pool.count
        let item = pool[exploreIndex]
        selectedItem = item
        selectedSide = nil
        selectedInsertionKind = nil
        onBridgeCommand?(.highlightById(item.id, "selected"))
        onBridgeCommand?(.focusOnId(item.id))
        UISelectionFeedbackGenerator().selectionChanged()
    }

    func resetSession() {
        stopTimer()
        learnAdvanceTask?.cancel()
        learnAdvanceTask = nil
        onBridgeCommand?(.clearHighlights)
        onBridgeCommand?(.setRegion(selectedRegion))
        onBridgeCommand?(.setMode(mode))
        awaitingNext = false
        feedback = nil
        correctCount = 0
        answeredCount = 0
        streak = 0
        elapsedSeconds = 0
        leader = LeaderInfo()
        summary = nil

        let pool = activePool
        if mode == .explore {
            exploreIndex = 0
            currentTarget = nil
            selectedItem = pool.first
            selectedSide = nil
            selectedInsertionKind = nil
            if let first = pool.first {
                onBridgeCommand?(.highlightById(first.id, "selected"))
            }
        } else {
            queue = pool.shuffled()
            totalQuestions = queue.count
            currentTarget = queue.first
            selectedItem = nil
            selectedSide = nil
            selectedInsertionKind = nil
            startTimer()
        }
    }

    func advanceQuestion() {
        learnAdvanceTask?.cancel()
        learnAdvanceTask = nil
        onBridgeCommand?(.clearHighlights)
        awaitingNext = false
        feedback = nil
        leader = LeaderInfo()
        if queue.isEmpty {
            stopTimer()
            currentTarget = nil
            summary = SummaryData(
                title: "\(mode.title(in: language)) · 100%",
                scoreText: "\(totalQuestions)/\(totalQuestions)",
                elapsedText: formattedElapsed,
                badgeText: nil,
                isNewBest: false
            )
            return
        }
        currentTarget = queue.first
    }

    // MARK: - Incoming JS Bridge Events

    func handleBridgeEvent(_ body: [String: Any]) {
        guard let type = body["type"] as? String else { return }
        switch type {
        case "ready":
            isWebReady = true
            onBridgeCommand?(.setLanguage(language))
        case "systemReady":
            if let mvRaw = body["muscleView"] as? String,
               let mv = MuscleView(rawValue: mvRaw) {
                muscleView = mv
            }
            if let source = body["source"] as? String {
                modelSource = source
            }
            if let ids = body["availableIds"] as? [String] {
                availableIds = Set(ids)
            }
            resetSession()
        case "pick":
            guard let id = body["id"] as? String else { return }
            let side = body["side"] as? String
            let insertionKind = body["insertionKind"] as? String
            handlePick(id: id, side: side, insertionKind: insertionKind)
        case "leader":
            let visible = body["visible"] as? Bool ?? false
            leader = LeaderInfo(
                visible: visible,
                x: CGFloat((body["x"] as? NSNumber)?.doubleValue ?? 0),
                y: CGFloat((body["y"] as? NSNumber)?.doubleValue ?? 0),
                labelX: CGFloat((body["labelX"] as? NSNumber)?.doubleValue ?? 0),
                labelY: CGFloat((body["labelY"] as? NSNumber)?.doubleValue ?? 0),
                state: body["state"] as? String ?? "selected",
                itemId: body["id"] as? String,
                side: body["side"] as? String,
                insertionKind: body["insertionKind"] as? String
            )
        default:
            break
        }
    }

    private func handlePick(id: String, side: String?, insertionKind: String? = nil) {
        guard let picked = item(byId: id) else { return }
        if mode == .explore {
            selectedItem = picked
            selectedSide = side
            selectedInsertionKind = insertionKind
            if let idx = activePool.firstIndex(where: { $0.id == id }) {
                exploreIndex = idx
            }
            onBridgeCommand?(.highlightById(id, "selected"))
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            return
        }

        guard !awaitingNext, let target = currentTarget else { return }
        let isCorrect = picked.id == target.id
        answeredCount += 1

        if mode == .learn {
            if isCorrect {
                correctCount += 1
                streak += 1
                queue.removeFirst()
                onBridgeCommand?(.highlightById(target.id, "correct"))
                feedback = LearnFeedback(kind: .correct)
                awaitingNext = true
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                learnAdvanceTask?.cancel()
                let work = DispatchWorkItem { [weak self] in
                    guard let self, self.mode == .learn, self.awaitingNext,
                          case .correct = self.feedback?.kind else { return }
                    self.advanceQuestion()
                }
                learnAdvanceTask = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.72, execute: work)
            } else {
                streak = 0
                let missed = queue.removeFirst()
                let insertAt = min(queue.count, Int.random(in: 2...3))
                queue.insert(missed, at: insertAt)
                onBridgeCommand?(.highlightPair(picked.id, target.id))
                feedback = LearnFeedback(
                    kind: .wrong(
                        wrongName: picked.name(for: language, side: side),
                        correctName: target.name(for: language)
                    )
                )
                awaitingNext = true
                UINotificationFeedbackGenerator().notificationOccurred(.error)
            }
            return
        }

        // EXAM MODE: single attempt, no hints, persist best record per system
        if isCorrect {
            correctCount += 1
            streak += 1
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } else {
            streak = 0
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
        queue.removeFirst()
        onBridgeCommand?(.clearHighlights)

        if queue.isEmpty {
            stopTimer()
            currentTarget = nil
            let pct = totalQuestions > 0 ? Int((Double(correctCount) / Double(totalQuestions) * 100.0).rounded()) : 0
            let prev = currentBest
            let isNew = prev == nil || pct > prev!.pct || (pct == prev!.pct && correctCount > prev!.score)
            let record = HighScoreRecord(score: correctCount, total: totalQuestions, pct: pct)
            if isNew { saveRecord(record, for: system) }
            let shown = isNew ? record : (prev ?? record)
            let badge: String
            if isNew {
                badge = language == .gl ? "Novo récord local!" : "¡Nuevo récord local!"
            } else {
                let prefix = language == .gl ? "Mellor marca" : "Mejor marca"
                badge = "\(prefix): \(shown.score)/\(shown.total) (\(shown.pct)%)"
            }
            summary = SummaryData(
                title: language == .gl ? "Exame completado" : "Examen completado",
                scoreText: "\(correctCount)/\(totalQuestions) (\(pct)%)",
                elapsedText: formattedElapsed,
                badgeText: badge,
                isNewBest: isNew
            )
            UINotificationFeedbackGenerator().notificationOccurred(isNew ? .success : .warning)
        } else {
            currentTarget = queue.first
        }
    }

    // MARK: - Timer

    private func startTimer() {
        stopTimer()
        timer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.elapsedSeconds += 1
            }
        }
    }

    private func stopTimer() {
        timer?.invalidate()
        timer = nil
    }
}
