import SwiftUI

struct ContentView: View {
    @StateObject private var viewModel = AnatomyViewModel()

    var body: some View {
        ZStack {
            Theme.stageGradient.ignoresSafeArea()

            // Full-screen Three.js 3D Stage
            AnatomyWebView(viewModel: viewModel)
                .ignoresSafeArea()

            // Native SVG-style Leader Line & Specimen Callout
            if viewModel.leader.visible && viewModel.mode != .exam,
               let item = viewModel.item(byId: viewModel.leader.itemId) {
                leaderOverlay(item: item)
            }

            // Native HUD Overlay
            VStack(spacing: 8) {
                topHeader
                promptCard
                statsRow
                regionChips
                Spacer()
                if let feedback = viewModel.feedback {
                    feedbackBanner(feedback)
                }
                bottomDock
            }
            .padding(.horizontal, 12)
            .padding(.top, 8)
            .padding(.bottom, 8)
        }
        .preferredColorScheme(.dark)
        .sheet(isPresented: $viewModel.showViewSheet) {
            ViewSheetView(viewModel: viewModel)
                .presentationDetents([.medium])
        }
        .sheet(isPresented: $viewModel.showSettingsSheet) {
            SettingsSheetView(viewModel: viewModel)
                .presentationDetents([.large])
        }
        .alert(item: $viewModel.summary) { summary in
            let badge = summary.badgeText.map { "\n\($0)" } ?? ""
            return Alert(
                title: Text(summary.title),
                message: Text("\(summary.scoreText) · \(summary.elapsedText)\(badge)"),
                primaryButton: .default(Text("Repetir")) {
                    viewModel.resetSession()
                },
                secondaryButton: .cancel(Text("Explorar")) {
                    viewModel.setMode(.explore)
                }
            )
        }
    }

    // MARK: - Top Brand + Live ES/GL Switcher

    private var topHeader: some View {
        HStack {
            HStack(spacing: 8) {
                Text("A3")
                    .font(Theme.mono(12, weight: .bold))
                    .foregroundColor(Theme.scan)
                    .frame(width: 28, height: 28)
                    .background(Theme.scanSoft)
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Theme.scan, lineWidth: 1.2))
                    .cornerRadius(6)

                VStack(alignment: .leading, spacing: 1) {
                    Text(viewModel.system.atlasTitle(in: viewModel.language))
                        .font(.system(size: 14, weight: .heavy))
                        .tracking(0.6)
                        .foregroundColor(Theme.bone)
                    Text("TERMINOLOGIA ANATOMICA")
                        .font(Theme.mono(8.5))
                        .tracking(1.3)
                        .foregroundColor(Theme.scan)
                }
            }

            Spacer()

            // Prominent live ES / GL toggle
            HStack(spacing: 2) {
                ForEach(AppLanguage.allCases) { lang in
                    Button {
                        viewModel.setLanguage(lang)
                    } label: {
                        Text(lang.shortLabel)
                            .font(Theme.mono(11, weight: .semibold))
                            .foregroundColor(viewModel.language == lang ? Theme.bg : Theme.muted)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(viewModel.language == lang ? Theme.scan : Color.clear)
                            .cornerRadius(6)
                    }
                }
            }
            .padding(2)
            .background(Theme.panel)
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(Theme.lineStrong, lineWidth: 1))
            .cornerRadius(8)
        }
    }

    // MARK: - Floating Prompt Banner

    private var promptCard: some View {
        VStack(spacing: 5) {
            Text(viewModel.promptEyebrow)
                .font(Theme.mono(10, weight: .semibold))
                .tracking(1.5)
                .foregroundColor(Theme.scan)
                .lineLimit(1)

            HStack(spacing: 8) {
                flankButton("‹", enabled: viewModel.mode == .explore) {
                    viewModel.navigateExplore(delta: -1)
                }

                VStack(spacing: 2) {
                    Text(viewModel.promptHeadline)
                        .font(.system(size: 19, weight: .bold))
                        .foregroundColor(Theme.bone)
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.78)

                    if !viewModel.promptSubtitle.isEmpty {
                        Text(viewModel.promptSubtitle)
                            .font(Theme.mono(10))
                            .foregroundColor(Theme.muted)
                            .lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity)

                flankButton("›", enabled: viewModel.mode == .explore || viewModel.awaitingNext) {
                    if viewModel.mode == .explore {
                        viewModel.navigateExplore(delta: 1)
                    } else if viewModel.awaitingNext {
                        viewModel.advanceQuestion()
                    }
                }
            }

            HStack(spacing: 8) {
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Theme.line)
                        Capsule()
                            .fill(Theme.scan)
                            .frame(width: geo.size.width * min(1, max(0, viewModel.progressFraction)))
                    }
                }
                .frame(height: 3)

                Text(viewModel.counterText)
                    .font(Theme.mono(10))
                    .foregroundColor(Theme.muted)
                    .fixedSize()
            }
            .padding(.horizontal, 6)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Theme.panel)
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line, lineWidth: 1))
        .cornerRadius(10)
    }

    private func flankButton(_ symbol: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(symbol)
                .font(.system(size: 18, weight: .medium))
                .foregroundColor(enabled ? Theme.fg : Theme.muted.opacity(0.35))
                .frame(width: 32, height: 32)
                .background(Theme.bgLift.opacity(0.8))
                .overlay(Circle().stroke(Theme.lineStrong, lineWidth: 1))
                .clipShape(Circle())
        }
        .disabled(!enabled)
    }

    // MARK: - Stats Row

    private var statsRow: some View {
        HStack(spacing: 6) {
            statBox(
                label: viewModel.language == .gl ? "ACERTO" : "ACIERTO",
                value: viewModel.accuracyText,
                idle: viewModel.mode == .explore
            )
            statBox(
                label: viewModel.language == .gl ? "TEMPO" : "TIEMPO",
                value: viewModel.formattedElapsed,
                idle: viewModel.mode == .explore
            )
            statBox(
                label: viewModel.mode == .explore ? "RÉCORD" : (viewModel.language == .gl ? "SERIE" : "RACHA"),
                value: viewModel.mode == .explore
                    ? (viewModel.currentBest.map { "\($0.score)/\($0.total)" } ?? "—")
                    : "\(viewModel.streak)",
                idle: viewModel.mode == .explore
            )
        }
    }

    private func statBox(label: String, value: String, idle: Bool) -> some View {
        VStack(spacing: 2) {
            Text(label)
                .font(Theme.mono(8.5, weight: .medium))
                .tracking(1.2)
                .foregroundColor(Theme.muted)
            Text(value)
                .font(Theme.mono(13, weight: .semibold))
                .foregroundColor(Theme.fg)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 6)
        .background(Theme.panel)
        .overlay(
            RoundedRectangle(cornerRadius: 8)
                .stroke(
                    idle ? Theme.line : Theme.lineStrong,
                    style: StrokeStyle(lineWidth: 1, dash: idle ? [4, 3] : [])
                )
        )
        .cornerRadius(8)
    }

    // MARK: - Region Chips

    private var regionChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(viewModel.regionEntries, id: \.id) { entry in
                    let active = viewModel.selectedRegion == entry.id
                    Button {
                        viewModel.setRegion(entry.id)
                    } label: {
                        HStack(spacing: 5) {
                            Text(entry.label)
                                .font(.system(size: 11.5, weight: .semibold))
                            Text("\(entry.count)")
                                .font(Theme.mono(10))
                                .foregroundColor(active ? Theme.scan : Theme.muted)
                        }
                        .foregroundColor(active ? Theme.bone : Theme.fg.opacity(0.9))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(active ? Theme.scanSoft : Theme.panel)
                        .overlay(
                            RoundedRectangle(cornerRadius: 7)
                                .stroke(active ? Theme.scan : Theme.line, lineWidth: 1)
                        )
                        .cornerRadius(7)
                    }
                }
            }
        }
    }

    // MARK: - Feedback Banner (Learn Mode)

    private func feedbackBanner(_ feedback: LearnFeedback) -> some View {
        Group {
            switch feedback.kind {
            case .correct:
                HStack(spacing: 6) {
                    Text("✓")
                    Text(viewModel.language == .gl ? "Correcto!" : "¡Correcto!")
                }
                .font(.system(size: 13.5, weight: .bold))
                .foregroundColor(Theme.ok)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Theme.panel)
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Theme.ok, lineWidth: 1))
                .cornerRadius(8)

            case .wrong(let wrongName, let correctName):
                let accent = Theme.errorColor(for: viewModel.system)
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(viewModel.language == .gl ? "Premiches" : "Pulsaste"): \(wrongName)")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(accent)
                        Text("\(viewModel.language == .gl ? "Correcto" : "Correcto"): \(correctName)")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(Theme.ok)
                        Text(viewModel.language == .gl ? "Volverá saír nunhas preguntas." : "Volverá a salir en unas preguntas.")
                            .font(Theme.mono(9.5))
                            .foregroundColor(Theme.muted)
                    }
                    Spacer()
                    Button {
                        viewModel.advanceQuestion()
                    } label: {
                        Text(viewModel.language == .gl ? "Seguinte →" : "Siguiente →")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(Color(hex: 0x1B1610))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Theme.bone)
                            .cornerRadius(7)
                    }
                }
                .padding(10)
                .background(Theme.panel)
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(accent, lineWidth: 1))
                .cornerRadius(9)
            }
        }
    }

    // MARK: - Bottom Dock

    private var bottomDock: some View {
        HStack(spacing: 8) {
            // System switcher
            HStack(spacing: 2) {
                ForEach(AnatomySystem.allCases) { sys in
                    let active = viewModel.system == sys
                    Button {
                        viewModel.setSystem(sys)
                    } label: {
                        Text(sys.title(in: viewModel.language))
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundColor(active ? Theme.bone : Theme.muted)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                            .background(active ? Theme.scanSoft : Color.clear)
                            .overlay(
                                RoundedRectangle(cornerRadius: 6)
                                    .stroke(active ? Theme.scan : Color.clear, lineWidth: 1)
                            )
                            .cornerRadius(6)
                    }
                }
            }
            .padding(3)
            .background(Theme.panel)
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(Theme.lineStrong, lineWidth: 1))
            .cornerRadius(9)

            Spacer()

            dockButton(title: "Vista", systemImage: "cube") {
                viewModel.showViewSheet = true
            }
            dockButton(title: viewModel.language == .gl ? "Axustes" : "Ajustes", systemImage: "slider.horizontal.3") {
                viewModel.showSettingsSheet = true
            }
        }
    }

    private func dockButton(title: String, systemImage: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: systemImage)
                    .font(.system(size: 12, weight: .semibold))
                Text(title)
                    .font(.system(size: 12.5, weight: .semibold))
            }
            .foregroundColor(Theme.fg)
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .background(Theme.panel)
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(Theme.lineStrong, lineWidth: 1))
            .cornerRadius(9)
        }
    }

    // MARK: - Projected Leader Line & Callout

    private func leaderOverlay(item: AnatomyItem) -> some View {
        let color: Color = {
            if viewModel.leader.state == "correct" { return Theme.ok }
            if viewModel.leader.state == "wrong" { return Theme.errorColor(for: viewModel.system) }
            return Theme.scan
        }()

        return GeometryReader { geo in
            let safeX = min(max(viewModel.leader.labelX, 110), max(110, geo.size.width - 110))
            let safeY = min(max(viewModel.leader.labelY, 175), max(175, geo.size.height - 95))

            ZStack {
                Path { path in
                    path.move(to: CGPoint(x: viewModel.leader.x, y: viewModel.leader.y))
                    path.addLine(to: CGPoint(x: safeX, y: safeY))
                }
                .stroke(color, lineWidth: 1.5)

                Circle()
                    .fill(color)
                    .frame(width: 7, height: 7)
                    .position(x: viewModel.leader.x, y: viewModel.leader.y)

                VStack(alignment: .leading, spacing: 1) {
                    Text(item.name(for: viewModel.language, side: viewModel.leader.side, insertionKind: viewModel.leader.insertionKind))
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(Theme.bone)
                    Text(item.latin)
                        .font(Theme.mono(9.5))
                        .foregroundColor(Theme.muted)
                }
                .padding(.horizontal, 9)
                .padding(.vertical, 6)
                .frame(maxWidth: 210, alignment: .leading)
                .background(Theme.panel)
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(color, lineWidth: 1))
                .cornerRadius(6)
                .position(x: safeX, y: safeY - 18)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }
}
