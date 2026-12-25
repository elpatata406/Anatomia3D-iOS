import SwiftUI

struct SettingsSheetView: View {
    @ObservedObject var viewModel: AnatomyViewModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        sectionHeader(viewModel.language == .gl ? "IDIOMA" : "IDIOMA")
                        HStack(spacing: 8) {
                            ForEach(AppLanguage.allCases) { lang in
                                segButton(
                                    title: "\(lang.shortLabel) · \(lang.displayName)",
                                    active: viewModel.language == lang
                                ) {
                                    viewModel.setLanguage(lang)
                                }
                            }
                        }

                        sectionHeader(viewModel.language == .gl ? "SISTEMA" : "SISTEMA")
                        HStack(spacing: 8) {
                            ForEach(AnatomySystem.allCases) { sys in
                                segButton(
                                    title: sys.title(in: viewModel.language),
                                    active: viewModel.system == sys
                                ) {
                                    viewModel.setSystem(sys)
                                }
                            }
                        }

                        if viewModel.system == .muscles {
                            sectionHeader("VISTA MUSCULAR")
                            HStack(spacing: 8) {
                                ForEach(MuscleView.allCases) { mv in
                                    segButton(
                                        title: mv.title(in: viewModel.language),
                                        active: viewModel.muscleView == mv
                                    ) {
                                        viewModel.setMuscleView(mv)
                                        dismiss()
                                    }
                                }
                            }
                        }

                        sectionHeader(viewModel.language == .gl ? "MODO DE ESTUDO" : "MODO DE ESTUDIO")
                        HStack(spacing: 8) {
                            ForEach(StudyMode.allCases) { mode in
                                segButton(
                                    title: mode.title(in: viewModel.language),
                                    active: viewModel.mode == mode
                                ) {
                                    viewModel.setMode(mode)
                                    dismiss()
                                }
                            }
                        }

                        sectionHeader(viewModel.language == .gl ? "RÉCORDS LOCAIS" : "RÉCORDS LOCALES")
                        VStack(spacing: 10) {
                            recordRow(
                                label: AnatomySystem.bones.title(in: viewModel.language),
                                record: viewModel.bestBones
                            )
                            Divider().background(Theme.line)
                            recordRow(
                                label: AnatomySystem.muscles.title(in: viewModel.language),
                                record: viewModel.bestMuscles
                            )
                        }
                        .padding(14)
                        .background(Theme.bgLift)
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line, lineWidth: 1))
                        .cornerRadius(10)

                        Button {
                            viewModel.resetRecords()
                        } label: {
                            Text(viewModel.language == .gl ? "Restablecer récords" : "Restablecer récords")
                                .font(Theme.mono(12))
                                .foregroundColor(Theme.badBone)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Theme.badBone.opacity(0.45), lineWidth: 1))
                        }

                        VStack(alignment: .leading, spacing: 4) {
                            sectionHeader(viewModel.language == .gl ? "REFERENCIA ANATÓMICA" : "REFERENCIA ANATÓMICA")
                            Text(
                                viewModel.language == .gl
                                    ? "Terminologia Anatomica (TA2) · ES (RANM) / GL (DRAG, DGTM, USC). Compatible con modelos Z-Anatomy (CC BY-SA 4.0) e BodyParts3D."
                                    : "Terminologia Anatomica (TA2) · ES (RANM) / GL (DRAG, DGTM, USC). Compatible con modelos Z-Anatomy (CC BY-SA 4.0) y BodyParts3D."
                            )
                                .font(Theme.mono(11))
                                .foregroundColor(Theme.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(18)
                }
            }
            .navigationTitle(viewModel.language == .gl ? "Axustes" : "Ajustes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(viewModel.language == .gl ? "Feito" : "Listo") { dismiss() }
                        .foregroundColor(Theme.scan)
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func sectionHeader(_ text: String) -> some View {
        Text(text)
            .font(Theme.mono(10.5, weight: .semibold))
            .tracking(1.5)
            .foregroundColor(Theme.muted)
    }

    private func segButton(title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundColor(active ? Theme.bone : Theme.muted)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(active ? Theme.scanSoft : Theme.bgLift)
                .overlay(
                    RoundedRectangle(cornerRadius: 8)
                        .stroke(active ? Theme.scan : Theme.line, lineWidth: 1)
                )
                .cornerRadius(8)
        }
    }

    private func recordRow(label: String, record: HighScoreRecord?) -> some View {
        HStack {
            Text(label)
                .font(.system(size: 14, weight: .medium))
                .foregroundColor(Theme.fg)
            Spacer()
            Text(record.map { "\($0.score)/\($0.total) (\($0.pct)%)" } ?? "—")
                .font(Theme.mono(13, weight: .semibold))
                .foregroundColor(Theme.bone)
        }
    }
}
