import SwiftUI

struct ViewSheetView: View {
    @ObservedObject var viewModel: AnatomyViewModel
    @Environment(\.dismiss) private var dismiss

    private var presets: [(id: String, es: String, gl: String)] {
        [
            ("anterior", "Anterior", "Anterior"),
            ("posterior", "Posterior", "Posterior"),
            ("right", "Lateral D", "Lateral D"),
            ("left", "Lateral I", "Lateral E"),
            ("head", "Cabeza", "Cabeza"),
            ("thorax", "Tórax", "Tórax"),
            ("pelvis", "Pelvis", "Pelve"),
            ("legs", "Piernas", "Pernas"),
            ("reset", "Centrar todo", "Centrar todo"),
        ]
    }

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                VStack(alignment: .leading, spacing: 18) {
                    Text("POSICIÓN DE CÁMARA")
                        .font(Theme.mono(11, weight: .semibold))
                        .tracking(1.6)
                        .foregroundColor(Theme.muted)

                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(presets, id: \.id) { preset in
                            Button {
                                viewModel.sendCameraPreset(preset.id)
                                dismiss()
                            } label: {
                                Text(viewModel.language == .gl ? preset.gl : preset.es)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundColor(preset.id == "reset" ? Theme.bg : Theme.fg)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12)
                                    .background(preset.id == "reset" ? Theme.bone : Theme.bgLift)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 8)
                                            .stroke(preset.id == "reset" ? Theme.bone : Theme.lineStrong, lineWidth: 1)
                                    )
                                    .cornerRadius(8)
                            }
                        }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text(viewModel.language == .gl ? "ORIXE DO MODELO 3D" : "ORIGEN DEL MODELO 3D")
                            .font(Theme.mono(10.5, weight: .semibold))
                            .tracking(1.4)
                            .foregroundColor(Theme.muted)

                        Text(modelSourceLabel)
                        .font(Theme.mono(11.5))
                        .foregroundColor(Theme.scan)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.bgLift)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Theme.lineStrong, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
                        .cornerRadius(8)
                    }

                    Spacer()
                }
                .padding(18)
            }
            .navigationTitle(viewModel.language == .gl ? "Vista" : "Vista")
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

    private var modelSourceLabel: String {
        switch viewModel.modelSource {
        case "glb":
            if viewModel.system == .muscles {
                if viewModel.muscleView == .insertions {
                    return viewModel.language == .gl ? "Z-Anatomy (CC BY-SA 4.0) · Insercións" : "Z-Anatomy (CC BY-SA 4.0) · Inserciones"
                }
                return viewModel.language == .gl ? "Z-Anatomy (CC BY-SA 4.0) · Mioloxía" : "Z-Anatomy (CC BY-SA 4.0) · Miología"
            }
            return viewModel.language == .gl ? "Z-Anatomy (CC BY-SA 4.0) · 206 ósos E/D" : "Z-Anatomy (CC BY-SA 4.0) · 206 huesos L/R"
        case "obj":
            return "Modelo externo .obj cargado"
        default:
            return "Base anatómica 3D procedural"
        }
    }
}
