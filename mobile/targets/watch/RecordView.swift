import SwiftUI

struct RecordView: View {
  @ObservedObject var recorder: Recorder
  @AppStorage("drill") private var drill = Drill.mixed

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 10) {
          switch recorder.phase {
          case .idle: setup
          case .starting: ProgressView("Starting…")
          case .recording(let since): recording(since: since)
          }
          if let message = recorder.message {
            Text(message).font(.footnote).foregroundStyle(.orange).multilineTextAlignment(.center)
          }
        }
        .padding(.horizontal, 4)
      }
      .navigationTitle("Tennis Coach")
    }
  }

  private var setup: some View {
    VStack(spacing: 10) {
      Picker("Strokes", selection: $drill) {
        ForEach(Drill.allCases) { Text($0.title).tag($0) }
      }
      .pickerStyle(.navigationLink)
      Button("Start") { recorder.start(drill: drill) }
        .buttonStyle(.borderedProminent)
        .tint(.accentColor)
        .foregroundStyle(.black)
      Text("Wear the watch on your racket wrist.")
        .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
      if recorder.waitingToSend > 0 {
        Label("\(recorder.waitingToSend) waiting for iPhone", systemImage: "iphone.and.arrow.forward")
          .font(.footnote).foregroundStyle(.secondary)
      }
    }
  }

  private func recording(since: Date) -> some View {
    VStack(spacing: 10) {
      Text(since, style: .timer)
        .font(.system(.largeTitle, design: .rounded).monospacedDigit())
      Text(drill.title).font(.footnote).foregroundStyle(.secondary)
      Button("Stop", role: .destructive) { recorder.stop() }
        .buttonStyle(.borderedProminent)
        .tint(.red)
    }
  }
}
